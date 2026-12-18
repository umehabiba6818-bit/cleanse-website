import 'server-only'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { getDb } from '../db'
import { moduleProgress, practiceAttempts } from '../db/schema'
import type { PracticeTaskKey } from './tasks'
import { checkDraftBooking, DraftBookingState, type PracticeCheck } from './draft-booking'
import { checkScenario } from './scenarios'

export type { PracticeCheck }
export type PracticeAttempt = typeof practiceAttempts.$inferSelect

/** Today's date in Toronto, as YYYY-MM-DD. The practice page builds its made-up dates from it. */
export function torontoToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** The page's date may be a little old (a page left open overnight), never far off. */
export function anchorOk(anchor: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return false
  const diff = (Date.parse(torontoToday() + 'T00:00:00Z') - Date.parse(anchor + 'T00:00:00Z')) / 86400000
  return diff >= -1 && diff <= 3
}

/** Checks what the candidate entered. Returns null when the input isn't a valid form for the task. */
export function checkPractice(task: PracticeTaskKey, state: unknown, ctx: { me: string; anchor: string }): PracticeCheck[] | null {
  if (task === 'draft-booking') {
    const parsed = DraftBookingState.safeParse(state)
    return parsed.success ? checkDraftBooking(parsed.data, ctx) : null
  }
  return checkScenario(task, state)
}

/** Saves one go; the first pass is kept on the module's progress row. */
export async function recordPractice(candidateId: string, moduleId: string, task: PracticeTaskKey, answers: Record<string, unknown>, checks: PracticeCheck[]) {
  const db = await getDb()
  const wrong = checks.filter((c) => !c.ok)
  const passed = wrong.length === 0
  await db.insert(practiceAttempts).values({
    candidateId,
    moduleId,
    task,
    answers,
    wrong: wrong.map((c) => ({ id: c.id, title: c.title, why: c.why })),
    rightCount: checks.length - wrong.length,
    total: checks.length,
    passed,
  })
  if (!passed) return
  const now = new Date()
  const [p] = await db.select().from(moduleProgress).where(and(eq(moduleProgress.candidateId, candidateId), eq(moduleProgress.moduleId, moduleId)))
  if (p?.practicePassedAt) return
  await db
    .insert(moduleProgress)
    .values({ candidateId, moduleId, practicePassedAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: [moduleProgress.candidateId, moduleProgress.moduleId], set: { practicePassedAt: now, updatedAt: now } })
}

export async function practiceAttemptsFor(candidateId: string, moduleId?: string) {
  const db = await getDb()
  return db
    .select()
    .from(practiceAttempts)
    .where(and(eq(practiceAttempts.candidateId, candidateId), moduleId ? eq(practiceAttempts.moduleId, moduleId) : undefined))
    .orderBy(desc(practiceAttempts.createdAt))
}

/** Tries per candidate and module, for the admin's progress grid. */
export async function practiceTriesByModule(candidateIds: string[]) {
  const map = new Map<string, { tries: number; passed: boolean }>()
  if (!candidateIds.length) return map
  const db = await getDb()
  const rows = await db
    .select({ c: practiceAttempts.candidateId, m: practiceAttempts.moduleId, passed: practiceAttempts.passed })
    .from(practiceAttempts)
    .where(inArray(practiceAttempts.candidateId, candidateIds))
  for (const r of rows) {
    const k = `${r.c}:${r.m}`
    const v = map.get(k) ?? { tries: 0, passed: false }
    map.set(k, { tries: v.tries + 1, passed: v.passed || r.passed })
  }
  return map
}
