import 'server-only'
import { and, asc, eq } from 'drizzle-orm'
import { getDb } from './db'
import { moduleProgress, modules, questions } from './db/schema'
import { isPracticeTask, type PracticeTaskKey } from './practice/tasks'

export type ModuleRow = typeof modules.$inferSelect
export type ProgressRow = typeof moduleProgress.$inferSelect

export type ModuleState = {
  module: ModuleRow
  progress: ProgressRow | null
  unlocked: boolean
  completed: boolean
  index: number
  hasVideo: boolean
  /** Questions in the module's own quiz bank. */
  knowledgeCheckCount: number
  /** The candidate must pass the module quiz before the next module opens. */
  quizRequired: boolean
  /** A practice task to pass after the quiz, before the next module opens. */
  practiceTask: PracticeTaskKey | null
}

export async function activeModules() {
  const db = await getDb()
  return db.select().from(modules).where(eq(modules.isActive, true)).orderBy(asc(modules.position), asc(modules.createdAt))
}

export function moduleHasVideo(m: ModuleRow) {
  return (m.videoSource === 'upload' && !!m.videoMediaId) || ((m.videoSource === 'youtube' || m.videoSource === 'vimeo') && !!m.videoUrl)
}

/** Training state for one candidate: modules unlock in order; finishing module N (its video, its quiz and its practice task when it has them) unlocks N+1. */
export async function trainingState(candidateId: string) {
  const db = await getDb()
  const mods = await activeModules()
  const prog = await db.select().from(moduleProgress).where(eq(moduleProgress.candidateId, candidateId))
  const checks = await db
    .select({ moduleId: questions.moduleId })
    .from(questions)
    .where(and(eq(questions.useInKnowledgeCheck, true), eq(questions.isActive, true)))
  const checkCounts = new Map<string, number>()
  for (const q of checks) if (q.moduleId) checkCounts.set(q.moduleId, (checkCounts.get(q.moduleId) || 0) + 1)

  const byModule = new Map(prog.map((p) => [p.moduleId, p]))
  let previousDone = true
  const states: ModuleState[] = mods.map((m, i) => {
    const p = byModule.get(m.id) ?? null
    const completed = !!p?.completedAt
    const unlocked = previousDone
    previousDone = previousDone && completed
    return {
      module: m,
      progress: p,
      unlocked,
      completed,
      index: i,
      hasVideo: moduleHasVideo(m),
      knowledgeCheckCount: checkCounts.get(m.id) || 0,
      quizRequired: m.requireKnowledgeCheck && !!checkCounts.get(m.id),
      practiceTask: isPracticeTask(m.practiceTask) ? m.practiceTask : null,
    }
  })
  const completedCount = states.filter((s) => s.completed).length
  return {
    modules: states,
    completedCount,
    total: states.length,
    allComplete: states.length > 0 && completedCount === states.length,
  }
}

/** Merges watched time ranges [start, end] (seconds) and returns total covered seconds. */
export function mergeRanges(ranges: [number, number][]): [number, number][] {
  const sorted = ranges
    .filter((r) => Array.isArray(r) && r.length === 2 && Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[1] > r[0])
    .map((r) => [Math.max(0, r[0]), r[1]] as [number, number])
    .sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  for (const r of sorted) {
    const last = out[out.length - 1]
    if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1])
    else out.push([r[0], r[1]])
  }
  return out
}

export function coveredSeconds(ranges: [number, number][], duration: number) {
  return ranges.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, duration) - Math.min(a, duration)), 0)
}
