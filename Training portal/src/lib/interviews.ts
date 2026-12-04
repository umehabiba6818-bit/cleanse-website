import 'server-only'
import { and, asc, desc, eq, gt, inArray, isNull, or } from 'drizzle-orm'
import { getDb } from './db'
import { adminUsers, candidates, interviewSlots, interviews } from './db/schema'
import { getSettings, getSetting } from './settings'
import { buildIcs, createMeeting, deleteMeeting, providerStatus, updateMeetingTime, type MeetingProvider } from './calendar'
import { adminRecipients, queueEmail } from './email/send'
import { appUrl } from './env'
import { firstName, fmtDateTime } from './format'
import { notifyAdmins } from './audit'

export type InterviewRow = typeof interviews.$inferSelect
export type SlotRow = typeof interviewSlots.$inferSelect

export class BookingError extends Error {}

/** Open slots a candidate can pick: in the future (respecting minimum notice) and not booked. */
export async function openSlots() {
  const db = await getDb()
  const minNotice = Number(await getSetting('interview_min_notice_hours')) || 0
  const from = new Date(Date.now() + minNotice * 3600_000)
  const rows = await db
    .select({ slot: interviewSlots, bookedId: interviews.id })
    .from(interviewSlots)
    .leftJoin(interviews, and(eq(interviews.slotId, interviewSlots.id), eq(interviews.status, 'booked')))
    .where(gt(interviewSlots.startsAt, from))
    .orderBy(asc(interviewSlots.startsAt))
  return rows.filter((r) => !r.bookedId).map((r) => r.slot)
}

export async function activeInterview(candidateId: string) {
  const db = await getDb()
  const [row] = await db
    .select()
    .from(interviews)
    .where(and(eq(interviews.candidateId, candidateId), eq(interviews.status, 'booked')))
    .orderBy(desc(interviews.createdAt))
    .limit(1)
  return row ?? null
}

export async function latestInterview(candidateId: string) {
  const db = await getDb()
  const [row] = await db
    .select()
    .from(interviews)
    .where(and(eq(interviews.candidateId, candidateId), or(eq(interviews.status, 'booked'), eq(interviews.status, 'completed'))))
    .orderBy(desc(interviews.createdAt))
    .limit(1)
  return row ?? null
}

export async function rescheduleRules(iv: InterviewRow) {
  const s = await getSettings()
  const limit = Number(s.interview_reschedule_limit)
  const cutoffHours = Number(s.interview_reschedule_cutoff_hours)
  const deadline = new Date(iv.startsAt.getTime() - cutoffHours * 3600_000)
  const remaining = Math.max(0, limit - iv.rescheduleCount)
  return { limit, cutoffHours, deadline, remaining, allowed: remaining > 0 && Date.now() < deadline.getTime() }
}

function meetingLine(url: string | null | undefined) {
  return url ? `Join the video call: ${url}` : "We'll send you the video call link before your interview."
}

async function interviewIcs(iv: InterviewRow, c: { fullName: string; email: string }, method: 'REQUEST' | 'CANCEL', extraAttendees: { name: string; email: string }[] = []) {
  const jobTitle = await getSetting('job_title')
  return buildIcs({
    uid: `${iv.id}@cleanse-hiring-portal`,
    sequence: iv.icsSequence,
    method,
    start: iv.startsAt,
    durationMin: iv.durationMin,
    summary: `Cleanse Co interview: ${jobTitle} (${c.fullName})`,
    description: `Interview for the ${jobTitle} role at Cleanse Co.\n${iv.meetingUrl ? `Video call: ${iv.meetingUrl}\n` : ''}Details: ${appUrl()}/portal/interview`,
    meetingUrl: iv.meetingUrl,
    attendees: [{ name: c.fullName, email: c.email }, ...extraAttendees],
  })
}

async function hostFor(slot: SlotRow) {
  if (!slot.hostAdminId) return null
  const db = await getDb()
  const [h] = await db.select().from(adminUsers).where(eq(adminUsers.id, slot.hostAdminId))
  return h ?? null
}

/** Whether booking this slot creates or attaches a video link straight away. */
export async function linkIsAutomatic(slot: { meetingUrl: string | null }) {
  if (slot.meetingUrl) return true
  const s = await getSettings()
  const provider = s.interview_meeting_provider as MeetingProvider
  if (provider === 'static') return !!s.interview_static_meeting_url
  if (provider === 'zoom' || provider === 'google_meet') return providerStatus(provider).ok
  return false
}

