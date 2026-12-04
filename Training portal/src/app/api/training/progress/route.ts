import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { moduleProgress, modules } from '@/lib/db/schema'
import { currentCandidate } from '@/lib/auth/session'
import { trainingState, mergeRanges, coveredSeconds } from '@/lib/training'
import { getMedia } from '@/lib/media'
import { getSetting } from '@/lib/settings'
import { STAGES_WITH_TRAINING_ACCESS } from '@/lib/constants'

const Body = z.object({
  moduleId: z.string().min(1).max(64),
  ranges: z.array(z.tuple([z.number(), z.number()])).max(500),
  position: z.number().min(0).max(36000),
  duration: z.number().min(0).max(36000),
})

/**
 * Records which parts of a training video the candidate actually watched.
 * Only seconds that were played count toward the 90% rule, so skipping ahead doesn't help.
 */
export async function POST(req: Request) {
  const c = await currentCandidate()
  if (!c) return Response.json({ error: 'Please sign in again.' }, { status: 401 })
  if (!STAGES_WITH_TRAINING_ACCESS.includes(c.stage)) return Response.json({ error: 'Training is not open.' }, { status: 403 })
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Invalid progress report.' }, { status: 400 })
  const { moduleId, ranges, position } = parsed.data

  const state = await trainingState(c.id)
  const ms = state.modules.find((m) => m.module.id === moduleId)
  if (!ms || !ms.unlocked) return Response.json({ error: 'This module is locked.' }, { status: 403 })

  const db = await getDb()
  // Prefer the server-measured duration; fall back to what the player reported.
  let duration = ms.module.videoDurationSec || 0
  if (ms.module.videoSource === 'upload') {
    const m = await getMedia(ms.module.videoMediaId)
    if (m?.durationSec) duration = m.durationSec
  }
  if (!duration && parsed.data.duration > 0) {
    duration = parsed.data.duration
    await db.update(modules).set({ videoDurationSec: duration }).where(eq(modules.id, moduleId))
  }
  if (!duration) return Response.json({ error: 'Video length unknown.' }, { status: 400 })

  const existing = ms.progress
  const prevRanges = existing?.watchedRanges ?? []
  const prevCovered = coveredSeconds(mergeRanges(prevRanges), duration)
  const merged = mergeRanges([...prevRanges, ...ranges.map(([a, b]) => [Math.max(0, a), Math.min(b, duration)] as [number, number])])
  let covered = coveredSeconds(merged, duration)

  // Plausibility check: watched time can't grow faster than real time at 2x speed (plus slack).
  const now = Date.now()
  const elapsed = existing?.lastReportAt ? (now - existing.lastReportAt.getTime()) / 1000 : 30
  const allowedGain = elapsed * 2.2 + 20
  let finalRanges = merged
  if (covered - prevCovered > allowedGain) {
    finalRanges = mergeRanges(prevRanges)
    covered = prevCovered
  }

  const percent = Math.min(100, Math.round((covered / duration) * 1000) / 10)
  const values = {
    candidateId: c.id,
    moduleId,
    watchedRanges: finalRanges,
    watchPercent: Math.max(existing?.watchPercent ?? 0, percent),
    lastPosition: Math.min(position, duration),
    lastReportAt: new Date(now),
    updatedAt: new Date(now),
  }
  await db
    .insert(moduleProgress)
    .values(values)
    .onConflictDoUpdate({
      target: [moduleProgress.candidateId, moduleProgress.moduleId],
      set: { watchedRanges: values.watchedRanges, watchPercent: values.watchPercent, lastPosition: values.lastPosition, lastReportAt: values.lastReportAt, updatedAt: values.updatedAt },
    })
  const threshold = Number(await getSetting('watch_threshold_percent'))
  return Response.json({ percent: values.watchPercent, canComplete: values.watchPercent >= threshold, threshold, completed: !!existing?.completedAt })
}
