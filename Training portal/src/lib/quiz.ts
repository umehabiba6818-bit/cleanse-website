import 'server-only'
import crypto from 'node:crypto'
import { and, desc, eq, lt } from 'drizzle-orm'
import { getDb } from './db'
import { questions, quizAttempts } from './db/schema'
import { getSettings } from './settings'
import { checkTestsComplete } from './pipeline'

export type AttemptRow = typeof quizAttempts.$inferSelect
const GRACE_MS = 30_000

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export class QuizError extends Error {}

export async function quizStatus(candidateId: string) {
  const db = await getDb()
  const s = await getSettings()
  await finalizeExpired(candidateId)
  const attempts = await db.select().from(quizAttempts).where(eq(quizAttempts.candidateId, candidateId)).orderBy(desc(quizAttempts.startedAt))
  const bank = await db.$count(questions, and(eq(questions.useInQuiz, true), eq(questions.isActive, true)))
  const submitted = attempts.filter((a) => a.status === 'submitted')
  const inProgress = attempts.find((a) => a.status === 'in_progress') ?? null
  const passed = submitted.some((a) => a.passed)
  const allowed = 1 + Number(s.quiz_retries)
  const remaining = Math.max(0, allowed - submitted.length)
  const lastSubmitted = submitted[0]
  const waitUntil =
    lastSubmitted?.submittedAt && !passed && remaining > 0
      ? new Date(lastSubmitted.submittedAt.getTime() + Number(s.quiz_retry_wait_hours) * 3600_000)
      : null
  const canStart = !!s.quiz_enabled && bank > 0 && !passed && remaining > 0 && !inProgress && (!waitUntil || waitUntil.getTime() <= Date.now())
  return {
    enabled: !!s.quiz_enabled,
    bank,
    questionCount: Math.min(Number(s.quiz_question_count), bank),
    timeLimitMin: Number(s.quiz_time_limit_minutes),
    passMark: Number(s.quiz_pass_mark),
    allowed,
    remaining,
    attempts,
    submitted,
    inProgress,
    passed,
    waitUntil: waitUntil && waitUntil.getTime() > Date.now() ? waitUntil : null,
    canStart,
  }
}

export async function startAttempt(candidateId: string) {
  const status = await quizStatus(candidateId)
  if (status.inProgress) return status.inProgress
  if (!status.enabled || status.bank === 0) throw new QuizError('The quiz is not available yet.')
  if (status.passed) throw new QuizError("You've already passed the quiz.")
  if (status.remaining <= 0) throw new QuizError('You have no quiz attempts left.')
  if (status.waitUntil) throw new QuizError('You can retry the quiz after the waiting period.')
  const db = await getDb()
  const pool = await db.select().from(questions).where(and(eq(questions.useInQuiz, true), eq(questions.isActive, true)))
  const picked = shuffle(pool).slice(0, status.questionCount)
  const items = picked.map((q) => ({
    questionId: q.id,
    text: q.text,
    // True/false keeps its natural order; multiple choice options are shuffled.
    options: q.kind === 'true_false' ? q.options : shuffle(q.options),
    correctOptionId: q.correctOptionId,
  }))
  const now = new Date()
  const [row] = await db
    .insert(quizAttempts)
    .values({
      candidateId,
      items,
      total: items.length,
      passMark: status.passMark,
      startedAt: now,
      expiresAt: new Date(now.getTime() + status.timeLimitMin * 60_000),
    })
    .returning()
  return row
}

export async function saveAnswer(candidateId: string, attemptId: string, questionId: string, optionId: string) {
  const db = await getDb()
  const [a] = await db.select().from(quizAttempts).where(and(eq(quizAttempts.id, attemptId), eq(quizAttempts.candidateId, candidateId)))
  if (!a || a.status !== 'in_progress') throw new QuizError('This attempt is closed.')
  if (Date.now() > a.expiresAt.getTime() + GRACE_MS) {
    await grade(a, true)
    throw new QuizError("Time's up. Your answers were submitted.")
  }
  const item = a.items.find((i) => i.questionId === questionId)
  if (!item || !item.options.some((o) => o.id === optionId)) throw new QuizError('Invalid answer.')
  await db
    .update(quizAttempts)
    .set({ answers: { ...a.answers, [questionId]: optionId } })
    .where(eq(quizAttempts.id, a.id))
}

export async function submitAttempt(candidateId: string, attemptId: string, finalAnswers?: Record<string, string>) {
  const db = await getDb()
  const [a] = await db.select().from(quizAttempts).where(and(eq(quizAttempts.id, attemptId), eq(quizAttempts.candidateId, candidateId)))
  if (!a) throw new QuizError('Attempt not found.')
  if (a.status === 'submitted') return a
  const late = Date.now() > a.expiresAt.getTime() + GRACE_MS
  let answers = a.answers
  // Answers sent with the submit are accepted only within the time limit.
  if (finalAnswers && !late) {
    answers = { ...answers }
    for (const item of a.items) {
      const v = finalAnswers[item.questionId]
      if (v && item.options.some((o) => o.id === v)) answers[item.questionId] = v
    }
  }
  return grade({ ...a, answers }, late)
}

async function grade(a: AttemptRow, timedOut: boolean) {
  const db = await getDb()
  const correct = a.items.filter((i) => a.answers[i.questionId] === i.correctOptionId).length
  const score = a.total ? Math.round((correct / a.total) * 100) : 0
  const passed = score >= a.passMark
  const [row] = await db
    .update(quizAttempts)
    .set({ status: 'submitted', answers: a.answers, correctCount: correct, score, passed, timedOut, submittedAt: new Date() })
    .where(and(eq(quizAttempts.id, a.id), eq(quizAttempts.status, 'in_progress')))
    .returning()
  if (row) await checkTestsComplete(a.candidateId)
  return row ?? a
}

/** Grades attempts whose timer ran out without a submit (e.g. the tab was closed). */
export async function finalizeExpired(candidateId?: string) {
  const db = await getDb()
  const cutoff = new Date(Date.now() - GRACE_MS)
  const where = candidateId
    ? and(eq(quizAttempts.status, 'in_progress'), lt(quizAttempts.expiresAt, cutoff), eq(quizAttempts.candidateId, candidateId))
    : and(eq(quizAttempts.status, 'in_progress'), lt(quizAttempts.expiresAt, cutoff))
  const expired = await db.select().from(quizAttempts).where(where)
  for (const a of expired) await grade(a, true)
}
