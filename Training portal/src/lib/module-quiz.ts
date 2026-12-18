import 'server-only'
import crypto from 'node:crypto'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { getDb } from './db'
import { candidates, moduleProgress, moduleQuizAttempts, questions, type ModuleQuizItem } from './db/schema'
import { getSettings } from './settings'
import { trainingState, type ModuleState } from './training'
import { checkTestsComplete } from './pipeline'

/**
 * The short quiz at the end of each module. Passing it opens the next module.
 * Tries are not limited, but each new try brings questions the candidate saw longest ago (or never).
 */

export type ModuleQuizAttempt = typeof moduleQuizAttempts.$inferSelect

/** One question as the candidate sees it: never with the right answer. */
export type ServedQuestion = { id: string; text: string; options: { id: string; text: string }[] }

export type ModuleQuizResult = {
  passed: boolean
  correct: number
  total: number
  needed: number
  /** The right answer and its explanation only come with a right answer or a passed quiz, so a new try is still a test. */
  questions: (ServedQuestion & { picked: string; correct: boolean; correctOptionId: string | null; explanation: string | null; videoAtSec: number | null })[]
}

export const neededToPass = (total: number, passMark: number) => Math.min(total, Math.max(1, Math.ceil((total * passMark) / 100 - 1e-9)))

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const serve = (items: ModuleQuizItem[]): ServedQuestion[] => items.map((q) => ({ id: q.questionId, text: q.text, options: q.options }))

export async function moduleAttempts(candidateId: string, moduleId?: string) {
  const db = await getDb()
  return db
    .select()
    .from(moduleQuizAttempts)
    .where(and(eq(moduleQuizAttempts.candidateId, candidateId), moduleId ? eq(moduleQuizAttempts.moduleId, moduleId) : undefined))
    .orderBy(desc(moduleQuizAttempts.startedAt))
}

/** What the module page shows before a candidate starts: how many questions, how many must be right, and how earlier tries went. */
export async function moduleQuizInfo(candidateId: string, moduleId: string) {
  const s = await getSettings()
  const db = await getDb()
  const bank = await db.$count(questions, and(eq(questions.moduleId, moduleId), eq(questions.useInKnowledgeCheck, true), eq(questions.isActive, true)))
  const attempts = await moduleAttempts(candidateId, moduleId)
  const submitted = attempts.filter((a) => a.status === 'submitted')
  const open = attempts.find((a) => a.status === 'in_progress') ?? null
  const count = Math.min(Number(s.module_quiz_question_count), bank)
  return {
    count,
    needed: neededToPass(count, Number(s.module_quiz_pass_mark)),
    tries: submitted.length,
    last: submitted[0] ? { correct: submitted[0].correctCount ?? 0, total: submitted[0].total } : null,
    open: open ? { id: open.id, questions: serve(open.items) } : null,
  }
}

/** Starts a try, or hands back the one that is still open. */
export async function startModuleAttempt(candidateId: string, moduleId: string) {
  const db = await getDb()
  const s = await getSettings()
  const attempts = await moduleAttempts(candidateId, moduleId)
  const open = attempts.find((a) => a.status === 'in_progress')
  if (open) return open
  const pool = await db
    .select()
    .from(questions)
    .where(and(eq(questions.moduleId, moduleId), eq(questions.useInKnowledgeCheck, true), eq(questions.isActive, true)))
  if (!pool.length) return null
  // How many tries ago each question was last asked; never asked comes first.
  const age = new Map<string, number>()
  attempts.forEach((a, i) => a.items.forEach((q) => age.has(q.questionId) || age.set(q.questionId, i)))
  const picked = shuffle(pool)
    .sort((a, b) => (age.get(b.id) ?? Infinity) - (age.get(a.id) ?? Infinity) || 0)
    .slice(0, Number(s.module_quiz_question_count))
  const items: ModuleQuizItem[] = shuffle(picked).map((q) => ({
    questionId: q.id,
    text: q.text,
    options: q.kind === 'true_false' ? q.options : shuffle(q.options),
    correctOptionId: q.correctOptionId,
    explanation: q.explanation,
    videoAtSec: q.videoAtSec,
    inFinalQuiz: q.useInQuiz,
  }))
  const [row] = await db
    .insert(moduleQuizAttempts)
    .values({ candidateId, moduleId, items, total: items.length, passMark: Number(s.module_quiz_pass_mark) })
    .returning()
  return row
}

export function gradeItems(items: ModuleQuizItem[], answers: Record<string, string>, passMark: number): ModuleQuizResult {
  const correct = items.filter((q) => answers[q.questionId] === q.correctOptionId).length
  const needed = neededToPass(items.length, passMark)
  const passed = correct >= needed
  return {
    passed,
    correct,
    total: items.length,
    needed,
    questions: items.map((q) => {
      const right = answers[q.questionId] === q.correctOptionId
      const reveal = right || (passed && !q.inFinalQuiz)
      return {
        id: q.questionId,
        text: q.text,
        options: q.options,
        picked: answers[q.questionId],
        correct: right,
        correctOptionId: reveal ? q.correctOptionId : null,
        explanation: reveal ? q.explanation : null,
        videoAtSec: right ? null : q.videoAtSec,
      }
    }),
  }
}

