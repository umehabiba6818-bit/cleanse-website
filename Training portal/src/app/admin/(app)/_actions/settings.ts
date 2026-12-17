'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth/guards'
import { run, UserError } from '@/lib/action'
import { audit } from '@/lib/audit'
import { SETTINGS_DEFAULTS, saveSettings, type Settings } from '@/lib/settings'

/** Numeric settings and their allowed ranges. */
const RANGES: Partial<Record<keyof Settings, [number, number, string]>> = {
  training_deadline_days: [1, 90, 'Training deadline'],
  training_reminder_hours: [1, 240, 'Reminder timing'],
  watch_threshold_percent: [50, 100, 'Watch requirement'],
  module_quiz_question_count: [1, 50, 'Questions per module quiz'],
  module_quiz_pass_mark: [1, 100, 'Module quiz pass mark'],
  quiz_question_count: [1, 200, 'Questions per quiz'],
  quiz_time_limit_minutes: [1, 240, 'Quiz time limit'],
  quiz_pass_mark: [1, 100, 'Pass mark'],
  quiz_retries: [0, 10, 'Retries'],
  quiz_retry_wait_hours: [0, 720, 'Wait between attempts'],
  intro_min_seconds: [0, 600, 'Minimum intro length'],
  intro_max_seconds: [30, 900, 'Maximum intro length'],
  recording_max_mb: [10, 2000, 'Maximum recording size'],
  interview_duration_min: [10, 240, 'Interview length'],
  interview_min_notice_hours: [0, 336, 'Minimum notice'],
  interview_reschedule_limit: [0, 5, 'Reschedules allowed'],
  interview_reschedule_cutoff_hours: [0, 336, 'Reschedule cutoff'],
  rejection_email_delay_hours: [0, 336, 'Rejection email delay'],
  retention_months: [1, 120, 'Retention period'],
}

export async function updateSettings(values: Record<string, unknown>) {
  return run(async () => {
    const a = await requireAdmin('settings.manage')
    const clean: Partial<Record<keyof Settings, unknown>> = {}
    for (const [key, raw] of Object.entries(values)) {
      if (!(key in SETTINGS_DEFAULTS)) continue
      const k = key as keyof Settings
      const def = SETTINGS_DEFAULTS[k]
      if (typeof def === 'number') {
        const n = Number(raw)
        const range = RANGES[k]
        if (!Number.isFinite(n)) throw new UserError(`${range?.[2] ?? key} must be a number.`)
        if (range && (n < range[0] || n > range[1])) throw new UserError(`${range[2]} must be between ${range[0]} and ${range[1]}.`)
        clean[k] = Math.round(n)
      } else if (typeof def === 'boolean') {
        clean[k] = raw === true || raw === 'true' || raw === 'on'
      } else if (Array.isArray(def)) {
        const list = (Array.isArray(raw) ? raw : String(raw ?? '').split('\n'))
          .map((s) => String(s).trim().slice(0, 300))
          .filter(Boolean)
          .slice(0, 100)
        if (!list.length && ['experience_options', 'language_options'].includes(k)) {
          throw new UserError('Application form lists need at least one option.')
        }
        if (!list.length && k === 'intro_prompts') throw new UserError('Add at least one question for the intro video.')
        clean[k] = list
      } else {
        clean[k] = String(raw ?? '')
          .trim()
          .slice(0, 5000)
      }
    }
    if (clean.interview_meeting_provider !== undefined && !['none', 'static', 'zoom', 'google_meet'].includes(String(clean.interview_meeting_provider))) {
      throw new UserError('Unknown meeting provider.')
    }
    if (clean.interview_static_meeting_url) {
      try {
        const u = new URL(String(clean.interview_static_meeting_url))
        if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error()
      } catch {
        throw new UserError('Enter a full meeting link starting with https://')
      }
    }
    if (clean.job_title !== undefined && !clean.job_title) throw new UserError('The job title can’t be empty.')
    const minI = Number(clean.intro_min_seconds ?? SETTINGS_DEFAULTS.intro_min_seconds)
    const maxI = Number(clean.intro_max_seconds ?? SETTINGS_DEFAULTS.intro_max_seconds)
    if (clean.intro_min_seconds !== undefined && clean.intro_max_seconds !== undefined && minI >= maxI) {
      throw new UserError('The maximum intro length must be longer than the minimum.')
    }
    await saveSettings(clean as Partial<Settings>, a.id)
    await audit({ id: a.id, name: a.name }, 'settings.updated', 'settings', undefined, { keys: Object.keys(clean) })
    revalidatePath('/', 'layout')
    return null
  }, 'Settings saved')
}
