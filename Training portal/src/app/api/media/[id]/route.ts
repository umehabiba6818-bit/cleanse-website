import fs from 'node:fs'
import fsp from 'node:fs/promises'
import { Readable } from 'node:stream'
import { loadMedia, canReadMedia } from '@/lib/uploads'
import { verifyMediaSignature } from '@/lib/security'
import { storage } from '@/lib/storage'
import { extOf } from '@/lib/media'

/**
 * Private file access. Requires BOTH a valid, unexpired signed link AND a signed-in user
 * who is allowed to see the file. Supports Range requests so video seeks work on phones.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const url = new URL(req.url)
  const extra = url.searchParams.get('d')
  if (!verifyMediaSignature(id, url.searchParams.get('exp'), url.searchParams.get('sig'), extra)) {
    return new Response('This link has expired. Refresh the page to get a new one.', { status: 403 })
  }
  const m = await loadMedia(id)
  if (!m || m.status !== 'ready') return new Response('Not found', { status: 404 })
  if (!(await canReadMedia(m))) return new Response('Not allowed', { status: 403 })

  const download = extra === 'dl'
  const ext = extOf(m.storageKey)
  const base = m.originalFilename.replace(/\.[a-z0-9]+$/i, '') || 'file'
  const filename = `${base}.${ext}`.replace(/["\\\r\n]/g, '')
  const disposition = `${download ? 'attachment' : 'inline'}; filename="${filename}"`
  const st = storage()

  if (st.name === 's3') {
    const signed = await st.downloadUrl!(m.storageKey, { filename, inline: !download, contentType: m.contentType })
    return new Response(null, { status: 302, headers: { Location: signed, 'Cache-Control': 'private, no-store' } })
  }

  const file = st.localPath!(m.storageKey)
  let size: number
  try {
    size = (await fsp.stat(file)).size
  } catch {
    return new Response('Not found', { status: 404 })
  }
  const headers: Record<string, string> = {
    'Content-Type': m.contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'Content-Disposition': disposition,
    'X-Content-Type-Options': 'nosniff',
  }
  const range = req.headers.get('range')
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
    if (!match) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    let start = match[1] ? Number(match[1]) : NaN
    let end = match[2] ? Number(match[2]) : size - 1
    if (Number.isNaN(start)) {
      // suffix range: last N bytes
      start = Math.max(0, size - end)
      end = size - 1
    }
    end = Math.min(end, size - 1)
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    const stream = fs.createReadStream(file, { start, end })
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    })
  }
  const stream = fs.createReadStream(file)
  return new Response(Readable.toWeb(stream) as ReadableStream, { status: 200, headers: { ...headers, 'Content-Length': String(size) } })
}
