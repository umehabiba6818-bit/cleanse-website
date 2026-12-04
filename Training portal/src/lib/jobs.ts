import 'server-only'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import { after } from 'next/server'
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, lte, notInArray, or } from 'drizzle-orm'
import { getDb } from './db'
import { candidates, jobs, media, moduleAttachments, modules, recordings, scenarios } from './db/schema'
import { processOutbox, queueEmail } from './email/send'
import { sendInterviewReminders } from './interviews'
import { finalizeExpired } from './quiz'
import { getSettings } from './settings'
import { trainingState } from './training'
import { appUrl } from './env'
import { firstName, fmtDateTime } from './format'
import { deleteMedia, storageKeyFor } from './media'
import { storage } from './storage'
import { ffmpegPath, extractSpeechAudio, transcode } from './ffmpeg'
import { transcribeFile, transcriptionStatus } from './transcribe'
import { audit } from './audit'

/**
 * Background work, run every minute by the in-process ticker (src/instrumentation.ts)
 * and/or by an external scheduler calling /api/cron with CRON_SECRET.
 */

export async function enqueueJob(type: 'process_media' | 'transcribe', payload: Record<string, string>, delayMs = 0) {
  const db = await getDb()
  await db.insert(jobs).values({ type, payload, runAfter: new Date(Date.now() + delayMs) })
  if (delayMs === 0) {
    // Start promptly instead of waiting for the next tick.
    const run = () => runJobs(1).catch((e) => console.error('[jobs] run failed', e))
    try {
      after(run)
    } catch {
      void run()
    }
  }
}

let ticking = false
let lastDaily = 0

export async function tick() {
  if (ticking) return
  ticking = true
  const steps: [string, () => Promise<unknown>][] = [
    ['outbox', () => processOutbox(50)],
    ['quiz', () => finalizeExpired()],
    ['training reminders', trainingReminders],
    ['interview reminders', sendInterviewReminders],
    ['jobs', () => runJobs(2)],
  ]
  if (Date.now() - lastDaily > 6 * 3600_000) {
    steps.push(['retention', applyRetention], ['cleanup', cleanupOrphans])
  }
  try {
    for (const [name, fn] of steps) {
      try {
        await fn()
      } catch (err) {
        console.error(`[jobs] ${name} failed`, err)
      }
    }
    if (Date.now() - lastDaily > 6 * 3600_000) lastDaily = Date.now()
  } finally {
    ticking = false
  }
}

async function trainingReminders() {
  const db = await getDb()
  const s = await getSettings()
  const now = new Date()
  const horizon = new Date(now.getTime() + Number(s.training_reminder_hours) * 3600_000)
  const due = await db
    .select()
    .from(candidates)
    .where(
      and(
        eq(candidates.stage, 'training'),
        isNull(candidates.trainingReminderSentAt),
        isNotNull(candidates.trainingDeadline),
        gt(candidates.trainingDeadline, now),
        lte(candidates.trainingDeadline, horizon),
      ),
    )
  for (const c of due) {
    const t = await trainingState(c.id)
    if (!t.allComplete) {
      await queueEmail({
        templateKey: 'training_deadline_reminder',
        to: c.email,
        toName: c.fullName,
        candidateId: c.id,
        vars: {
          first_name: firstName(c.fullName),
          modules_completed: t.completedCount,
          module_count: t.total,
          training_deadline: fmtDateTime(c.trainingDeadline),
          login_link: `${appUrl()}/portal/training`,
        },
      })
    }
    await db.update(candidates).set({ trainingReminderSentAt: now }).where(eq(candidates.id, c.id))
  }
}

