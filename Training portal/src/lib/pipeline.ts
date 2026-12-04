import 'server-only'
import { and, desc, eq, gt } from 'drizzle-orm'
import { getDb } from './db'
import { candidates, interviews, quizAttempts, roleplayResponses, scenarios, stageChanges, questions } from './db/schema'
import type { Stage } from './constants'
import { STAGE_LABELS } from './constants'
import { cancelQueuedEmails, queueAdminEmail, queueEmail } from './email/send'
import { getSettings, getSetting } from './settings'
import { appUrl } from './env'
import { firstName, fmtDateTime } from './format'
import { audit, notifyAdmins } from './audit'
import { trainingState } from './training'
import { cancelInterviewBooking } from './interviews'

type Actor = { id: string; name: string } | null

export type MoveOptions = {
  sendEmail?: boolean
  note?: string
  systemLabel?: string
}

/**
 * Moves a candidate to a new stage, records who did it, and sends the matching email.
 * Every pipeline change goes through here (board drag, profile buttons, bulk reject, automation).
 */
export async function moveCandidate(candidateId: string, toStage: Stage, actor: Actor, opts: MoveOptions = {}) {
  const db = await getDb()
  const [c] = await db.select().from(candidates).where(eq(candidates.id, candidateId))
  if (!c) throw new Error('Candidate not found')
  if (c.stage === toStage) return { changed: false }

  const s = await getSettings()
  const now = new Date()
  const patch: Partial<typeof candidates.$inferInsert> = { stage: toStage, stageChangedAt: now, updatedAt: now }

  if (toStage === 'training') {
    if (!c.trainingStartedAt) patch.trainingStartedAt = now
    if (!c.trainingDeadline || c.trainingDeadline < now) {
      patch.trainingDeadline = new Date(now.getTime() + Number(s.training_deadline_days) * 86400_000)
      patch.trainingReminderSentAt = null
    }
  }
  if (toStage === 'tests_submitted' && !c.testsSubmittedAt) patch.testsSubmittedAt = now

  await db.update(candidates).set(patch).where(eq(candidates.id, candidateId))
  await db.insert(stageChanges).values({
    candidateId,
    fromStage: c.stage,
    toStage,
    changedByAdminId: actor?.id ?? null,
    changedByLabel: actor?.name ?? opts.systemLabel ?? 'System',
    note: opts.note || null,
  })

  // Leaving "rejected" before a delayed rejection email went out: cancel it.
  if (c.stage === 'rejected') await cancelQueuedEmails(candidateId, ['rejected'])

  if (toStage === 'rejected') {
    // Free up any future interview slot.
    const upcoming = await db
      .select()
      .from(interviews)
      .where(and(eq(interviews.candidateId, candidateId), eq(interviews.status, 'booked'), gt(interviews.startsAt, now)))
    for (const iv of upcoming) await cancelInterviewBooking(iv.id, { notifyCandidate: false })
  }

  if (opts.sendEmail !== false) {
    const fresh = { ...c, ...patch }
    await sendStageEmail(fresh as typeof c, toStage)
  }

  if (actor) {
    await audit(actor, 'candidate.stage_changed', 'candidate', candidateId, { from: c.stage, to: toStage })
  }
  return { changed: true }
}

async function sendStageEmail(c: typeof candidates.$inferSelect, stage: Stage) {
  const base = appUrl()
  const common = { first_name: firstName(c.fullName), full_name: c.fullName, job_title: await getSetting('job_title') }
  const to = { to: c.email, toName: c.fullName, candidateId: c.id }
  switch (stage) {
    case 'training': {
      const t = await trainingState(c.id)
      await queueEmail({
        ...to,
        templateKey: 'moved_to_training',
        vars: {
          ...common,
          module_count: t.total,
          training_deadline: fmtDateTime(c.trainingDeadline),
          login_link: `${base}/portal/training`,
        },
      })
      break
    }
    case 'interview':
      await queueEmail({ ...to, templateKey: 'invited_to_interview', vars: { ...common, booking_link: `${base}/portal/interview` } })
      break
    case 'rejected': {
      const delayHours = Number(await getSetting('rejection_email_delay_hours')) || 0
      await queueEmail({
        ...to,
        templateKey: 'rejected',
        vars: common,
        sendAfter: new Date(Date.now() + delayHours * 3600_000),
      })
      break
    }
    case 'hired':
      await queueEmail({ ...to, templateKey: 'hired', vars: { ...common, portal_link: `${base}/portal` } })
      break
    case 'on_hold':
      await queueEmail({ ...to, templateKey: 'on_hold', vars: common })
      break
    default:
      break
  }
}

/** Quiz requirement: done when passed, or when no attempts remain. Not required if the quiz is off or has no questions. */
export async function quizRequirement(candidateId: string) {
  const db = await getDb()
  const s = await getSettings()
  const bank = await db.$count(questions, and(eq(questions.useInQuiz, true), eq(questions.isActive, true)))
  const required = !!s.quiz_enabled && bank > 0
  const attempts = await db
    .select()
    .from(quizAttempts)
    .where(eq(quizAttempts.candidateId, candidateId))
    .orderBy(desc(quizAttempts.startedAt))
  const submitted = attempts.filter((a) => a.status === 'submitted')
  const passed = submitted.some((a) => a.passed)
  const allowed = 1 + Number(s.quiz_retries)
  const exhausted = submitted.length >= allowed
  const best = submitted.reduce<number | null>((m, a) => (a.score !== null && (m === null || a.score > m) ? a.score : m), null)
  return { required, done: !required || passed || exhausted, passed, attemptsUsed: submitted.length, allowed, best, attempts, bank }
}

export async function roleplayRequirement(candidateId: string) {
  const db = await getDb()
  const active = await db.select().from(scenarios).where(eq(scenarios.isActive, true))
  const responses = await db.select().from(roleplayResponses).where(eq(roleplayResponses.candidateId, candidateId))
  const answered = new Set(responses.map((r) => r.scenarioId))
  const missing = active.filter((sc) => !answered.has(sc.id))
  return { total: active.length, answered: active.length - missing.length, done: missing.length === 0, responses }
}

/**
 * The only automatic move: once training is finished and every required assessment is submitted,
 * the candidate goes to "Tests submitted" and admins are notified to grade the roleplays.
 */
export async function checkTestsComplete(candidateId: string) {
  const db = await getDb()
  const [c] = await db.select().from(candidates).where(eq(candidates.id, candidateId))
  if (!c || c.stage !== 'training') return false
  const t = await trainingState(candidateId)
  if (!t.allComplete) return false
  const quiz = await quizRequirement(candidateId)
  const roleplay = await roleplayRequirement(candidateId)
  if (!quiz.done || !roleplay.done) return false

  await moveCandidate(candidateId, 'tests_submitted', null, { systemLabel: 'System: all tests submitted' })
  const profile = `${appUrl()}/admin/candidates/${candidateId}?tab=assessments`
  const quizScore = quiz.required ? (quiz.best !== null ? `${quiz.best}%${quiz.passed ? ' (passed)' : ' (did not pass)'}` : '–') : 'No quiz'
  await queueAdminEmail('tests_submitted', { full_name: c.fullName, quiz_score: quizScore, profile_link: profile }, { candidateId })
  await notifyAdmins(`${c.fullName} submitted all tests`, `Quiz: ${quizScore}. Roleplays are ready to grade.`, `/admin/candidates/${candidateId}?tab=assessments`)
  return true
}

export function stageLabel(stage: Stage) {
  return STAGE_LABELS[stage]
}
