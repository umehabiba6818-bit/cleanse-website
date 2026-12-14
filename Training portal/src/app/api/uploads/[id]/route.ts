import { Readable } from 'node:stream'
import { loadMedia, canWriteUpload } from '@/lib/uploads'
import { storage, UploadTooLargeError } from '@/lib/storage'

/** Receives the file bytes for local and Replit storage (S3 storage uses presigned URLs instead). */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const m = await loadMedia(id)
  if (!m || m.status !== 'uploading') return Response.json({ error: 'Upload not found.' }, { status: 404 })
  if (!(await canWriteUpload(m, req.headers.get('x-upload-token')))) {
    return Response.json({ error: 'Not allowed.' }, { status: 403 })
  }
  if (storage().name === 's3') return Response.json({ error: 'Use the presigned upload URL.' }, { status: 400 })
  const declared = Number(req.headers.get('content-length') || 0)
  if (declared && declared > m.declaredSize + 1024) return Response.json({ error: 'File is larger than declared.' }, { status: 413 })
  if (!req.body) return Response.json({ error: 'Empty upload.' }, { status: 400 })
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body = Readable.fromWeb(req.body as any)
    const written = await storage().writeFromStream(m.storageKey, body, m.declaredSize + 1024)
    return Response.json({ ok: true, size: written })
  } catch (err) {
    if (err instanceof UploadTooLargeError) return Response.json({ error: 'File is too large.' }, { status: 413 })
    console.error('[upload] write failed', err)
    return Response.json({ error: 'Upload failed. Please try again.' }, { status: 500 })
  }
}
