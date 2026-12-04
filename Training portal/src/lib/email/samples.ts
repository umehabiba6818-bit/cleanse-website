import { TEMPLATE_BY_KEY } from './templates'
import { appUrl } from '../env'
import { fmtDateTime } from '../format'

/** A sample date some days from now, formatted exactly as real emails format dates. */
function inDays(days: number, hourUtc: number) {
  const d = new Date(Date.now() + days * 86400_000)
  d.setUTCHours(hourUtc, 0, 0, 0)
  return fmtDateTime(d)
}

/** Example values used for template previews and test sends. Clearly marked as samples. */
const SAMPLES = (): Record<string, string> => ({
  first_name: 'Alex',
  full_name: 'Alex Sample',
  job_title: 'Sales Representative',
  availability: 'Mornings, Weekends',
  experience: '1–2 years',
  review_time_sentence: "We'll review your application and let you know the next step by email.",
  module_count: '8',
  training_deadline: inDays(7, 22),
  quiz_score: '85% (passed)',
  interview_time: inDays(10, 15),
  previous_time: inDays(9, 19),
  interview_duration: '30',
  meeting_link_line: 'Join the video call: https://example.com/meeting-link',
  reschedule_line: 'Need a different time? You can reschedule once in the portal, up to 12 hours before your interview.',
  invited_by: 'Sam Owner',
  role: 'Reviewer',
  modules_completed: '5',
})

const LINK_VARS = ['set_password_link', 'login_link', 'profile_link', 'booking_link', 'portal_link', 'reset_link', 'invite_link']

export function sampleVars(key: string): Record<string, string> {
  const def = TEMPLATE_BY_KEY[key]
  const out: Record<string, string> = {}
  const samples = SAMPLES()
  for (const v of def?.variables ?? []) {
    if (LINK_VARS.includes(v)) out[v] = `${appUrl()}/#sample-link`
    else out[v] = samples[v] ?? `[${v}]`
  }
  return out
}