export async function runJobs(limit: number) {
  const db = await getDb()
  const due = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.status, 'queued'), lte(jobs.runAfter, new Date())))
    .orderBy(asc(jobs.createdAt))
    .limit(limit)
  for (const job of due) {
    const claimed = await db
      .update(jobs)
      .set({ status: 'running', attempts: job.attempts + 1, updatedAt: new Date() })
      .where(and(eq(jobs.id, job.id), eq(jobs.status, 'queued')))
      .returning()
    if (!claimed.length) continue
    try {
      if (job.type === 'process_media') await processMedia(job.payload.mediaId)
      if (job.type === 'transcribe') await transcribeRecording(job.payload.recordingId)
      await db.update(jobs).set({ status: 'done', updatedAt: new Date(), lastError: null }).where(eq(jobs.id, job.id))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      const retry = job.attempts + 1 < 3
      await db
        .update(jobs)
        .set({
          status: retry ? 'queued' : 'failed',
          lastError: message.slice(0, 1000),
          runAfter: new Date(Date.now() + 5 * 60_000),
          updatedAt: new Date(),
        })
        .where(eq(jobs.id, job.id))
      if (!retry && job.type === 'process_media') {
        await db.update(media).set({ processing: 'failed', processingError: message.slice(0, 500) }).where(eq(media.id, job.payload.mediaId))
      }
      if (!retry && job.type === 'transcribe') {
        await db.update(recordings).set({ transcriptStatus: 'failed' }).where(eq(recordings.id, job.payload.recordingId))
      }
    }
  }
}

/** Compresses a recording or training video to MP4/M4A so it plays on every device. */
async function processMedia(mediaId: string) {
  const db = await getDb()
  const [m] = await db.select().from(media).where(eq(media.id, mediaId))
  if (!m || m.status !== 'ready') return
  if (!ffmpegPath()) {
    await db.update(media).set({ processing: 'skipped', processingError: 'ffmpeg is not available on this server' }).where(eq(media.id, m.id))
    return
  }
  await db.update(media).set({ processing: 'running' }).where(eq(media.id, m.id))
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'cleanse-media-'))
  try {
    const st = storage()
    let input = st.localPath?.(m.storageKey)
    if (!input) {
      input = path.join(tmp, 'input')
      await st.downloadToFile(m.storageKey, input)
    }
    const isTraining = m.purpose === 'module_video'
    const result = await transcode(input, tmp, { maxHeight: isTraining ? 1080 : 720, crf: isTraining ? 23 : 28 })
    const stat = await fsp.stat(result.output)
    const ext = result.kind === 'video' ? 'mp4' : 'm4a'
    const newKey = storageKeyFor(m.purpose, `${m.id}-p`, ext)
    const contentType = result.kind === 'video' ? 'video/mp4' : 'audio/mp4'
    await st.uploadFromFile(newKey, result.output, contentType)
    await db
      .update(media)
      .set({
        storageKey: newKey,
        contentType,
        kind: result.kind,
        sizeBytes: stat.size,
        durationSec: result.duration ?? m.durationSec,
        processing: 'done',
        processingError: null,
      })
      .where(eq(media.id, m.id))
    if (newKey !== m.storageKey) await st.remove(m.storageKey).catch(() => {})
    if (result.duration) {
      if (m.purpose === 'module_video') await db.update(modules).set({ videoDurationSec: result.duration }).where(eq(modules.videoMediaId, m.id))
      await db.update(recordings).set({ durationSec: result.duration }).where(eq(recordings.mediaId, m.id))
    }
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true })
  }
  // Transcribe intro/roleplay recordings once they're compressed.
  if (m.purpose === 'intro' || m.purpose === 'roleplay') {
    const recs = await db.select().from(recordings).where(eq(recordings.mediaId, m.id))
    for (const r of recs) await queueTranscription(r.id)
  }
}

export async function queueTranscription(recordingId: string) {
  const db = await getDb()
  if (!transcriptionStatus().ok) {
    await db.update(recordings).set({ transcriptStatus: 'not_configured' }).where(eq(recordings.id, recordingId))
    return
  }
  await db.update(recordings).set({ transcriptStatus: 'queued' }).where(eq(recordings.id, recordingId))
  await enqueueJob('transcribe', { recordingId })
}