async function provisionMeeting(iv: InterviewRow, c: { fullName: string; email: string }, slot: SlotRow) {
  const s = await getSettings()
  const provider = s.interview_meeting_provider as MeetingProvider
  // A link set on the slot always wins.
  if (slot.meetingUrl) return { meetingUrl: slot.meetingUrl, meetingProvider: 'manual' as const, externalEventId: null, meetingError: null }
  if (provider === 'static') {
    return {
      meetingUrl: s.interview_static_meeting_url || null,
      meetingProvider: 'static' as const,
      externalEventId: null,
      meetingError: s.interview_static_meeting_url ? null : 'No meeting link is set in Settings.',
    }
  }
  if (provider === 'zoom' || provider === 'google_meet') {
    const status = providerStatus(provider)
    if (!status.ok) return { meetingUrl: null, meetingProvider: provider, externalEventId: null, meetingError: status.reason! }
    try {
      const host = await hostFor(slot)
      const jobTitle = await getSetting('job_title')
      const created = await createMeeting(provider, {
        interviewId: iv.id,
        start: iv.startsAt,
        durationMin: iv.durationMin,
        title: `Cleanse Co interview: ${jobTitle} (${c.fullName})`,
        description: `Interview with ${c.fullName} for the ${jobTitle} role.`,
        attendees: [{ name: c.fullName, email: c.email }, ...(host ? [{ name: host.name, email: host.email }] : [])],
      })
      return { meetingUrl: created?.url ?? null, meetingProvider: provider, externalEventId: created?.externalId ?? null, meetingError: null }
    } catch (err) {
      return { meetingUrl: null, meetingProvider: provider, externalEventId: null, meetingError: err instanceof Error ? err.message : String(err) }
    }
  }
  return { meetingUrl: null, meetingProvider: 'none' as const, externalEventId: null, meetingError: null }
}

async function sendBookingEmails(iv: InterviewRow, c: typeof candidates.$inferSelect, kind: 'booked' | 'rescheduled', previous?: Date) {
  const base = appUrl()
  const rules = await rescheduleRules(iv)
  const googleSendsInvites = iv.meetingProvider === 'google_meet' && !!iv.externalEventId
  const admins = await adminRecipients()
  const icsCandidate = googleSendsInvites ? null : { content: await interviewIcs(iv, c, 'REQUEST'), method: 'REQUEST' as const }
  const vars = {
    first_name: firstName(c.fullName),
    full_name: c.fullName,
    interview_time: fmtDateTime(iv.startsAt),
    interview_duration: iv.durationMin,
    meeting_link_line: meetingLine(iv.meetingUrl),
    reschedule_line: rules.allowed
      ? `Need a different time? You can reschedule once in the portal, up to ${rules.cutoffHours} hours before your interview.`
      : '',
    portal_link: `${base}/portal/interview`,
    profile_link: `${base}/admin/candidates/${c.id}?tab=interview`,
    previous_time: previous ? fmtDateTime(previous) : '',
  }
  await queueEmail({
    templateKey: kind === 'booked' ? 'interview_booked' : 'interview_rescheduled',
    to: c.email,
    toName: c.fullName,
    candidateId: c.id,
    vars,
    ics: icsCandidate,
  })
  for (const a of admins) {
    await queueEmail({
      templateKey: kind === 'booked' ? 'interview_booked_admin' : 'interview_rescheduled_admin',
      to: a.email,
      toName: a.name,
      candidateId: c.id,
      vars,
      ics: googleSendsInvites ? null : { content: await interviewIcs(iv, c, 'REQUEST', [{ name: a.name, email: a.email }]), method: 'REQUEST' },
    })
  }
}

export async function bookInterview(candidateId: string, slotId: string) {
  const db = await getDb()
  const [c] = await db.select().from(candidates).where(eq(candidates.id, candidateId))
  if (!c || c.stage !== 'interview') throw new BookingError('Interview booking is not open for you right now.')
  if (await activeInterview(candidateId)) throw new BookingError('You already have an interview booked.')
  const minNotice = Number(await getSetting('interview_min_notice_hours')) || 0

  let iv: InterviewRow
  let slot: SlotRow
  try {
    ;({ iv, slot } = await db.transaction(async (tx) => {
      const [s] = await tx.select().from(interviewSlots).where(eq(interviewSlots.id, slotId)).for('update')
      if (!s) throw new BookingError('That time is no longer available.')
      if (s.startsAt.getTime() < Date.now() + minNotice * 3600_000) throw new BookingError('That time is too soon to book. Please pick another.')
      const [taken] = await tx.select({ id: interviews.id }).from(interviews).where(and(eq(interviews.slotId, slotId), eq(interviews.status, 'booked')))
      if (taken) throw new BookingError('Someone just booked that time. Please pick another.')
      const [row] = await tx
        .insert(interviews)
        .values({ candidateId, slotId, startsAt: s.startsAt, durationMin: s.durationMin, hostAdminId: s.hostAdminId, status: 'booked' })
        .returning()
      return { iv: row, slot: s }
    }))
  } catch (err) {
    if (err instanceof BookingError) throw err
    // Unique index violation: two people booked at the same moment.
    if (String((err as Error)?.message || '').includes('interviews_slot_booked_unique')) {
      throw new BookingError('Someone just booked that time. Please pick another.')
    }
    throw err
  }

  const meeting = await provisionMeeting(iv, c, slot)
  const [updated] = await db.update(interviews).set({ ...meeting, updatedAt: new Date() }).where(eq(interviews.id, iv.id)).returning()
  await sendBookingEmails(updated, c, 'booked')
  await notifyAdmins(
    `${c.fullName} booked an interview`,
    `${fmtDateTime(updated.startsAt)}${updated.meetingError ? ` · Meeting link problem: ${updated.meetingError}` : ''}`,
    `/admin/candidates/${c.id}?tab=interview`,
  )
  return updated
}