/** Marks one try. Returns null when it is not open any more (a double click, another tab). */
export async function submitModuleAttempt(candidateId: string, attemptId: string, answers: Record<string, string>) {
  const db = await getDb()
  const [a] = await db.select().from(moduleQuizAttempts).where(and(eq(moduleQuizAttempts.id, attemptId), eq(moduleQuizAttempts.candidateId, candidateId)))
  if (!a) return null
  const clean = Object.fromEntries(a.items.map((q) => [q.questionId, String(answers[q.questionId] ?? '').slice(0, 64)]))
  if (a.items.some((q) => !q.options.some((o) => o.id === clean[q.questionId]))) return { error: 'Answer every question first.' as const }
  const result = gradeItems(a.items, clean, a.passMark)
  const score = Math.round((result.correct / result.total) * 100)
  const now = new Date()
  const saved = await db
    .update(moduleQuizAttempts)
    .set({ answers: clean, status: 'submitted', correctCount: result.correct, score, passed: result.passed, submittedAt: now })
    .where(and(eq(moduleQuizAttempts.id, a.id), eq(moduleQuizAttempts.status, 'in_progress')))
    .returning({ id: moduleQuizAttempts.id })
  if (!saved.length) return null
  // The progress row keeps the best score, and when the quiz was passed for the first time.
  const [p] = await db.select().from(moduleProgress).where(and(eq(moduleProgress.candidateId, candidateId), eq(moduleProgress.moduleId, a.moduleId)))
  const best = Math.max(score, p?.knowledgeCheckScore ?? 0)
  const passedAt = p?.knowledgeCheckAt ?? (result.passed ? now : null)
  await db
    .insert(moduleProgress)
    .values({ candidateId, moduleId: a.moduleId, knowledgeCheckScore: best, knowledgeCheckAt: passedAt, updatedAt: now })
    .onConflictDoUpdate({ target: [moduleProgress.candidateId, moduleProgress.moduleId], set: { knowledgeCheckScore: best, knowledgeCheckAt: passedAt, updatedAt: now } })
  return { moduleId: a.moduleId, result }
}

/** Why a module can't be completed yet, or null when everything in it is done. */
export function moduleBlocker(ms: ModuleState, threshold: number, opts: { ignoreQuiz?: boolean; ignorePractice?: boolean } = {}) {
  if (!ms.unlocked) return 'This module is locked.'
  if (ms.hasVideo && (ms.progress?.watchPercent ?? 0) < threshold) return `Watch at least ${threshold}% of the video first.`
  // The quiz comes before the practice task, so leaving out the quiz leaves out the task too.
  if (opts.ignoreQuiz) return null
  if (ms.quizRequired && !ms.progress?.knowledgeCheckAt) return 'Pass the module quiz first.'
  if (!opts.ignorePractice && ms.practiceTask && !ms.progress?.practicePassedAt) return 'Pass the practice task first.'
  return null
}

/** Marks a module complete and opens the next one. Finishing the last one opens the tests. */
export async function finishModule(c: { id: string; trainingCompletedAt: Date | null }, ms: ModuleState) {
  const db = await getDb()
  const now = new Date()
  await db
    .insert(moduleProgress)
    .values({ candidateId: c.id, moduleId: ms.module.id, completedAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: [moduleProgress.candidateId, moduleProgress.moduleId], set: { completedAt: ms.progress?.completedAt ?? now, updatedAt: now } })
  const after = await trainingState(c.id)
  if (after.allComplete && !c.trainingCompletedAt) {
    await db.update(candidates).set({ trainingCompletedAt: now, updatedAt: now }).where(eq(candidates.id, c.id))
    // If no assessments are set up, this moves the candidate on straight away.
    await checkTestsComplete(c.id)
  }
  const next = after.modules.find((m) => m.index === ms.index + 1)
  return { allComplete: after.allComplete, nextModuleId: next?.module.id ?? null }
}

/** Tries per candidate and module, for the admin's progress views. */
export async function triesByModule(candidateIds: string[]) {
  if (!candidateIds.length) return new Map<string, { tries: number; passed: boolean }>()
  const db = await getDb()
  const rows = await db
    .select({ c: moduleQuizAttempts.candidateId, m: moduleQuizAttempts.moduleId, passed: moduleQuizAttempts.passed })
    .from(moduleQuizAttempts)
    .where(and(inArray(moduleQuizAttempts.candidateId, candidateIds), eq(moduleQuizAttempts.status, 'submitted')))
  const map = new Map<string, { tries: number; passed: boolean }>()
  for (const r of rows) {
    const k = `${r.c}:${r.m}`
    const v = map.get(k) ?? { tries: 0, passed: false }
    map.set(k, { tries: v.tries + 1, passed: v.passed || !!r.passed })
  }
  return map
}
