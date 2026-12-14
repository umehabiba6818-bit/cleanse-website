import 'server-only'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { storageConfig } from './env'
import { withBase } from './base-path'

/**
 * Private file storage. Files are never placed in /public.
 *  - local: files on the server's disk (default; set STORAGE_DIR to a persistent volume).
 *  - s3:    any S3-compatible bucket (AWS S3, Cloudflare R2, Backblaze B2, Supabase Storage),
 *           accessed only through short-lived presigned URLs.
 *  - replit: Replit App Storage. Files go through this server (same routes as local) into the
 *           project's bucket, so they survive every republish.
 */

export type UploadTarget = { url: string; method: 'PUT'; headers: Record<string, string> }

export interface StorageDriver {
  name: 'local' | 's3' | 'replit'
  uploadTarget(key: string, contentType: string, mediaId: string): Promise<UploadTarget>
  writeFromStream(key: string, body: Readable, maxBytes: number): Promise<number>
  stat(key: string): Promise<{ size: number } | null>
  readHead(key: string, bytes: number): Promise<Buffer>
  /** Reads bytes start..end (inclusive), or the whole file. Used to serve files through this server. */
  openRead?(key: string, start?: number, end?: number): Promise<Readable>
  localPath?(key: string): string
  downloadUrl?(key: string, opts: { filename: string; inline: boolean; contentType: string }): Promise<string>
  downloadToFile(key: string, dest: string): Promise<void>
  uploadFromFile(key: string, src: string, contentType: string): Promise<void>
  remove(key: string): Promise<void>
}

export class UploadTooLargeError extends Error {}

function safeKey(key: string) {
  if (!/^[a-z0-9_\-/.]+$/i.test(key) || key.includes('..')) throw new Error('Invalid storage key')
  return key
}

function localDriver(): StorageDriver {
  const base = storageConfig().localDir
  const full = (key: string) => path.join(base, safeKey(key))
  return {
    name: 'local',
    async uploadTarget(_key, contentType, mediaId) {
      return { url: withBase(`/api/uploads/${mediaId}`), method: 'PUT', headers: { 'Content-Type': contentType } }
    },
    async writeFromStream(key, body, maxBytes) {
      const dest = full(key)
      await fsp.mkdir(path.dirname(dest), { recursive: true })
      let total = 0
      const limiter = new Transform({
        transform(chunk, _enc, cb) {
          total += chunk.length
          if (total > maxBytes) cb(new UploadTooLargeError('File is too large'))
          else cb(null, chunk)
        },
      })
      try {
        await pipeline(body, limiter, fs.createWriteStream(dest))
      } catch (err) {
        await fsp.rm(dest, { force: true })
        throw err
      }
      return total
    },
    async stat(key) {
      try {
        const s = await fsp.stat(full(key))
        return { size: s.size }
      } catch {
        return null
      }
    },
    async readHead(key, bytes) {
      const fh = await fsp.open(full(key), 'r')
      try {
        const buf = Buffer.alloc(bytes)
        const { bytesRead } = await fh.read(buf, 0, bytes, 0)
        return buf.subarray(0, bytesRead)
      } finally {
        await fh.close()
      }
    },
    localPath: full,
    async openRead(key, start, end) {
      return fs.createReadStream(full(key), { start, end })
    },
    async downloadToFile(key, dest) {
      await fsp.copyFile(full(key), dest)
    },
    async uploadFromFile(key, src) {
      const dest = full(key)
      await fsp.mkdir(path.dirname(dest), { recursive: true })
      await fsp.copyFile(src, dest)
    },
    async remove(key) {
      await fsp.rm(full(key), { force: true })
    },
  }
}

function s3Driver(): StorageDriver {
  const cfg = storageConfig().s3
  let clientPromise: Promise<{ client: import('@aws-sdk/client-s3').S3Client; mod: typeof import('@aws-sdk/client-s3') }> | null = null
  const getClient = () => {
    if (!clientPromise) {
      clientPromise = import('@aws-sdk/client-s3').then((mod) => ({
        mod,
        client: new mod.S3Client({
          region: cfg.region,
          endpoint: cfg.endpoint,
          forcePathStyle: cfg.forcePathStyle,
          credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
          // S3-compatible stores (Supabase Storage, R2, B2): newer SDK versions put a checksum in every presigned
          // upload link, which a browser upload can't match and those stores may refuse. Only when required.
          requestChecksumCalculation: 'WHEN_REQUIRED',
          responseChecksumValidation: 'WHEN_REQUIRED',
        }),
      }))
    }
    return clientPromise
  }
  const presign = async (command: object, expiresIn: number) => {
    const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner')
    const { client } = await getClient()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return getSignedUrl(client, command as any, { expiresIn })
  }
  return {
    name: 's3',
    async uploadTarget(key, contentType) {
      const { mod } = await getClient()
      const url = await presign(
        new mod.PutObjectCommand({ Bucket: cfg.bucket, Key: safeKey(key), ContentType: contentType }),
        60 * 60,
      )
      return { url, method: 'PUT', headers: { 'Content-Type': contentType } }
    },
    async writeFromStream() {
      throw new Error('Direct streaming is not used with S3 storage; browsers upload with presigned URLs.')
    },
    async stat(key) {
      const { client, mod } = await getClient()
      try {
        const head = await client.send(new mod.HeadObjectCommand({ Bucket: cfg.bucket, Key: safeKey(key) }))
        return { size: Number(head.ContentLength || 0) }
      } catch {
        return null
      }
    },
    async readHead(key, bytes) {
      const { client, mod } = await getClient()
      const res = await client.send(
        new mod.GetObjectCommand({ Bucket: cfg.bucket, Key: safeKey(key), Range: `bytes=0-${bytes - 1}` }),
      )
      const arr = await res.Body!.transformToByteArray()
      return Buffer.from(arr)
    },
    async downloadUrl(key, opts) {
      const { mod } = await getClient()
      const disposition = `${opts.inline ? 'inline' : 'attachment'}; filename="${opts.filename.replace(/["\\\r\n]/g, '')}"`
      return presign(
        new mod.GetObjectCommand({
          Bucket: cfg.bucket,
          Key: safeKey(key),
          ResponseContentDisposition: disposition,
          ResponseContentType: opts.contentType,
          ResponseCacheControl: 'private, no-store',
        }),
        60 * 60,
      )
    },
    async downloadToFile(key, dest) {
      const { client, mod } = await getClient()
      const res = await client.send(new mod.GetObjectCommand({ Bucket: cfg.bucket, Key: safeKey(key) }))
      await pipeline(res.Body as Readable, fs.createWriteStream(dest))
    },
    async uploadFromFile(key, src, contentType) {
      const { client, mod } = await getClient()
      const stat = await fsp.stat(src)
      await client.send(
        new mod.PutObjectCommand({
          Bucket: cfg.bucket,
          Key: safeKey(key),
          Body: fs.createReadStream(src),
          ContentLength: stat.size,
          ContentType: contentType,
        }),
      )
    },
    async remove(key) {
      const { client, mod } = await getClient()
      await client.send(new mod.DeleteObjectCommand({ Bucket: cfg.bucket, Key: safeKey(key) }))
    },
  }
}

