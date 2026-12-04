import { eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { media } from '@/lib/db/schema'
import { loadMedia, canWriteUpload } from '@/lib/uploads'
import { storage } from '@/lib/storage'
import { extOf, sniffMatches, mediaUrl } from '@/lib/media'
import { enqueueJob } from '@/lib/jobs'

/** Confirms an upload: checks the file arrived, matches its type, then queues compression. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { durationSec?: number }
  const m = await loadMedia(id)
  if (!m || m.status !== 'uploading') return Response.json({ error: 'Upload not found.' }, { status: 404 })
  if (!(await canWriteUpload(m, req.headers.get('x-upload-token')))) {
    return Response.json({ error: 'Not allowed.' }, { status: 403 })
  }
  const st = storage()
  const stat = await st.stat(m.storageKey)
  if (!stat || stat.size === 0) return Response.json({ error: 'The file did not arrive. Please try again.' }, { status: 400 })

  const head = await st.readHead(m.storageKey, 64)
  const ext = extOf(m.storageKey)
  if (!sniffMatches(ext, head)) {
    await st.remove(m.storageKey).catch(() => {})
    const db = await getDb()
    await db.update(media).set({ status: 'failed' }).where(eq(media.id, m.id))
    return Response.json({ error: "That file doesn't look like a valid " + ext.toUpperCase() + ' file.' }, { status: 415 })
  }

  const duration = typeof body.durationSec === 'number' && Number.isFinite(body.durationSec) && body.durationSec > 0 ? body.durationSec : null
  const needsProcessing = (m.kind === 'video' || m.kind === 'audio') && ['intro', 'roleplay', 'module_video'].includes(m.purpose)
  const db = await getDb()
  await db
    .update(media)
    .set({ status: 'ready', sizeBytes: stat.size, durationSec: duration, processing: needsProcessing ? 'queued' : 'none' })
    .where(eq(media.id, m.id))
  if (needsProcessing) await enqueueJob('process_media', { mediaId: m.id })

  return Response.json({ ok: true, mediaId: m.id, kind: m.kind, size: stat.size, url: m.uploadTokenHash ? null : mediaUrl(m.id) })
}
