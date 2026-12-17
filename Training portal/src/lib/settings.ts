import 'server-only'
import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { settings } from './db/schema'

/**
 * Admin-editable settings. Defaults below are used until an owner changes them in
 * Admin → Settings. Business facts the spec leaves open (pay range, hours, review time)
 * default to empty and show as "needs input" on the admin dashboard instead of being invented.
 */
export const SETTINGS_DEFAULTS = {
  // Job page
  job_title: 'Sales Representative',
  job_location: 'Greater Toronto Area (GTA)',
  job_intro:
    "A sales rep runs one shift as Cleanse Co's main point of contact. You'll be the person customers and cleaners reach when they need help.",
  job_shift_description:
    'During your shift you answer phone calls, texts and in-app messages from customers and cleaners, and you handle complaints.',
  job_responsibilities: [
    'Answer phone calls, texts and in-app messages from customers and cleaners',
    'Create bookings for customers in the Cleanse Co app',
    'Assign bookings and reach out to cleaners, including handling no-shows',
    'Handle complaints: listen, apologize and find the right fix, and escalate when needed',
  ] as string[],
  job_pay_range: '',
  job_hours: '',
  job_extra_details: '',
  application_review_days: '',

  // Application form options
  experience_options: ['No experience yet', 'Less than 1 year', '1–2 years', '3–5 years', 'More than 5 years'] as string[],
  language_options: [
    'English',
    'French',
    'Arabic',
    'Bengali',
    'Cantonese',
    'Farsi',
    'Gujarati',
    'Hindi',
    'Italian',
    'Korean',
    'Mandarin',
    'Polish',
    'Portuguese',
    'Punjabi',
    'Russian',
    'Spanish',
    'Tagalog',
    'Tamil',
    'Urdu',
    'Vietnamese',
    'Other',
  ] as string[],
  source_options: [
    'Indeed',
    'LinkedIn',
    'Facebook or Instagram',
    'Google search',
    'Cleanse Co website',
    'Referred by a friend or employee',
    'Other',
  ] as string[],

  // Training
  training_deadline_days: 7,
  training_reminder_hours: 48,
  watch_threshold_percent: 90,

  // The quiz at the end of each module
  module_quiz_question_count: 5,
  module_quiz_pass_mark: 80,

  // Final quiz
  quiz_enabled: true,
  quiz_question_count: 20,
  quiz_time_limit_minutes: 20,
  quiz_pass_mark: 80,
  quiz_retries: 1,
  quiz_retry_wait_hours: 24,

  // Recordings
  // One video of up to 3 minutes, with no minimum (since 2026-12-04; it was 1 to 3 minutes).
  intro_min_seconds: 0,
  intro_max_seconds: 180,
  // Questions shown on the job page and, one at a time, on screen while candidates record their intro video.
  intro_prompts: [
    'Tell us about yourself.',
    'What is your education?',
    'What is your previous work experience?',
    'What other areas interest you, like marketing, web development or app testing?',
    'Why would you like to join Cleanse Co?',
  ] as string[],
  recording_max_mb: 200,

  // Interviews
  interview_duration_min: 30,
  interview_meeting_provider: 'none' as 'none' | 'static' | 'zoom' | 'google_meet',
  interview_static_meeting_url: '',
  interview_min_notice_hours: 2,
  interview_reschedule_limit: 1,
  interview_reschedule_cutoff_hours: 12,

  // Email
  rejection_email_delay_hours: 0,
  extra_admin_notification_emails: '',

  // Privacy & retention (PIPEDA)
  retention_enabled: true,
  retention_months: 12,
  privacy_contact_email: '',

  // Permissions
  reviewers_can_move_stages: false,
}

export type Settings = typeof SETTINGS_DEFAULTS
export type SettingKey = keyof Settings

export async function getSettings(): Promise<Settings> {
  const db = await getDb()
  const rows = await db.select().from(settings)
  const merged: Record<string, unknown> = { ...SETTINGS_DEFAULTS }
  for (const row of rows) {
    if (row.key in SETTINGS_DEFAULTS) merged[row.key] = row.value
  }
  return merged as Settings
}

export async function getSetting<K extends SettingKey>(key: K): Promise<Settings[K]> {
  const db = await getDb()
  const [row] = await db.select().from(settings).where(eq(settings.key, key))
  return (row ? row.value : SETTINGS_DEFAULTS[key]) as Settings[K]
}

export async function saveSettings(values: Partial<Settings>, adminId: string | null) {
  const db = await getDb()
  for (const [key, value] of Object.entries(values)) {
    if (!(key in SETTINGS_DEFAULTS)) continue
    await db
      .insert(settings)
      .values({ key, value: value as object, updatedByAdminId: adminId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value: value as object, updatedByAdminId: adminId, updatedAt: new Date() },
      })
  }
}

/** Sentence used in the "application received" email and confirmation screen. */
export function reviewTimeSentence(s: Settings): string {
  const days = String(s.application_review_days || '').trim()
  if (days) return `We review applications within ${days} business days.`
  return "We'll review your application and let you know the next step by email."
}
