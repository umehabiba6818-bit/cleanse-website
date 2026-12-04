'use server'

import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { getDb } from '@/lib/db'
import { candidates, media, recordings, stageChanges } from '@/lib/db/schema'
import { ApplicationSchema, fieldErrors, isLinkedInUrl, type ApplicationInput } from '@/lib/validation'
import { normalizePhone } from '@/lib/phone'
import { getSettings, reviewTimeSentence } from '@/lib/settings'
import { rateLimit } from '@/lib/ratelimit'
import { safeEqual, sha256 } from '@/lib/security'
import { createAuthToken } from '@/lib/auth/tokens'
import { queueAdminEmail, queueEmail } from '@/lib/email/send'
import { notifyAdmins } from '@/lib/audit'
import { appUrl } from '@/lib/env'
import { firstName, fmtLength } from '@/lib/format'
import { queueTranscription } from '@/lib/jobs'

export type ApplyResult = { ok: true; firstName: string } | { ok: false; error: string; fieldErrors?: Record<string, string> }

export async function submitApplication(input: ApplicationInput): Promise<ApplyResult> {
  const h = await headers()
  const ip = (h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || 'local').trim()
  if (!(await rateLimit(`apply:${ip}`, 8, 3600))) {
    return { ok: false, error: 'Too many applications from this connection. Please try again in an hour.' }
  }

  const parsed = ApplicationSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Please check the highlighted fields.', fieldErrors: fieldErrors(parsed.error) }
  const data = parsed.data
  if (data.intro.mediaType !== 'video' || data.intro.source !== 'recorded') {
    return { ok: false, error: 'Please record your intro video on this page.', fieldErrors: { intro: 'Record your intro video with your camera.' } }
  }
  const s = await getSettings()
  const errors: Record<string, string> = {}

  const phone = normalizePhone(data.phone)
  if (!phone) errors.phone = 'Enter a valid phone number, like +1 416 555 0123.'
  if (!s.experience_options.includes(data.experience)) errors.experience = 'Choose your experience from the list.'
  const languages = data.languages.filter((l) => s.language_options.includes(l))
  if (!languages.length) errors.languages = 'Choose at least one language from the list.'
  if (!s.source_options.includes(data.source)) errors.source = 'Choose an option from the list.'
  if (data.linkedinUrl && !isLinkedInUrl(data.linkedinUrl)) errors.linkedinUrl = 'Enter a LinkedIn profile link (linkedin.com/in/…).'
  if (Object.keys(errors).length) return { ok: false, error: 'Please check the highlighted fields.', fieldErrors: errors }

  const db = await getDb()
  const [existing] = await db.select({ id: candidates.id }).from(candidates).where(eq(candidates.email, data.email))
  if (existing) {
    return {
      ok: false,
      error: "You've already applied with this email. Log in to check your status, or use \"Forgot password\" if you haven't set one.",
      fieldErrors: { email: 'An application with this email already exists.' },
    }
  }

  // The intro recording (and résumé) were uploaded before the account existed: prove ownership with the upload token.
  const [intro] = await db.select().from(media).where(eq(media.id, data.intro.mediaId))
  if (
    !intro ||
    intro.purpose !== 'intro' ||
    intro.status !== 'ready' ||
    intro.candidateId ||
    !intro.uploadTokenHash ||
    !safeEqual(sha256(data.intro.uploadToken), intro.uploadTokenHash)
  ) {
    return { ok: false, error: 'Your intro video could not be found. Please record it again.', fieldErrors: { intro: 'Please record your intro again.' } }
  }
  if (intro.kind !== 'video') {
    return { ok: false, error: 'Your intro needs to be a video. Please record it with your camera.', fieldErrors: { intro: 'Record your intro video with your camera.' } }
  }
  const duration = intro.durationSec ?? data.intro.durationSec
  const minIntro = Number(s.intro_min_seconds)
  const maxIntro = Number(s.intro_max_seconds)
  if (duration && (duration < minIntro - 2 || duration > maxIntro + 3)) {
    return {
      ok: false,
      error: minIntro > 0 ? `Your intro needs to be between ${fmtLength(minIntro)} and ${fmtLength(maxIntro)}.` : `Your intro can be up to ${fmtLength(maxIntro)}.`,
      fieldErrors: { intro: 'Recording length is outside the allowed range.' },
    }
  }

  const [r] = await db.select().from(media).where(eq(media.id, data.resume.mediaId))
  if (!r || r.purpose !== 'resume' || r.status !== 'ready' || r.candidateId || !r.uploadTokenHash || !safeEqual(sha256(data.resume.uploadToken), r.uploadTokenHash)) {
    return { ok: false, error: 'Your résumé upload could not be found. Please upload it again.', fieldErrors: { resume: 'Please upload your résumé again.' } }
  }
  const resumeId = r.id

  let created: { candidateId: string; recordingId: string }
  try {
    created = await db.transaction(async (tx) => {
      const [c] = await tx
        .insert(candidates)
        .values({
          fullName: data.fullName,
          email: data.email,
          phone: phone!,
          availability: data.availability,
          experience: data.experience,
          languages,
          resumeMediaId: resumeId,
          linkedinUrl: data.linkedinUrl || null,
          source: data.source || null,
          stage: 'applied',
          consentAt: new Date(),
        })
        .returning({ id: candidates.id })
      await tx.update(media).set({ candidateId: c.id, uploadTokenHash: null }).where(eq(media.id, intro.id))
      if (resumeId) await tx.update(media).set({ candidateId: c.id, uploadTokenHash: null }).where(eq(media.id, resumeId))
      const [rec] = await tx
        .insert(recordings)
        .values({
          candidateId: c.id,
          type: 'intro',
          mediaType: 'video',
          mediaId: intro.id,
          durationSec: duration || null,
          source: data.intro.source,
        })
        .returning({ id: recordings.id })
      await tx.insert(stageChanges).values({ candidateId: c.id, fromStage: null, toStage: 'applied', changedByLabel: 'Candidate applied' })
      return { candidateId: c.id, recordingId: rec.id }
    })
  } catch (err) {
    if (String((err as Error)?.message).includes('candidates_email_unique')) {
      return { ok: false, error: "You've already applied with this email.", fieldErrors: { email: 'An application with this email already exists.' } }
    }
    console.error('[apply] failed', err)
    return { ok: false, error: 'Something went wrong saving your application. Please try again.' }
  }

  const base = appUrl()
  const token = await createAuthToken('candidate', created.candidateId, 'set_password', 24 * 7)
  await queueEmail({
    templateKey: 'application_received',
    to: data.email,
    toName: data.fullName,
    candidateId: created.candidateId,
    vars: {
      first_name: firstName(data.fullName),
      full_name: data.fullName,
      job_title: s.job_title,
      review_time_sentence: reviewTimeSentence(s),
      set_password_link: `${base}/set-password/${token}`,
    },
  })
  await queueAdminEmail(
    'new_applicant',
    {
      full_name: data.fullName,
      job_title: s.job_title,
      availability: data.availability.join(', '),
      experience: data.experience,
      profile_link: `${base}/admin/candidates/${created.candidateId}`,
    },
    { candidateId: created.candidateId },
  )
  await notifyAdmins(`New applicant: ${data.fullName}`, `Available: ${data.availability.join(', ')}`, `/admin/candidates/${created.candidateId}`)
  if (intro.processing === 'done') await queueTranscription(created.recordingId)

  return { ok: true, firstName: firstName(data.fullName) }
}
