'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, inArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { adminUsers, interviewSlots, interviews } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth/guards'
import { run, str, UserError } from '@/lib/action'
import { audit } from '@/lib/audit'
import { addDaysToKey, zonedToUtc } from '@/lib/format'
import { cancelInterviewBooking, setInterviewMeetingLink } from '@/lib/interviews'
import { moveCandidate } from '@/lib/pipeline'

function refresh(candidateId?: string) {
  revalidatePath('/admin', 'layout')
  if (candidateId) revalidatePath(`/admin/candidates/${candidateId}`)
}

function cleanUrl(v: unknown): string | null {
  const s = str(v, 1000)
  if (!s) return null
  try {
    const u = new URL(s)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error()
    return u.toString()
  } catch {
    throw new UserError('Enter a full meeting link starting with https://')
  }
}

export type SlotInput = {
  date: string // YYYY-MM-DD, business timezone
  times: string[] // HH:MM
  durationMin: number
  repeatWeeks: number // 0 = just this date
  hostAdminId?: string | null
  meetingUrl?: string | null
}

export async function createSlots(input: SlotInput) {
  return run(async () => {
    const a = await requireAdmin('availability.manage')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new UserError('Pick a date.')
    const times = [...new Set(input.times.filter((t) => /^\d{2}:\d{2}$/.test(t)))].sort()
    if (!times.length) throw new UserError('Add at least one start time.')
    const duration = Math.round(Number(input.durationMin))
    if (!(duration >= 10 && duration <= 240)) throw new UserError('Length must be between 10 and 240 minutes.')
    const weeks = Math.max(0, Math.min(12, Math.round(Number(input.repeatWeeks) || 0)))
    const meetingUrl = cleanUrl(input.meetingUrl)
    const db = await getDb()
    let hostAdminId: string | null = null
    if (input.hostAdminId) {
      const [h] = await db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.id, input.hostAdminId))
      hostAdminId = h?.id ?? null
    }
    const now = Date.now()
    const rows: (typeof interviewSlots.$inferInsert)[] = []
    for (let w = 0; w <= weeks; w++) {
      const day = addDaysToKey(input.date, w * 7)
      for (const t of times) {
        const startsAt = zonedToUtc(day, t)
        if (startsAt.getTime() <= now) continue
        rows.push({ startsAt, durationMin: duration, hostAdminId, meetingUrl, createdByAdminId: a.id })
      }
    }
    if (!rows.length) throw new UserError('All of those times are in the past.')
    // Skip exact duplicates of existing slots.
    const existing = await db
      .select({ startsAt: interviewSlots.startsAt })
      .from(interviewSlots)
      .where(inArray(interviewSlots.startsAt, rows.map((r) => r.startsAt)))
    const taken = new Set(existing.map((e) => e.startsAt.getTime()))
    const fresh = rows.filter((r) => !taken.has(r.startsAt.getTime()))
    if (fresh.length) await db.insert(interviewSlots).values(fresh)
    await audit({ id: a.id, name: a.name }, 'slots.created', 'interview_slot', undefined, { count: fresh.length })
    refresh()
    return { created: fresh.length, skipped: rows.length - fresh.length }
  })
}

export async function deleteSlots(ids: string[]) {
  return run(async () => {
    const a = await requireAdmin('availability.manage')
    if (!ids.length) return { deleted: 0 }
    const db = await getDb()
    const booked = await db
      .select({ slotId: interviews.slotId })
      .from(interviews)
      .where(and(inArray(interviews.slotId, ids), eq(interviews.status, 'booked')))
    if (booked.length) throw new UserError('A booked time can’t be removed. Cancel the booking first.')
    const res = await db.delete(interviewSlots).where(inArray(interviewSlots.id, ids)).returning({ id: interviewSlots.id })
    await audit({ id: a.id, name: a.name }, 'slots.deleted', 'interview_slot', undefined, { count: res.length })
    refresh()
    return { deleted: res.length }
  })
}

export async function cancelBooking(interviewId: string, notifyCandidate: boolean) {
  return run(async () => {
    const a = await requireAdmin('interviews.manage')
    const db = await getDb()
    const [iv] = await db.select().from(interviews).where(eq(interviews.id, interviewId))
    if (!iv || iv.status !== 'booked') throw new UserError('This interview is not active.')
    await cancelInterviewBooking(interviewId, { notifyCandidate })
    await audit({ id: a.id, name: a.name }, 'interview.cancelled', 'interview', interviewId, { notifyCandidate })
    refresh(iv.candidateId)
    return null
  }, 'Booking cancelled. The candidate can pick a new time.')
}

export async function updateMeetingLink(interviewId: string, url: string) {
  return run(async () => {
    const a = await requireAdmin('interviews.manage')
    const iv = await setInterviewMeetingLink(interviewId, cleanUrl(url))
    await audit({ id: a.id, name: a.name }, 'interview.link_updated', 'interview', interviewId)
    refresh(iv.candidateId)
    return null
  }, 'Meeting link saved and the candidate was sent an updated invite')
}

export async function saveInterviewNotes(interviewId: string, notes: string) {
  return run(async () => {
    await requireAdmin('interviews.notes')
    const db = await getDb()
    const [iv] = await db
      .update(interviews)
      .set({ notes: str(notes, 20000) || null, updatedAt: new Date() })
      .where(eq(interviews.id, interviewId))
      .returning({ candidateId: interviews.candidateId })
    if (!iv) throw new UserError('Interview not found.')
    refresh(iv.candidateId)
    return null
  }, 'Interview notes saved')
}

export async function decideInterview(interviewId: string, decision: string, sendEmail: boolean) {
  return run(async () => {
    const a = await requireAdmin('candidates.move')
    if (decision !== 'hired' && decision !== 'rejected' && decision !== 'on_hold') throw new UserError('Pick Hired, Rejected or On hold.')
    const db = await getDb()
    const [iv] = await db.select().from(interviews).where(eq(interviews.id, interviewId))
    if (!iv) throw new UserError('Interview not found.')
    if (iv.status === 'cancelled') throw new UserError('This interview was cancelled.')
    await db
      .update(interviews)
      .set({ status: 'completed', decision, decidedByAdminId: a.id, decidedAt: new Date(), updatedAt: new Date() })
      .where(eq(interviews.id, interviewId))
    await moveCandidate(iv.candidateId, decision, { id: a.id, name: a.name }, { sendEmail, note: 'Interview decision' })
    refresh(iv.candidateId)
    return null
  }, 'Decision saved')
}
