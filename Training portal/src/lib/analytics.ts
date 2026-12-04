import 'server-only'
import { and, asc, eq, gte, inArray } from 'drizzle-orm'
import { getDb } from './db'
import { candidates, quizAttempts, roleplayResponses, roleplayScores, stageChanges } from './db/schema'
import { addDaysToKey, dayKey, weekdayOf } from './format'
import type { Stage } from './constants'

export const RANGES = [
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '90d', label: 'Last 90 days', days: 90 },
  { id: '12m', label: 'Last 12 months', days: 365 },
  { id: 'all', label: 'All time', days: null },
] as const
export type RangeId = (typeof RANGES)[number]['id']

function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const DAY = 86400_000

/** Hiring metrics for candidates who applied within the range. */
export async function hiringAnalytics(rangeId: RangeId) {
  const range = RANGES.find((r) => r.id === rangeId) ?? RANGES[1]
  const from = range.days ? new Date(Date.now() - range.days * DAY) : null
  const db = await getDb()
  const cands = await db
    .select({
      id: candidates.id,
      createdAt: candidates.createdAt,
      stage: candidates.stage,
      source: candidates.source,
      trainingStartedAt: candidates.trainingStartedAt,
      trainingCompletedAt: candidates.trainingCompletedAt,
      testsSubmittedAt: candidates.testsSubmittedAt,
    })
    .from(candidates)
    .where(from ? gte(candidates.createdAt, from) : undefined)
    .orderBy(asc(candidates.createdAt))
  const ids = cands.map((c) => c.id)
  const changes = ids.length
    ? await db.select({ candidateId: stageChanges.candidateId, toStage: stageChanges.toStage, at: stageChanges.createdAt }).from(stageChanges).where(inArray(stageChanges.candidateId, ids)).orderBy(asc(stageChanges.createdAt))
    : []
  const attempts = ids.length
    ? await db
        .select({ candidateId: quizAttempts.candidateId, score: quizAttempts.score, passed: quizAttempts.passed, submittedAt: quizAttempts.submittedAt })
        .from(quizAttempts)
        .where(and(inArray(quizAttempts.candidateId, ids), eq(quizAttempts.status, 'submitted')))
        .orderBy(asc(quizAttempts.submittedAt))
    : []
  const scores = ids.length
    ? await db
        .select({ tone: roleplayScores.tone, accuracy: roleplayScores.accuracy, ps: roleplayScores.problemSolving })
        .from(roleplayScores)
        .innerJoin(roleplayResponses, eq(roleplayResponses.id, roleplayScores.responseId))
        .where(inArray(roleplayResponses.candidateId, ids))
    : []

  // Funnel: how many ever reached each stage.
  const reached = new Map<Stage, Set<string>>()
  for (const ch of changes) {
    if (!reached.has(ch.toStage)) reached.set(ch.toStage, new Set())
    reached.get(ch.toStage)!.add(ch.candidateId)
  }
  const count = (s: Stage) => reached.get(s)?.size ?? 0
  const funnel = [
    { stage: 'applied', label: 'Applied', n: cands.length },
    { stage: 'training', label: 'Started training', n: count('training') },
    { stage: 'tests_submitted', label: 'Submitted tests', n: count('tests_submitted') },
    { stage: 'interview', label: 'Invited to interview', n: count('interview') },
    { stage: 'hired', label: 'Hired', n: count('hired') },
  ]

  // Applicants per week (weeks start Monday, business time zone).
  const weekStart = (d: Date) => {
    const k = dayKey(d)
    const wd = weekdayOf(k)
    return addDaysToKey(k, -((wd + 6) % 7))
  }
  const weeksBack = range.days ? Math.min(52, Math.ceil(range.days / 7)) : Math.max(4, Math.min(52, cands.length ? Math.ceil((Date.now() - cands[0].createdAt.getTime()) / (7 * DAY)) + 1 : 4))
  const thisWeek = weekStart(new Date())
  const weeks: { key: string; n: number }[] = []
  for (let i = weeksBack - 1; i >= 0; i--) weeks.push({ key: addDaysToKey(thisWeek, -7 * i), n: 0 })
  const wIndex = new Map(weeks.map((w, i) => [w.key, i]))
  for (const c of cands) {
    const i = wIndex.get(weekStart(c.createdAt))
    if (i !== undefined) weeks[i].n++
  }

  // Sources.
  const srcMap = new Map<string, number>()
  for (const c of cands) srcMap.set(c.source || 'Not given', (srcMap.get(c.source || 'Not given') ?? 0) + 1)
  const sources = [...srcMap.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n)

  // Quiz: per candidate, first attempt and whether they passed in the end.
  const byCand = new Map<string, { first: number | null; passed: boolean; tries: number }>()
  for (const a of attempts) {
    const cur = byCand.get(a.candidateId) ?? { first: null, passed: false, tries: 0 }
    if (cur.tries === 0) cur.first = a.score
    cur.tries++
    cur.passed = cur.passed || !!a.passed
    byCand.set(a.candidateId, cur)
  }
  const quizTakers = [...byCand.values()]
  const quiz = {
    takers: quizTakers.length,
    passRate: quizTakers.length ? quizTakers.filter((q) => q.passed).length / quizTakers.length : null,
    firstTryAvg: quizTakers.length ? quizTakers.reduce((s, q) => s + (q.first ?? 0), 0) / quizTakers.length : null,
    retried: quizTakers.filter((q) => q.tries > 1).length,
  }

  // Roleplay averages.
  const avg = (k: 'tone' | 'accuracy' | 'ps') => (scores.length ? scores.reduce((s, x) => s + x[k], 0) / scores.length : null)
  const roleplay = { n: scores.length, tone: avg('tone'), accuracy: avg('accuracy'), problemSolving: avg('ps') }

  // Timings (days).
  const firstAt = (id: string, s: Stage) => changes.find((c) => c.candidateId === id && c.toStage === s)?.at ?? null
  const lastAt = (id: string, s: Stage) => [...changes].reverse().find((c) => c.candidateId === id && c.toStage === s)?.at ?? null
  const days = (a: Date | null, b: Date | null) => (a && b && b >= a ? (b.getTime() - a.getTime()) / DAY : null)
  const collect = (f: (c: (typeof cands)[number]) => number | null) => cands.map(f).filter((x): x is number => x !== null)
  const timing = {
    toTraining: median(collect((c) => days(c.createdAt, firstAt(c.id, 'training')))),
    training: median(collect((c) => days(c.trainingStartedAt, c.trainingCompletedAt))),
    testsToInterview: median(collect((c) => days(c.testsSubmittedAt, firstAt(c.id, 'interview')))),
    timeToHire: median(collect((c) => days(c.createdAt, lastAt(c.id, 'hired')))),
  }
  const trainingStarted = cands.filter((c) => c.trainingStartedAt).length
  const trainingDone = cands.filter((c) => c.trainingCompletedAt).length

  return {
    range,
    total: cands.length,
    hired: count('hired'),
    weeks,
    funnel,
    sources,
    quiz,
    roleplay,
    timing,
    training: { started: trainingStarted, completed: trainingDone, rate: trainingStarted ? trainingDone / trainingStarted : null },
  }
}
