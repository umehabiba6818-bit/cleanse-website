import 'server-only'
import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { media, type MediaPurpose } from './db/schema'
import { currentAdmin, currentCandidate } from './auth/session'
import { adminCan } from './auth/guards'
import { sha256, safeEqual } from './security'
import type { MediaRow } from './media'
import { STAGES_WITH_TRAINING_ACCESS } from './constants'

export type UploadActor =
  | { type: 'applicant' }
  | { type: 'candidate'; id: string; stage: string; trainingCompletedAt: Date | null }
  | { type: 'admin'; id: string }

/** Who may start an upload for a given purpose. */
export async function uploadActorFor(purpose: MediaPurpose): Promise<UploadActor | { error: string; status: number }> {
  if (purpose === 'intro' || purpose === 'resume') return { type: 'applicant' }
  if (purpose === 'roleplay') {
    const c = await currentCandidate()
    if (!c) return { error: 'Please sign in again.', status: 401 }
    if (c.stage !== 'training' || !c.trainingCompletedAt) return { error: 'Tests are not open for you right now.', status: 403 }
    return { type: 'candidate', id: c.id, stage: c.stage, trainingCompletedAt: c.trainingCompletedAt }
  }
  const a = await currentAdmin()
  if (!a) return { error: 'Please sign in again.', status: 401 }
  if (!(await adminCan(a, 'content.manage'))) return { error: "Your role can't upload content.", status: 403 }
  return { type: 'admin', id: a.id }
}

/** Checks that the current request may write to / finish an upload. */
export async function canWriteUpload(m: MediaRow, uploadToken: string | null): Promise<boolean> {
  if (m.uploadTokenHash) return !!uploadToken && safeEqual(sha256(uploadToken), m.uploadTokenHash)
  if (m.candidateId) {
    const c = await currentCandidate()
    return !!c && c.id === m.candidateId
  }
  if (m.uploadedByAdminId) {
    const a = await currentAdmin()
    return !!a && (await adminCan(a, 'content.manage'))
  }
  return false
}

/** Checks that the signed-in person may view a stored file. */
export async function canReadMedia(m: MediaRow): Promise<boolean> {
  const admin = await currentAdmin()
  if (admin) return true
  const c = await currentCandidate()
  if (!c) return false
  if (m.candidateId === c.id) return true
  if ((m.purpose === 'module_video' || m.purpose === 'module_attachment') && STAGES_WITH_TRAINING_ACCESS.includes(c.stage)) {
    return true
  }
  if (m.purpose === 'scenario_attachment' && (c.stage === 'training' || c.stage === 'tests_submitted')) return true
  return false
}

export async function loadMedia(id: string) {
  const db = await getDb()
  const [m] = await db.select().from(media).where(eq(media.id, id))
  return m ?? null
}
