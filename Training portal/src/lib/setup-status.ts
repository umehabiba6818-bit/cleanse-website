import 'server-only'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { getDb } from './db'
import { interviewSlots, interviews, modules, questions, scenarios } from './db/schema'
import { getSettings } from './settings'
import { emailConfig, emailConfigured, appUrl, isProd, transcriptionConfig } from './env'
import { providerStatus, type MeetingProvider } from './calendar'
import { storageStatus } from './storage'
import { ffmpegPath } from './ffmpeg'
import { transcriptionStatus } from './transcribe'
import { moduleHasVideo } from './training'

export type CheckItem = {
  id: string
  title: string
  detail: string
  ok: boolean
  /** "blocker" stops part of the journey; "info" is a nice-to-have. */
  level: 'blocker' | 'warning' | 'info'
  href: string
  action: string
}

/** Things the owner still needs to provide. Nothing here is invented: open items stay visible until filled in. */
export async function setupChecklist(): Promise<CheckItem[]> {
  const db = await getDb()
  const s = await getSettings()
  const mods = await db.select().from(modules).where(eq(modules.isActive, true))
  const noVideo = mods.filter((m) => !moduleHasVideo(m))
  const noSummary = mods.filter((m) => !m.summary.trim())
  const bank = await db.$count(questions, and(eq(questions.useInQuiz, true), eq(questions.isActive, true)))
  const scen = await db.$count(scenarios, eq(scenarios.isActive, true))
  const openSlots = await db
    .select({ id: interviewSlots.id })
    .from(interviewSlots)
    .leftJoin(interviews, and(eq(interviews.slotId, interviewSlots.id), eq(interviews.status, 'booked')))
    .where(and(gt(interviewSlots.startsAt, new Date()), isNull(interviews.id)))
  const email = emailConfigured()
  const provider = s.interview_meeting_provider as MeetingProvider
  const meeting = provider === 'none' ? { ok: false, reason: 'No meeting provider is chosen.' } : provider === 'static' ? { ok: !!s.interview_static_meeting_url, reason: 'No meeting link is set.' } : providerStatus(provider)

  return [
    {
      id: 'email',
      title: 'Connect an email provider',
      detail: email.ok
        ? `Sending with ${emailConfig().provider}.`
        : `${email.reason} Emails are saved in the outbox with the status "Not sent" until a provider is configured.`,
      ok: email.ok,
      level: 'blocker',
      href: '/admin/settings?tab=integrations',
      action: 'See what’s needed',
    },
    {
      id: 'videos',
      title: 'Upload training videos',
      detail: noVideo.length ? `${noVideo.length} of ${mods.length} modules have no video yet. Candidates can read those modules and mark them complete.` : 'Every module has a video.',
      ok: noVideo.length === 0,
      level: 'warning',
      href: '/admin/training',
      action: 'Open training modules',
    },
    {
      id: 'summaries',
      title: 'Write module summaries',
      detail: noSummary.length ? `${noSummary.length} modules have no written summary.` : 'Every module has a summary.',
      ok: noSummary.length === 0,
      level: 'info',
      href: '/admin/training',
      action: 'Open training modules',
    },
    {
      id: 'quiz',
      title: 'Add quiz questions',
      detail: !s.quiz_enabled
        ? 'The final quiz is switched off in Settings.'
        : bank === 0
          ? 'The question bank is empty, so candidates skip the quiz.'
          : bank < Number(s.quiz_question_count)
            ? `The bank has ${bank} questions; each quiz asks ${s.quiz_question_count}. Quizzes will use all ${bank}.`
            : `${bank} questions in the bank.`,
      ok: !s.quiz_enabled || bank >= Number(s.quiz_question_count),
      level: bank === 0 && s.quiz_enabled ? 'blocker' : 'warning',
      href: '/admin/questions',
      action: 'Open question bank',
    },
    {
      id: 'scenarios',
      title: 'Roleplay scenarios',
      detail: scen ? `${scen} active scenarios.` : 'No active scenarios, so candidates skip the roleplay test.',
      ok: scen > 0,
      level: 'warning',
      href: '/admin/scenarios',
      action: 'Open scenarios',
    },
    {
      id: 'slots',
      title: 'Add interview times',
      detail: openSlots.length ? `${openSlots.length} open times candidates can book.` : 'There are no open interview times, so invited candidates can’t book yet.',
      ok: openSlots.length > 0,
      level: 'blocker',
      href: '/admin/interviews',
      action: 'Add availability',
    },
    {
      id: 'meeting',
      title: 'Video meeting links',
      detail: meeting.ok
        ? provider === 'static'
          ? 'Every interview uses your fixed meeting link.'
          : `Links are created with ${provider === 'zoom' ? 'Zoom' : 'Google Meet'}.`
        : `${meeting.reason ?? ''} Interviews are booked without a link; you can add one per interview or per time slot.`,
      ok: meeting.ok,
      level: 'warning',
      href: '/admin/settings?tab=interviews',
      action: 'Choose how links are made',
    },
    {
      id: 'job',
      title: 'Job page details',
      detail: [!s.job_pay_range && 'pay range', !s.job_hours && 'hours', !s.application_review_days && 'review time'].filter(Boolean).length
        ? `Not set yet: ${[!s.job_pay_range && 'pay range', !s.job_hours && 'hours', !s.application_review_days && 'review time'].filter(Boolean).join(', ')}. These are hidden on the job page until you add them.`
        : 'Pay, hours and review time are set.',
      ok: !!(s.job_pay_range && s.job_hours && s.application_review_days),
      level: 'info',
      href: '/admin/settings?tab=job',
      action: 'Edit job page',
    },
    {
      id: 'privacy',
      title: 'Privacy contact',
      detail: s.privacy_contact_email ? `Privacy requests go to ${s.privacy_contact_email}.` : 'Add the email candidates can contact about their personal information (shown on the privacy page).',
      ok: !!s.privacy_contact_email,
      level: 'info',
      href: '/admin/settings?tab=privacy',
      action: 'Add contact',
    },
  ]
}

