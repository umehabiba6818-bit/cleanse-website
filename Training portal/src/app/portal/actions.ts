'use server'

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { candidates, media, moduleProgress, questions, recordings, roleplayResponses, scenarios } from '@/lib/db/schema'
import { currentCandidate } from '@/lib/auth/session'
import { trainingState } from '@/lib/training'
import { getSetting } from '@/lib/settings'
import { checkTestsComplete } from '@/lib/pipeline'
import { QuizError, saveAnswer, startAttempt, submitAttempt } from '@/lib/quiz'
import { BookingError, bookInterview, rescheduleInterview } from '@/lib/interviews'
import { queueTranscription } from '@/lib/jobs'

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }

async function candidateOrError() {
  const c = await currentCandidate()
  if (!c) return null
  return c
}

/* ------------------------------ Training ------------------------------ */

export async function completeModule(moduleId: string): Promise<Result<{ allComplete: boolean; nextModuleId: string | null }>> {
  const c = await candidateOrError()
  if (!c) return { ok: false, error: 'Please sign in again.' }
  if (c.stage !== 'training') return { ok: false, error: 'Training is not open for you right now.' }
  const state = await trainingState(c.id)
  const ms = state.modules.find((m) => m.module.id === moduleId)
  if (!ms || !ms.unlocked) return { ok: false, error: 'This module is locked.' }
  const threshold = Number(await getSetting('watch_threshold_percent'))
  if (ms.hasVideo && (ms.progress?.watchPercent ?? 0) < threshold) {
    return { ok: false, error: `Watch at least ${threshold}% of the video to mark this module complete.` }
  }
  if (ms.module.requireKnowledgeCheck && ms.knowledgeCheckCount > 0 && !ms.progress?.knowledgeCheckAt) {
    return { ok: false, error: 'Complete the knowledge check first.' }
  }
  const db = await getDb()
  const now = new Date()
  await db
    .insert(moduleProgress)
    .values({ candidateId: c.id, moduleId, completedAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: [moduleProgress.candidateId, moduleProgress.moduleId], set: { completedAt: now, updatedAt: now } })

  const after = await trainingState(c.id)
  if (after.allComplete && !c.trainingCompletedAt) {
    await db.update(candidates).set({ trainingCompletedAt: now, updatedAt: now }).where(eq(candidates.id, c.id))
    // If no assessments are set up, this moves the candidate on straight away.
    await checkTestsComplete(c.id)
  }
  const next = after.modules.find((m) => m.index === ms.index + 1)
  revalidatePath('/portal', 'layout')
  return { ok: true, allComplete: after.allComplete, nextModuleId: next?.module.id ?? null }
}

export async function submitKnowledgeCheck(
  moduleId: string,
  answers: Record<string, string>,
): Promise<Result<{ score: number; results: { questionId: string; correct: boolean; correctOptionId: string; explanation: string | null }[] }>> {
  const c = await candidateOrError()
  if (!c) return { ok: false, error: 'Please sign in again.' }
  const state = await trainingState(c.id)
  const ms = state.modules.find((m) => m.module.id === moduleId)
  if (!ms || !ms.unlocked) return { ok: false, error: 'This module is locked.' }
  const db = await getDb()
  const qs = await db
    .select()
    .from(questions)
    .where(and(eq(questions.moduleId, moduleId), eq(questions.useInKnowledgeCheck, true), eq(questions.isActive, true)))
  const ids = new Set(Object.keys(answers))
  const asked = qs.filter((q) => ids.has(q.id))
  if (!asked.length) return { ok: false, error: 'Answer the questions first.' }
  // Questions that also appear in the final quiz only say right/wrong, so the quiz answers don't leak.
  const results = asked.map((q) => {
    const correct = answers[q.id] === q.correctOptionId
    const reveal = !q.useInQuiz || correct
    return { questionId: q.id, correct, correctOptionId: reveal ? q.correctOptionId : '', explanation: reveal ? q.explanation : null }
  })
  const score = Math.round((results.filter((r) => r.correct).length / results.length) * 100)
  const now = new Date()
  await db
    .insert(moduleProgress)
    .values({ candidateId: c.id, moduleId, knowledgeCheckScore: score, knowledgeCheckAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [moduleProgress.candidateId, moduleProgress.moduleId],
      set: { knowledgeCheckScore: score, knowledgeCheckAt: now, updatedAt: now },
    })
  revalidatePath(`/portal/training/${moduleId}`)
  return { ok: true, score, results }
}

/* -------------------------------- Quiz -------------------------------- */

type Cand = NonNullable<Awaited<ReturnType<typeof currentCandidate>>>

async function testsOpen(): Promise<{ c: Cand } | { error: string }> {
  const c = await candidateOrError()
  if (!c) return { error: 'Please sign in again.' }
  if (c.stage !== 'training' || !c.trainingCompletedAt) return { error: 'Tests are not open for you right now.' }
  return { c }
}

