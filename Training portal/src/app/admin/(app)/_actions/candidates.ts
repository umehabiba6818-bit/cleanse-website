'use server'

import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { candidateNotes, candidates, roleplayResponses, roleplayScores, stageRatings } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth/guards'
import { moveCandidate } from '@/lib/pipeline'
import { STAGES, STAGE_LABELS, type Stage } from '@/lib/constants'
import { run, str, UserError } from '@/lib/action'
import { audit } from '@/lib/audit'
import { deleteCandidateData } from '@/lib/jobs'
import { createAuthToken } from '@/lib/auth/tokens'
import { queueEmail } from '@/lib/email/send'
import { appUrl, emailConfigured } from '@/lib/env'
import { firstName, zonedToUtc } from '@/lib/format'

function refresh(candidateId?: string) {
  revalidatePath('/admin', 'layout')
  if (candidateId) revalidatePath(`/admin/candidates/${candidateId}`)
}

function isStage(v: unknown): v is Stage {
  return typeof v === 'string' && (STAGES as string[]).includes(v)
}

export async function moveStage(candidateId: string, toStage: string, opts: { note?: string; sendEmail?: boolean } = {}) {
  return run(async () => {
    const a = await requireAdmin('candidates.move')
    if (!isStage(toStage)) throw new UserError('Unknown stage.')
    const res = await moveCandidate(candidateId, toStage, { id: a.id, name: a.name }, { note: str(opts.note, 2000) || undefined, sendEmail: opts.sendEmail !== false })
    refresh(candidateId)
    return res
  }, `Moved to ${isStage(toStage) ? STAGE_LABELS[toStage] : toStage}`)
}

export async function bulkReject(ids: string[], sendEmail: boolean) {
  return run(async () => {
    const a = await requireAdmin('candidates.bulk_reject')
    const list = [...new Set(ids)].slice(0, 500)
    if (!list.length) throw new UserError('Select at least one candidate.')
    let moved = 0
    for (const id of list) {
      const r = await moveCandidate(id, 'rejected', { id: a.id, name: a.name }, { sendEmail, note: 'Bulk reject' })
      if (r.changed) moved++
    }
    await audit({ id: a.id, name: a.name }, 'candidate.bulk_reject', 'candidate', undefined, { count: moved, sendEmail })
    refresh()
    return { moved }
  })
}

export async function deleteCandidate(candidateId: string) {
  return run(async () => {
    const a = await requireAdmin('candidates.delete')
    const db = await getDb()
    const [c] = await db.select({ name: candidates.fullName }).from(candidates).where(eq(candidates.id, candidateId))
    if (!c) throw new UserError('Candidate not found.')
    await deleteCandidateData(candidateId)
    // Keep the audit entry free of personal details.
    await audit({ id: a.id, name: a.name }, 'candidate.deleted', 'candidate', candidateId)
    refresh()
    return null
  }, 'Candidate and all their files were deleted')
}

export async function setTrainingDeadline(candidateId: string, date: string, time: string) {
  return run(async () => {
    const a = await requireAdmin('candidates.edit_deadline')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new UserError('Pick a date and time.')
    const when = zonedToUtc(date, time)
    if (when.getTime() < Date.now()) throw new UserError('The new deadline must be in the future.')
    const db = await getDb()
    await db.update(candidates).set({ trainingDeadline: when, trainingReminderSentAt: null, updatedAt: new Date() }).where(eq(candidates.id, candidateId))
    await audit({ id: a.id, name: a.name }, 'candidate.deadline_changed', 'candidate', candidateId, { deadline: when.toISOString() })
    refresh(candidateId)
    return null
  }, 'Training deadline updated')
}