async function transcribeRecording(recordingId: string) {
  const db = await getDb()
  const [r] = await db.select().from(recordings).where(eq(recordings.id, recordingId))
  if (!r) return
  const [m] = await db.select().from(media).where(eq(media.id, r.mediaId))
  if (!m) return
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'cleanse-stt-'))
  try {
    const st = storage()
    let input = st.localPath?.(m.storageKey)
    if (!input) {
      input = path.join(tmp, 'input')
      await st.downloadToFile(m.storageKey, input)
    }
    const mp3 = path.join(tmp, 'speech.mp3')
    await extractSpeechAudio(input, mp3)
    const text = await transcribeFile(mp3)
    await db.update(recordings).set({ transcript: text, transcriptStatus: 'done' }).where(eq(recordings.id, r.id))
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true })
  }
}

/** PIPEDA retention rule: delete rejected candidates' data after N months (Settings). */
async function applyRetention() {
  const s = await getSettings()
  if (!s.retention_enabled) return
  const months = Number(s.retention_months)
  if (!months || months < 1) return
  const db = await getDb()
  const cutoff = new Date(Date.now() - months * 30 * 86400_000)
  const old = await db
    .select({ id: candidates.id })
    .from(candidates)
    .where(and(eq(candidates.stage, 'rejected'), lt(candidates.stageChangedAt, cutoff)))
  for (const c of old) await deleteCandidateData(c.id)
  if (old.length) await audit(null, 'retention.deleted_candidates', 'candidate', undefined, { count: old.length, months })
}

/** Removes a candidate, their files and everything linked to them. */
export async function deleteCandidateData(candidateId: string) {
  const db = await getDb()
  const files = await db.select({ id: media.id }).from(media).where(eq(media.candidateId, candidateId))
  const [c] = await db.select({ resume: candidates.resumeMediaId }).from(candidates).where(eq(candidates.id, candidateId))
  const ids = new Set(files.map((f) => f.id))
  if (c?.resume) ids.add(c.resume)
  for (const id of ids) await deleteMedia(id)
  await db.delete(candidates).where(eq(candidates.id, candidateId))
}

/** Removes abandoned uploads (e.g. an applicant who recorded but never submitted). */
async function cleanupOrphans() {
  const db = await getDb()
  const dayAgo = new Date(Date.now() - 24 * 3600_000)
  const usedByModules = db.select({ id: modules.videoMediaId }).from(modules).where(isNotNull(modules.videoMediaId))
  const usedByAttachments = db.select({ id: moduleAttachments.mediaId }).from(moduleAttachments)
  const usedByScenarios = db.select({ id: scenarios.attachmentMediaId }).from(scenarios).where(isNotNull(scenarios.attachmentMediaId))
  const usedByRecordings = db.select({ id: recordings.mediaId }).from(recordings)
  const usedAsResume = db.select({ id: candidates.resumeMediaId }).from(candidates).where(isNotNull(candidates.resumeMediaId))
  const orphans = await db
    .select({ id: media.id })
    .from(media)
    .where(
      and(
        lt(media.createdAt, dayAgo),
        or(
          eq(media.status, 'uploading'),
          and(inArray(media.purpose, ['intro', 'resume']), isNull(media.candidateId)),
          and(eq(media.purpose, 'resume'), notInArray(media.id, usedAsResume)),
          and(inArray(media.purpose, ['intro', 'roleplay']), notInArray(media.id, usedByRecordings)),
          and(eq(media.purpose, 'module_video'), notInArray(media.id, usedByModules)),
          and(eq(media.purpose, 'module_attachment'), notInArray(media.id, usedByAttachments)),
          and(eq(media.purpose, 'scenario_attachment'), notInArray(media.id, usedByScenarios)),
        ),
      ),
    )
  for (const o of orphans) await deleteMedia(o.id)
  // Old finished jobs.
  await db.delete(jobs).where(and(eq(jobs.status, 'done'), lt(jobs.updatedAt, new Date(Date.now() - 7 * 86400_000))))
}