export async function startQuiz(): Promise<Result> {
  const r = await testsOpen()
  if ('error' in r) return { ok: false, error: r.error }
  try {
    await startAttempt(r.c.id)
  } catch (err) {
    if (err instanceof QuizError) return { ok: false, error: err.message }
    throw err
  }
  revalidatePath('/portal/tests')
  return { ok: true }
}

export async function saveQuizAnswer(attemptId: string, questionId: string, optionId: string): Promise<Result> {
  const c = await candidateOrError()
  if (!c) return { ok: false, error: 'Please sign in again.' }
  try {
    await saveAnswer(c.id, attemptId, questionId, optionId)
    return { ok: true }
  } catch (err) {
    if (err instanceof QuizError) return { ok: false, error: err.message }
    throw err
  }
}

export async function submitQuiz(attemptId: string, answers: Record<string, string>): Promise<Result<{ score: number; passed: boolean }>> {
  const c = await candidateOrError()
  if (!c) return { ok: false, error: 'Please sign in again.' }
  try {
    const a = await submitAttempt(c.id, attemptId, answers)
    revalidatePath('/portal', 'layout')
    return { ok: true, score: a.score ?? 0, passed: !!a.passed }
  } catch (err) {
    if (err instanceof QuizError) return { ok: false, error: err.message }
    throw err
  }
}

/* ------------------------------ Roleplay ------------------------------ */

export async function submitRoleplay(
  scenarioId: string,
  input: { text?: string; recording?: { mediaId: string; mediaType: 'video' | 'audio'; durationSec: number; source: 'recorded' | 'uploaded' } },
): Promise<Result> {
  const r = await testsOpen()
  if ('error' in r) return { ok: false, error: r.error }
  const c = r.c
  const db = await getDb()
  const [sc] = await db.select().from(scenarios).where(and(eq(scenarios.id, scenarioId), eq(scenarios.isActive, true)))
  if (!sc) return { ok: false, error: 'This scenario is not available.' }
  const [existing] = await db
    .select({ id: roleplayResponses.id })
    .from(roleplayResponses)
    .where(and(eq(roleplayResponses.candidateId, c.id), eq(roleplayResponses.scenarioId, scenarioId)))
  if (existing) return { ok: false, error: "You've already submitted this answer." }

  let recordingId: string | null = null
  let text: string | null = null
  if (sc.responseType === 'text') {
    text = (input.text || '').trim()
    if (text.length < 5) return { ok: false, error: 'Write your reply before submitting.' }
    if (text.length > 3000) return { ok: false, error: 'Your reply is too long (3,000 characters max).' }
  } else {
    const rec = input.recording
    if (!rec) return { ok: false, error: 'Record your answer before submitting.' }
    if (rec.source !== 'recorded') return { ok: false, error: 'Please record your answer on this page.' }
    const [m] = await db.select().from(media).where(and(eq(media.id, rec.mediaId), eq(media.candidateId, c.id)))
    if (!m || m.purpose !== 'roleplay' || m.status !== 'ready') return { ok: false, error: 'Your recording could not be found. Please record again.' }
    const d = m.durationSec ?? rec.durationSec
    if (d && d > sc.maxDurationSec + 3) return { ok: false, error: `Answers can be up to ${Math.round(sc.maxDurationSec / 60)} minutes.` }
    const [row] = await db
      .insert(recordings)
      .values({
        candidateId: c.id,
        type: 'roleplay',
        mediaType: m.kind === 'audio' ? 'audio' : rec.mediaType,
        mediaId: m.id,
        durationSec: d || null,
        scenarioId: sc.id,
        source: rec.source,
      })
      .returning({ id: recordings.id })
    recordingId = row.id
    if (m.processing === 'done') await queueTranscription(row.id)
  }
  try {
    await db.insert(roleplayResponses).values({
      candidateId: c.id,
      scenarioId: sc.id,
      scenarioTitle: sc.title,
      scenarioPrompt: sc.prompt,
      recordingId,
      textResponse: text,
    })
  } catch {
    return { ok: false, error: "You've already submitted this answer." }
  }
  await checkTestsComplete(c.id)
  revalidatePath('/portal', 'layout')
  return { ok: true }
}

/* ------------------------------ Interview ----------------------------- */

export async function bookSlot(slotId: string): Promise<Result> {
  const c = await candidateOrError()
  if (!c) return { ok: false, error: 'Please sign in again.' }
  try {
    await bookInterview(c.id, slotId)
  } catch (err) {
    if (err instanceof BookingError) return { ok: false, error: err.message }
    console.error('[interview] booking failed', err)
    return { ok: false, error: 'Booking failed. Please try again.' }
  }
  revalidatePath('/portal', 'layout')
  return { ok: true }
}

export async function rescheduleSlot(slotId: string): Promise<Result> {
  const c = await candidateOrError()
  if (!c) return { ok: false, error: 'Please sign in again.' }
  try {
    await rescheduleInterview(c.id, slotId)
  } catch (err) {
    if (err instanceof BookingError) return { ok: false, error: err.message }
    console.error('[interview] reschedule failed', err)
    return { ok: false, error: 'Rescheduling failed. Please try again.' }
  }
  revalidatePath('/portal', 'layout')
  return { ok: true }
}