export async function rescheduleInterview(candidateId: string, newSlotId: string) {
  const db = await getDb()
  const [c] = await db.select().from(candidates).where(eq(candidates.id, candidateId))
  const current = await activeInterview(candidateId)
  if (!c || !current) throw new BookingError('No interview to reschedule.')
  const rules = await rescheduleRules(current)
  if (rules.remaining <= 0) throw new BookingError("You've already used your reschedule.")
  if (!rules.allowed) throw new BookingError(`Interviews can only be rescheduled up to ${rules.cutoffHours} hours before the start time.`)
  if (current.slotId === newSlotId) throw new BookingError('That is your current time.')
  const minNotice = Number(await getSetting('interview_min_notice_hours')) || 0
  const previous = current.startsAt

  let updated: InterviewRow
  let slot: SlotRow
  try {
    ;({ updated, slot } = await db.transaction(async (tx) => {
      const [s] = await tx.select().from(interviewSlots).where(eq(interviewSlots.id, newSlotId)).for('update')
      if (!s) throw new BookingError('That time is no longer available.')
      if (s.startsAt.getTime() < Date.now() + minNotice * 3600_000) throw new BookingError('That time is too soon to book. Please pick another.')
      const [taken] = await tx.select({ id: interviews.id }).from(interviews).where(and(eq(interviews.slotId, newSlotId), eq(interviews.status, 'booked')))
      if (taken) throw new BookingError('Someone just booked that time. Please pick another.')
      const [row] = await tx
        .update(interviews)
        .set({
          slotId: s.id,
          startsAt: s.startsAt,
          durationMin: s.durationMin,
          hostAdminId: s.hostAdminId,
          rescheduleCount: current.rescheduleCount + 1,
          icsSequence: current.icsSequence + 1,
          reminder24hSentAt: null,
          reminder1hSentAt: null,
          updatedAt: new Date(),
        })
        .where(eq(interviews.id, current.id))
        .returning()
      return { updated: row, slot: s }
    }))
  } catch (err) {
    if (err instanceof BookingError) throw err
    if (String((err as Error)?.message || '').includes('interviews_slot_booked_unique')) {
      throw new BookingError('Someone just booked that time. Please pick another.')
    }
    throw err
  }

  // Move the meeting with it.
  let final = updated
  if (slot.meetingUrl) {
    ;[final] = await db.update(interviews).set({ meetingUrl: slot.meetingUrl, meetingProvider: 'manual' }).where(eq(interviews.id, updated.id)).returning()
  } else if ((updated.meetingProvider === 'zoom' || updated.meetingProvider === 'google_meet') && updated.externalEventId) {
    try {
      await updateMeetingTime(updated.meetingProvider, updated.externalEventId, updated.startsAt, updated.durationMin)
    } catch (err) {
      ;[final] = await db
        .update(interviews)
        .set({ meetingError: err instanceof Error ? err.message : String(err) })
        .where(eq(interviews.id, updated.id))
        .returning()
    }
  } else if (!updated.meetingUrl) {
    const meeting = await provisionMeeting(updated, c, slot)
    ;[final] = await db.update(interviews).set(meeting).where(eq(interviews.id, updated.id)).returning()
  }

  await sendBookingEmails(final, c, 'rescheduled', previous)
  await notifyAdmins(`${c.fullName} rescheduled their interview`, `Now ${fmtDateTime(final.startsAt)} (was ${fmtDateTime(previous)})`, `/admin/candidates/${c.id}?tab=interview`)
  return final
}