export type IntegrationRow = { name: string; ok: boolean; status: string; needs: string[] }

/** Status of each external service, for Settings → Integrations. Reflects the real configuration. */
export function integrationStatus(): IntegrationRow[] {
  const email = emailConfigured()
  const storage = storageStatus()
  const zoom = providerStatus('zoom')
  const google = providerStatus('google_meet')
  const stt = transcriptionStatus()
  const ff = ffmpegPath()
  const url = appUrl()
  return [
    {
      name: 'Email delivery',
      ok: email.ok,
      status: email.ok ? `Connected (${emailConfig().provider})` : (email.reason ?? 'Not configured'),
      needs: ['EMAIL_PROVIDER (resend, postmark or smtp)', 'EMAIL_FROM (a verified sender address)', 'RESEND_API_KEY, POSTMARK_SERVER_TOKEN or SMTP_URL'],
    },
    {
      name: 'File storage',
      ok: storage.ok,
      status: storage.ok ? (storage.driver === 's3' ? 'S3-compatible bucket' : storage.driver === 'replit' ? 'Replit App Storage' : 'This server’s disk (private folder)') : (storage.reason ?? 'Not configured'),
      needs: storage.driver === 's3' ? ['S3_BUCKET', 'S3_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_ENDPOINT (for non-AWS providers)'] : ['On Replit: STORAGE_DRIVER=replit (needs App Storage in Tools)', 'Or STORAGE_DRIVER=s3 and the S3_* values'],
    },
    {
      name: 'Video processing (ffmpeg)',
      ok: !!ff,
      status: ff ? 'Available: recordings and training videos are converted to MP4 for every device' : 'Not available: files are kept in their original format, which may not play in every browser',
      needs: ['Install ffmpeg on the server or set FFMPEG_PATH'],
    },
    {
      name: 'Zoom meetings',
      ok: zoom.ok,
      status: zoom.ok ? 'Credentials set (Server-to-Server OAuth)' : (zoom.reason ?? 'Not configured'),
      needs: ['ZOOM_ACCOUNT_ID', 'ZOOM_CLIENT_ID', 'ZOOM_CLIENT_SECRET', 'ZOOM_USER_ID (optional, defaults to "me")'],
    },
    {
      name: 'Google Calendar + Meet',
      ok: google.ok,
      status: google.ok ? 'Credentials set (service account)' : (google.reason ?? 'Not configured'),
      needs: ['GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY', 'GOOGLE_CALENDAR_IMPERSONATE (a Workspace user)', 'GOOGLE_CALENDAR_ID (optional)'],
    },
    {
      name: 'Recording transcripts',
      ok: stt.ok,
      status: stt.ok ? `On (${stt.provider})` : (stt.reason ?? 'Off'),
      needs: ['TRANSCRIPTION_PROVIDER (openai or deepgram)', `${transcriptionConfig().provider === 'deepgram' ? 'DEEPGRAM_API_KEY' : 'OPENAI_API_KEY or DEEPGRAM_API_KEY'}`],
    },
    {
      name: 'App address & secrets',
      ok: !!process.env.APP_SECRET && !!process.env.APP_URL && (!isProd || url.startsWith('https://')),
      status: [
        process.env.APP_URL ? `APP_URL is ${url}` : 'APP_URL is not set (links in emails use http://localhost:3000)',
        process.env.APP_SECRET ? 'APP_SECRET is set' : 'APP_SECRET is not set (a development secret is used)',
      ].join(' · '),
      needs: ['APP_URL (the public https address)', 'APP_SECRET (32+ random characters)', 'CRON_SECRET (if an external scheduler calls /api/cron)'],
    },
  ]
}
