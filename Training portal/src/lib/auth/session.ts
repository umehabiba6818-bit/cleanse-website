import 'server-only'
import { cookies, headers } from 'next/headers'
import { and, eq, gt, lt } from 'drizzle-orm'
import { getDb } from '../db'
import { adminUsers, candidates, sessions } from '../db/schema'
import { isHttps } from '../env'
import { randomToken, sha256 } from '../security'

export type SubjectType = 'candidate' | 'admin'

const COOKIE: Record<SubjectType, string> = {
  candidate: 'cc_candidate',
  admin: 'cc_admin',
}
const TTL_DAYS: Record<SubjectType, number> = { candidate: 30, admin: 7 }

export async function clientIp(): Promise<string> {
  const h = await headers()
  return (h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || 'local').trim()
}

export async function createSession(subjectType: SubjectType, subjectId: string) {
  const db = await getDb()
  const token = randomToken(32)
  const h = await headers()
  const expiresAt = new Date(Date.now() + TTL_DAYS[subjectType] * 86400_000)
  await db.insert(sessions).values({
    id: sha256(token),
    subjectType,
    subjectId,
    expiresAt,
    ip: await clientIp(),
    userAgent: (h.get('user-agent') || '').slice(0, 300),
  })
  const jar = await cookies()
  jar.set(COOKIE[subjectType], token, {
    httpOnly: true,
    secure: isHttps(),
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  })
  // Housekeeping: drop expired sessions.
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()))
}

export async function destroySession(subjectType: SubjectType) {
  const jar = await cookies()
  const token = jar.get(COOKIE[subjectType])?.value
  if (token) {
    const db = await getDb()
    await db.delete(sessions).where(eq(sessions.id, sha256(token)))
  }
  jar.delete(COOKIE[subjectType])
}

export async function destroyAllSessionsFor(subjectType: SubjectType, subjectId: string) {
  const db = await getDb()
  await db.delete(sessions).where(and(eq(sessions.subjectType, subjectType), eq(sessions.subjectId, subjectId)))
}

async function sessionSubject(subjectType: SubjectType): Promise<string | null> {
  const jar = await cookies()
  const token = jar.get(COOKIE[subjectType])?.value
  if (!token) return null
  const db = await getDb()
  const [row] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.id, sha256(token)), eq(sessions.subjectType, subjectType), gt(sessions.expiresAt, new Date())))
  return row?.subjectId ?? null
}

export async function currentCandidate() {
  const id = await sessionSubject('candidate')
  if (!id) return null
  const db = await getDb()
  const [c] = await db.select().from(candidates).where(eq(candidates.id, id))
  return c ?? null
}

export async function currentAdmin() {
  const id = await sessionSubject('admin')
  if (!id) return null
  const db = await getDb()
  const [a] = await db.select().from(adminUsers).where(eq(adminUsers.id, id))
  if (!a || !a.isActive) return null
  return a
}

export type Candidate = typeof candidates.$inferSelect
export type AdminUser = typeof adminUsers.$inferSelect