/** Cancels a booking and frees the slot. Used by admins and when a candidate is rejected. */
export async function cancelInterviewBooking(interviewId: string, opts: { notifyCandidate: boolean }) {
  const db = await getDb()
  const [iv] = await db.select().from(interviews).where(eq(interviews.id, interviewId))
  if (!iv || iv.status !== 'booked') return
  const [c] = await db.select().from(candidates).where(eq(candidates.id, iv.candidateId))
  const [cancelled] = await db
    .update(interviews)
    .set({ status: 'cancelled', icsSequence: iv.icsSequence + 1, updatedAt: new Date() })
    .where(eq(interviews.id, iv.id))
    .returning()
  if ((iv.meetingProvider === 'zoom' || iv.meetingProvider === 'google_meet') && iv.externalEventId) {
    await deleteMeeting(iv.meetingProvider, iv.externalEventId).catch((e) => console.error('[interviews] meeting delete failed', e))
  }
  if (opts.notifyCandidate && c) {
    await queueEmail({
      templateKey: 'interview_cancelled',
      to: c.email,
      toName: c.fullName,
      candidateId: c.id,
      vars: { first_name: firstName(c.fullName), previous_time: fmtDateTime(iv.startsAt), booking_link: `${appUrl()}/portal/interview` },
      ics: { content: await interviewIcs(cancelled, c, 'CANCEL'), method: 'CANCEL' },
    })
  }
}

/** Interview reminders 24 hours and 1 hour before. Called by the background ticker. */
export async function sendInterviewReminders() {
  const db = await getDb()
  const now = Date.now()
  const upcoming = await db
    .select({ iv: interviews, c: candidates })
    .from(interviews)
    .innerJoin(candidates, eq(candidates.id, interviews.candidateId))
    .where(and(eq(interviews.status, 'booked'), gt(interviews.startsAt, new Date(now)), or(isNull(interviews.reminder24hSentAt), isNull(interviews.reminder1hSentAt))))
  for (const { iv, c } of upcoming) {
    const msUntil = iv.startsAt.getTime() - now
    const vars = {
      first_name: firstName(c.fullName),
      interview_time: fmtDateTime(iv.startsAt),
      meeting_link_line: meetingLine(iv.meetingUrl),
      portal_link: `${appUrl()}/portal/interview`,
    }
    // Booked less than 24h ahead: skip the 24h reminder (the booking email just went out).
    const bookedRecently = iv.updatedAt.getTime() > iv.startsAt.getTime() - 24 * 3600_000
    if (!iv.reminder24hSentAt && msUntil <= 24 * 3600_000 && msUntil > 60 * 60_000) {
      if (!bookedRecently) await queueEmail({ templateKey: 'interview_reminder_24h', to: c.email, toName: c.fullName, candidateId: c.id, vars })
      await db.update(interviews).set({ reminder24hSentAt: new Date() }).where(eq(interviews.id, iv.id))
    }
    if (!iv.reminder1hSentAt && msUntil <= 60 * 60_000) {
      await queueEmail({ templateKey: 'interview_reminder_1h', to: c.email, toName: c.fullName, candidateId: c.id, vars })
      await db.update(interviews).set({ reminder1hSentAt: new Date(), reminder24hSentAt: iv.reminder24hSentAt ?? new Date() }).where(eq(interviews.id, iv.id))
    }
  }
}

export async function slotsWithBookings(fromDate: Date) {
  const db = await getDb()
  const rows = await db
    .select({ slot: interviewSlots, iv: interviews, candidateName: candidates.fullName, candidateId: candidates.id })
    .from(interviewSlots)
    .leftJoin(interviews, and(eq(interviews.slotId, interviewSlots.id), inArray(interviews.status, ['booked', 'completed'])))
    .leftJoin(candidates, eq(candidates.id, interviews.candidateId))
    .where(gt(interviewSlots.startsAt, fromDate))
    .orderBy(asc(interviewSlots.startsAt))
  return rows
}

/** Admin sets or changes the meeting link on a booked interview; the candidate gets an updated invite. */
export async function setInterviewMeetingLink(interviewId: string, url: string | null) {
  const db = await getDb()
  const [iv] = await db.select().from(interviews).where(eq(interviews.id, interviewId))
  if (!iv || iv.status !== 'booked') throw new BookingError('This interview is not active.')
  const [c] = await db.select().from(candidates).where(eq(candidates.id, iv.candidateId))
  if (!c) throw new BookingError('Candidate not found.')
  const [updated] = await db
    .update(interviews)
    .set({ meetingUrl: url, meetingProvider: url ? 'manual' : 'none', meetingError: null, icsSequence: iv.icsSequence + 1, updatedAt: new Date() })
    .where(eq(interviews.id, iv.id))
    .returning()
  await queueEmail({
    templateKey: 'interview_updated',
    to: c.email,
    toName: c.fullName,
    candidateId: c.id,
    vars: {
      first_name: firstName(c.fullName),
      interview_time: fmtDateTime(updated.startsAt),
      interview_duration: updated.durationMin,
      meeting_link_line: meetingLine(updated.meetingUrl),
      portal_link: `${appUrl()}/portal/interview`,
    },
    ics: { content: await interviewIcs(updated, c, 'REQUEST'), method: 'REQUEST' },
  })
  return updated
}
