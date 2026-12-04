import { z } from 'zod'
import { getDb } from '@/lib/db'
import { media, type MediaPurpose } from '@/lib/db/schema'
import { contentTypeFor, extOf, kindForExt, purposeRule, storageKeyFor, formatBytes } from '@/lib/media'
import { getSetting } from '@/lib/settings'
import { storage } from '@/lib/storage'
import { uploadActorFor } from '@/lib/uploads'
import { randomToken, sha256 } from '@/lib/security'
import { rateLimit } from '@/lib/ratelimit'

const Body = z.object({
  purpose: z.enum(['intro', 'resume', 'roleplay', 'module_video', 'module_attachment', 'scenario_attachment']),
  filename: z.string().min(1).max(200),
  size: z.number().int().positive(),
  contentType: z.string().max(120).optional(),
})

function clientIp(req: Request) {
  return (req.headers.get('x-forwarded-for')?.split(',')[0] || req.headers.get('x-real-ip') || 'local').trim()
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Invalid upload request.' }, { status: 400 })
  const { purpose, filename, size, contentType } = parsed.data

  const actor = await uploadActorFor(purpose as MediaPurpose)
  if ('error' in actor) return Response.json({ error: actor.error }, { status: actor.status })

  if (actor.type === 'applicant' && !(await rateLimit(`upload:${clientIp(req)}`, 40, 3600))) {
    return Response.json({ error: 'Too many uploads. Please try again later.' }, { status: 429 })
  }

  const rule = purposeRule(purpose as MediaPurpose, Number(await getSetting('recording_max_mb')))
  const ext = extOf(filename)
  if (!rule.exts.includes(ext)) {
    return Response.json({ error: `That file type isn't supported. Please use ${rule.label}.` }, { status: 415 })
  }
  if (size > rule.maxBytes) {
    return Response.json({ error: `That file is too large. The limit is ${formatBytes(rule.maxBytes)}.` }, { status: 413 })
  }

  const kind = kindForExt(ext, contentType)
  if ((purpose === 'intro' || purpose === 'roleplay') && kind !== 'video' && kind !== 'audio') {
    return Response.json({ error: 'Please record a video or voice answer.' }, { status: 415 })
  }
  if (purpose === 'intro' && kind !== 'video') {
    return Response.json({ error: 'Your intro needs to be a video recorded with your camera.' }, { status: 415 })
  }
  const id = crypto.randomUUID()
  const key = storageKeyFor(purpose as MediaPurpose, id, ext)
  const type = contentTypeFor(ext, kind)
  const uploadToken = actor.type === 'applicant' ? randomToken(24) : null

  const db = await getDb()
  await db.insert(media).values({
    id,
    purpose: purpose as MediaPurpose,
    candidateId: actor.type === 'candidate' ? actor.id : null,
    uploadedByAdminId: actor.type === 'admin' ? actor.id : null,
    uploadTokenHash: uploadToken ? sha256(uploadToken) : null,
    storageKey: key,
    originalFilename: filename.replace(/[^\w.\- ()]/g, '_').slice(0, 150),
    contentType: type,
    kind,
    declaredSize: size,
    status: 'uploading',
  })

  const target = await storage().uploadTarget(key, type, id)
  return Response.json({ mediaId: id, uploadToken, upload: target })
}
