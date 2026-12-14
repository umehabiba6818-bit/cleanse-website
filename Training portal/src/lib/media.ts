import 'server-only'
import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { media, type MediaPurpose } from './db/schema'
import { signMediaUrl } from './security'
import { storage } from './storage'
import { RESUME_MAX_BYTES } from './constants'

export type MediaRow = typeof media.$inferSelect
export type MediaKind = MediaRow['kind']

const MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
}

const AUDIO_EXT = new Set(['m4a', 'mp3', 'ogg'])
const VIDEO_EXT = new Set(['mp4', 'm4v', 'mov', 'webm'])
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif'])

export type PurposeRule = {
  exts: string[]
  maxBytes: number
  label: string
  /** who may upload */
  uploader: 'applicant' | 'candidate' | 'admin'
}

export function purposeRule(purpose: MediaPurpose, recordingMaxMb: number): PurposeRule {
  const recMax = recordingMaxMb * 1024 * 1024
  switch (purpose) {
    // Intros and roleplays are recorded in the browser, never picked from a file: only the formats
    // browsers record in are accepted (WEBM in Chrome, Edge and Firefox; MP4/M4A in Safari).
    case 'intro':
      return { exts: ['webm', 'mp4'], maxBytes: recMax, label: 'a video recorded on this page', uploader: 'applicant' }
    case 'resume':
      return { exts: ['pdf', 'doc', 'docx'], maxBytes: RESUME_MAX_BYTES, label: 'PDF or DOC', uploader: 'applicant' }
    case 'roleplay':
      return { exts: ['webm', 'mp4', 'm4a', 'ogg'], maxBytes: recMax, label: 'a recording made on this page', uploader: 'candidate' }
    case 'module_video':
      return {
        exts: ['mp4', 'm4v', 'mov', 'webm'],
        maxBytes: Number(process.env.MAX_TRAINING_VIDEO_MB || 4096) * 1024 * 1024,
        label: 'MP4, MOV or WEBM',
        uploader: 'admin',
      }
    case 'module_attachment':
      return {
        exts: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'csv', 'png', 'jpg', 'jpeg', 'mp3', 'm4a', 'mp4', 'mov', 'm4v', 'webm'],
        maxBytes: 500 * 1024 * 1024,
        label: 'PDF, Word, PowerPoint, Excel, text, image, audio or video',
        uploader: 'admin',
      }
    case 'scenario_attachment':
      return { exts: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp3', 'm4a'], maxBytes: 25 * 1024 * 1024, label: 'image or audio', uploader: 'admin' }
  }
}

export function extOf(filename: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(filename.trim())
  return m ? m[1].toLowerCase() : ''
}

export function mimeForExt(ext: string): string {
  return MIME[ext] || 'application/octet-stream'
}

export function kindForExt(ext: string, declaredType?: string): MediaKind {
  if (VIDEO_EXT.has(ext)) {
    // A recorder may produce an audio-only WEBM/MP4.
    if (declaredType?.startsWith('audio/')) return 'audio'
    return 'video'
  }
  if (AUDIO_EXT.has(ext)) return 'audio'
  if (IMAGE_EXT.has(ext)) return 'image'
  return 'document'
}

export function contentTypeFor(ext: string, kind: MediaKind): string {
  if (kind === 'audio' && ext === 'webm') return 'audio/webm'
  if (kind === 'audio' && ext === 'mp4') return 'audio/mp4'
  return mimeForExt(ext)
}

/** Checks the first bytes of a file against its extension. */
export function sniffMatches(ext: string, head: Buffer): boolean {
  const hex = head.subarray(0, 12).toString('hex')
  const ascii = head.subarray(0, 12).toString('latin1')
  switch (ext) {
    case 'pdf':
      return ascii.startsWith('%PDF')
    case 'doc':
    case 'ppt':
    case 'xls':
      return hex.startsWith('d0cf11e0')
    case 'docx':
    case 'pptx':
    case 'xlsx':
      return hex.startsWith('504b0304')
    case 'mp4':
    case 'm4v':
    case 'm4a':
    case 'mov': {
      const box = head.subarray(4, 8).toString('latin1')
      return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(box)
    }
    case 'webm':
      return hex.startsWith('1a45dfa3')
    case 'mp3':
      return ascii.startsWith('ID3') || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)
    case 'ogg':
      return ascii.startsWith('OggS')
    case 'png':
      return hex.startsWith('89504e47')
    case 'jpg':
    case 'jpeg':
      return hex.startsWith('ffd8ff')
    case 'gif':
      return ascii.startsWith('GIF8')
    case 'webp':
      return ascii.startsWith('RIFF') && head.subarray(8, 12).toString('latin1') === 'WEBP'
    case 'txt':
    case 'csv':
      return !head.includes(0)
    default:
      return false
  }
}

export function storageKeyFor(purpose: MediaPurpose, id: string, ext: string) {
  const d = new Date()
  const ym = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  return `${purpose}/${ym}/${id}.${ext}`
}

/** A short-lived signed link to a private file. */
export function mediaUrl(id: string, opts: { download?: boolean; ttlSeconds?: number } = {}): string {
  return signMediaUrl(id, opts.ttlSeconds ?? 2 * 60 * 60, opts.download ? 'dl' : '')
}

export async function getMedia(id: string | null | undefined): Promise<MediaRow | null> {
  if (!id) return null
  const db = await getDb()
  const [row] = await db.select().from(media).where(eq(media.id, id))
  return row ?? null
}

/** Deletes a file from storage and the database. */
export async function deleteMedia(id: string) {
  const row = await getMedia(id)
  if (!row) return
  try {
    await storage().remove(row.storageKey)
  } catch (err) {
    console.error('[media] could not remove file', row.storageKey, err)
  }
  const db = await getDb()
  await db.delete(media).where(eq(media.id, id))
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}
