import 'server-only'
import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, lte, max, or, sql } from 'drizzle-orm'
import { getDb } from './db'
import { candidates, emailTemplates, interviews, moduleProgress, quizAttempts, roleplayResponses, roleplayScores, stageRatings } from './db/schema'
import { TEMPLATE_DEFS } from './email/templates'
import { zonedToUtc } from './format'
import type { Stage } from './constants'

export type CandidateFilters = {
  q?: string
  stage?: string
  availability?: string
  from?: string
  to?: string
}

export type CandidateCard = {
  id: string
  fullName: string
  email: string
  phone: string
  availability: string[]
  experience: string
  stage: Stage
  createdAt: Date
  stageChangedAt: Date
  source: string | null
  quizBest: number | null
  quizPassed: boolean
  modulesDone: number
  ungraded: number
  responses: number
  interviewAt: Date | null
  rating: number | null
}

export async function listCandidates(f: CandidateFilters = {}): Promise<CandidateCard[]> {
  const db = await getDb()
  const where = []
  if (f.q) {
    const like = `%${f.q.replace(/[%_]/g, '')}%`
    where.push(or(ilike(candidates.fullName, like), ilike(candidates.email, like), ilike(candidates.phone, like)))
  }
  if (f.stage) where.push(eq(candidates.stage, f.stage as Stage))
  if (f.availability) where.push(sql`${candidates.availability} @> ${JSON.stringify([f.availability])}::jsonb`)
  if (f.from) where.push(gte(candidates.createdAt, zonedToUtc(f.from, '00:00')))
  if (f.to) where.push(lte(candidates.createdAt, new Date(zonedToUtc(f.to, '23:59').getTime() + 59_999)))
  const rows = await db
    .select()
    .from(candidates)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(candidates.createdAt))
    .limit(2000)
  if (!rows.length) return []
  const ids = rows.map((r) => r.id)

  const quiz = await db
    .select({ id: quizAttempts.candidateId, best: max(quizAttempts.score), passed: sql<boolean>`bool_or(${quizAttempts.passed})` })
    .from(quizAttempts)
    .where(and(inArray(quizAttempts.candidateId, ids), eq(quizAttempts.status, 'submitted')))
    .groupBy(quizAttempts.candidateId)
  const mods = await db
    .select({ id: moduleProgress.candidateId, n: count() })
    .from(moduleProgress)
    .where(and(inArray(moduleProgress.candidateId, ids), isNotNull(moduleProgress.completedAt)))
    .groupBy(moduleProgress.candidateId)
  const resp = await db
    .select({ id: roleplayResponses.candidateId, total: count(), graded: sql<number>`count(distinct ${roleplayScores.responseId})` })
    .from(roleplayResponses)
    .leftJoin(roleplayScores, eq(roleplayScores.responseId, roleplayResponses.id))
    .where(inArray(roleplayResponses.candidateId, ids))
    .groupBy(roleplayResponses.candidateId)
  const respCounts = await db
    .select({ id: roleplayResponses.candidateId, n: count() })
    .from(roleplayResponses)
    .where(inArray(roleplayResponses.candidateId, ids))
    .groupBy(roleplayResponses.candidateId)
  const ivs = await db
    .select({ id: interviews.candidateId, at: interviews.startsAt })
    .from(interviews)
    .where(and(inArray(interviews.candidateId, ids), eq(interviews.status, 'booked')))
  const ratings = await db
    .select({ id: stageRatings.candidateId, avg: sql<number>`avg(${stageRatings.rating})` })
    .from(stageRatings)
    .where(inArray(stageRatings.candidateId, ids))
    .groupBy(stageRatings.candidateId)

  const qm = new Map(quiz.map((q) => [q.id, q]))
  const mm = new Map(mods.map((m) => [m.id, Number(m.n)]))
  const rm = new Map(resp.map((r) => [r.id, Number(r.graded)]))
  const rc = new Map(respCounts.map((r) => [r.id, Number(r.n)]))
  const im = new Map(ivs.map((i) => [i.id, i.at]))
  const ra = new Map(ratings.map((r) => [r.id, Number(r.avg)]))

  return rows.map((r) => {
    const total = rc.get(r.id) ?? 0
    return {
      id: r.id,
      fullName: r.fullName,
      email: r.email,
      phone: r.phone,
      availability: r.availability,
      experience: r.experience,
      stage: r.stage,
      createdAt: r.createdAt,
      stageChangedAt: r.stageChangedAt,
      source: r.source,
      quizBest: qm.get(r.id)?.best ?? null,
      quizPassed: !!qm.get(r.id)?.passed,
      modulesDone: mm.get(r.id) ?? 0,
      responses: total,
      ungraded: Math.max(0, total - (rm.get(r.id) ?? 0)),
      interviewAt: im.get(r.id) ?? null,
      rating: ra.get(r.id) ? Math.round(ra.get(r.id)! * 10) / 10 : null,
    }
  })
}

/** Whether each email template is switched on (for "this move sends an email" hints). */
export async function templateEnabledMap(): Promise<Record<string, boolean>> {
  const db = await getDb()
  const rows = await db.select({ key: emailTemplates.key, enabled: emailTemplates.enabled }).from(emailTemplates)
  const map: Record<string, boolean> = {}
  for (const d of TEMPLATE_DEFS) map[d.key] = d.enabledByDefault ?? true
  for (const r of rows) map[r.key] = r.enabled
  return map
}

export function parseFilters(sp: Record<string, string | string[] | undefined>): CandidateFilters {
  const one = (k: string) => {
    const v = sp[k]
    return (Array.isArray(v) ? v[0] : v)?.slice(0, 200) || undefined
  }
  const date = (k: string) => {
    const v = one(k)
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined
  }
  return { q: one('q'), stage: one('stage'), availability: one('availability'), from: date('from'), to: date('to') }
}
