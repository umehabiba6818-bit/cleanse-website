import { eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { candidates, interviews } from '@/lib/db/schema'
import { currentAdmin, currentCandidate } from '@/lib/auth/session'
import { buildIcs } from '@/lib/calendar'
import { getSetting } from '@/lib/settings'
import { appUrl } from '@/lib/env'

/** "Add to calendar" download for the candidate (or any admin). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const db = await getDb()
  const [iv] = await db.select().from(interviews).where(eq(interviews.id, id))
  if (!iv) return new Response('Not found', { status: 404 })
  const admin = await currentAdmin()
  const cand = admin ? null : await currentCandidate()
  if (!admin && (!cand || cand.id !== iv.candidateId)) return new Response('Not allowed', { status: 403 })
  const [c] = await db.select().from(candidates).where(eq(candidates.id, iv.candidateId))
  const jobTitle = await getSetting('job_title')
  const ics = buildIcs({
    uid: `${iv.id}@cleanse-hiring-portal`,
    sequence: iv.icsSequence,
    method: iv.status === 'cancelled' ? 'CANCEL' : 'REQUEST',
    start: iv.startsAt,
    durationMin: iv.durationMin,
    summary: `Cleanse Co interview: ${jobTitle}`,
    description: `Interview for the ${jobTitle} role at Cleanse Co.\n${iv.meetingUrl ? `Video call: ${iv.meetingUrl}\n` : ''}Details: ${appUrl()}/portal/interview`,
    meetingUrl: iv.meetingUrl,
    attendees: c ? [{ name: c.fullName, email: c.email }] : [],
  })
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="cleanse-interview.ics"',
      'Cache-Control': 'private, no-store',
    },
  })
}