// Replit's local sidecar hands out short-lived Google Cloud credentials for the project's App Storage bucket.
const REPLIT_SIDECAR = 'http://127.0.0.1:1106'

function limitBytes(maxBytes: number, counter: { total: number }) {
  return new Transform({
    transform(chunk, _enc, cb) {
      counter.total += chunk.length
      if (counter.total > maxBytes) cb(new UploadTooLargeError('File is too large'))
      else cb(null, chunk)
    },
  })
}

function replitDriver(): StorageDriver {
  let bucketPromise: Promise<import('@google-cloud/storage').Bucket> | null = null
  const bucket = () => {
    if (!bucketPromise) {
      bucketPromise = (async () => {
        const { Storage } = await import('@google-cloud/storage')
        const client = new Storage({
          credentials: {
            audience: 'replit',
            subject_token_type: 'access_token',
            token_url: `${REPLIT_SIDECAR}/token`,
            type: 'external_account',
            credential_source: {
              url: `${REPLIT_SIDECAR}/credential`,
              format: { type: 'json', subject_token_field_name: 'access_token' },
            },
            universe_domain: 'googleapis.com',
          },
          projectId: '',
        })
        let id = storageConfig().replitBucket
        if (!id) {
          const res = await fetch(`${REPLIT_SIDECAR}/object-storage/default-bucket`).catch(() => null)
          const body = res?.ok ? ((await res.json().catch(() => null)) as { bucketId?: string } | null) : null
          id = body?.bucketId || ''
        }
        if (!id) throw new Error('No Replit App Storage bucket. Create one in Tools → App Storage, or set REPLIT_BUCKET_ID.')
        return client.bucket(id)
      })().catch((err) => {
        bucketPromise = null
        throw err
      })
    }
    return bucketPromise
  }
  const file = async (key: string) => (await bucket()).file(safeKey(key))
  return {
    name: 'replit',
    async uploadTarget(_key, contentType, mediaId) {
      return { url: withBase(`/api/uploads/${mediaId}`), method: 'PUT', headers: { 'Content-Type': contentType } }
    },
    async writeFromStream(key, body, maxBytes) {
      const f = await file(key)
      const counter = { total: 0 }
      try {
        await pipeline(body, limitBytes(maxBytes, counter), f.createWriteStream({ resumable: true }))
      } catch (err) {
        await f.delete({ ignoreNotFound: true }).catch(() => {})
        throw err
      }
      return counter.total
    },
    async stat(key) {
      try {
        const [meta] = await (await file(key)).getMetadata()
        return { size: Number(meta.size || 0) }
      } catch {
        return null
      }
    },
    async readHead(key, bytes) {
      const [buf] = await (await file(key)).download({ start: 0, end: bytes - 1, validation: false })
      return buf
    },
    async openRead(key, start, end) {
      return (await file(key)).createReadStream({ start, end, validation: false })
    },
    async downloadToFile(key, dest) {
      await (await file(key)).download({ destination: dest })
    },
    async uploadFromFile(key, src, contentType) {
      await (await bucket()).upload(src, { destination: safeKey(key), metadata: { contentType } })
    },
    async remove(key) {
      await (await file(key)).delete({ ignoreNotFound: true })
    },
  }
}

let driver: StorageDriver | null = null
export function storage(): StorageDriver {
  if (!driver) {
    const d = storageConfig().driver
    driver = d === 's3' ? s3Driver() : d === 'replit' ? replitDriver() : localDriver()
  }
  return driver
}

export function storageStatus(): { driver: 'local' | 's3' | 'replit'; ok: boolean; reason?: string } {
  const cfg = storageConfig()
  if (cfg.driver === 'replit') return { driver: 'replit', ok: true }
  if (cfg.driver === 's3') {
    const missing = ['bucket', 'accessKeyId', 'secretAccessKey'].filter((k) => !cfg.s3[k as keyof typeof cfg.s3])
    return missing.length
      ? { driver: 's3', ok: false, reason: `Missing S3 settings: ${missing.join(', ')}` }
      : { driver: 's3', ok: true }
  }
  return { driver: 'local', ok: true }
}