export async function sendLoginLink(candidateId: string) {
  return run(async () => {
    const a = await requireAdmin('candidates.edit_deadline')
    const db = await getDb()
    const [c] = await db.select().from(candidates).where(eq(candidates.id, candidateId))
    if (!c) throw new UserError('Candidate not found.')
    if (emailConfigured().ok) {
      const token = await createAuthToken('candidate', c.id, 'reset_password', 1)
      await queueEmail({
        templateKey: 'password_reset',
        to: c.email,
        toName: c.fullName,
        candidateId: c.id,
        vars: { first_name: firstName(c.fullName), reset_link: `${appUrl()}/set-password/${token}` },
      })
      await audit({ id: a.id, name: a.name }, 'candidate.login_link_sent', 'candidate', candidateId)
      refresh(candidateId)
      return { link: null }
    }
    // Without an email provider nothing reaches the candidate, so the owner gets the link to pass on
    // (as with team invites). It lasts as long as the one in the application email would have.
    const setting = !c.passwordHash
    const token = await createAuthToken('candidate', c.id, setting ? 'set_password' : 'reset_password', setting ? LINK_DAYS * 24 : 24)
    await audit({ id: a.id, name: a.name }, 'candidate.login_link_shared', 'candidate', candidateId)
    return { link: `${appUrl()}/set-password/${token}` }
  })
}

/** How long a set-password link handed to an owner stays valid. Matches the application email. */
const LINK_DAYS = 7

export async function addNote(candidateId: string, body: string) {
  return run(async () => {
    const a = await requireAdmin('notes.write')
    const text = str(body, 5000)
    if (!text) throw new UserError('Write a note first.')
    const db = await getDb()
    const [c] = await db.select({ stage: candidates.stage }).from(candidates).where(eq(candidates.id, candidateId))
    if (!c) throw new UserError('Candidate not found.')
    await db.insert(candidateNotes).values({ candidateId, adminId: a.id, authorName: a.name, stage: c.stage, body: text })
    refresh(candidateId)
    return null
  }, 'Note added')
}

export async function deleteNote(noteId: string) {
  return run(async () => {
    const a = await requireAdmin('notes.write')
    const db = await getDb()
    const [n] = await db.select().from(candidateNotes).where(eq(candidateNotes.id, noteId))
    if (!n) throw new UserError('Note not found.')
    if (n.adminId !== a.id && a.role !== 'owner') throw new UserError('You can only delete your own notes.')
    await db.delete(candidateNotes).where(eq(candidateNotes.id, noteId))
    refresh(n.candidateId)
    return null
  }, 'Note deleted')
}

export async function rateStage(candidateId: string, stage: string, rating: number) {
  return run(async () => {
    const a = await requireAdmin('ratings.write')
    if (!isStage(stage)) throw new UserError('Unknown stage.')
    const r = Math.round(Number(rating))
    if (!(r >= 1 && r <= 5)) throw new UserError('Ratings go from 1 to 5.')
    const db = await getDb()
    await db
      .insert(stageRatings)
      .values({ candidateId, stage, adminId: a.id, rating: r })
      .onConflictDoUpdate({ target: [stageRatings.candidateId, stageRatings.stage, stageRatings.adminId], set: { rating: r, updatedAt: new Date() } })
    refresh(candidateId)
    return null
  }, 'Rating saved')
}

export async function scoreRoleplay(responseId: string, input: { tone: number; accuracy: number; problemSolving: number; comment?: string }) {
  return run(async () => {
    const a = await requireAdmin('scores.write')
    const vals = [input.tone, input.accuracy, input.problemSolving].map((n) => Math.round(Number(n)))
    if (vals.some((n) => !(n >= 1 && n <= 5))) throw new UserError('Score tone, accuracy and problem-solving from 1 to 5.')
    const db = await getDb()
    const [resp] = await db.select({ candidateId: roleplayResponses.candidateId }).from(roleplayResponses).where(eq(roleplayResponses.id, responseId))
    if (!resp) throw new UserError('Response not found.')
    const comment = str(input.comment, 4000) || null
    await db
      .insert(roleplayScores)
      .values({ responseId, reviewerId: a.id, tone: vals[0], accuracy: vals[1], problemSolving: vals[2], comment })
      .onConflictDoUpdate({
        target: [roleplayScores.responseId, roleplayScores.reviewerId],
        set: { tone: vals[0], accuracy: vals[1], problemSolving: vals[2], comment, updatedAt: new Date() },
      })
    await audit({ id: a.id, name: a.name }, 'roleplay.scored', 'roleplay_response', responseId)
    refresh(resp.candidateId)
    revalidatePath('/admin/grading')
    return null
  }, 'Score saved')
}
