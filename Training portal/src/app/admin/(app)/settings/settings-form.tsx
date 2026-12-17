'use client'

import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Plus, X } from 'lucide-react'
import { Button, Card, CardHeader, cx } from '@/components/ui'
import { Spinner } from '@/components/client-ui'
import type { Settings } from '@/lib/settings'
import { updateSettings } from '../_actions/settings'
import { useAction } from '../_components/use-action'
import { Toggle } from '../_components/toggle'

export type TabId = 'job' | 'application' | 'training' | 'interviews' | 'emails' | 'privacy'
type Key = keyof Settings

type Field =
  | { key: Key; type: 'text' | 'url' | 'email'; label: string; hint?: string; placeholder?: string; showIf?: (v: Settings) => boolean }
  | { key: Key; type: 'textarea'; label: string; hint?: string; rows?: number }
  | { key: Key; type: 'number'; label: string; hint?: string; suffix: string; min: number; max: number }
  | { key: Key; type: 'boolean'; label: string; hint?: string }
  | { key: Key; type: 'list'; label: string; hint?: string }
  | { key: Key; type: 'provider'; label: string; hint?: string }

type Section = { title: string; description?: string; fields: Field[] }

const SECTIONS: Record<TabId, Section[]> = {
  job: [
    {
      title: 'The role',
      description: 'Shown on the public job page.',
      fields: [
        { key: 'job_title', type: 'text', label: 'Job title' },
        { key: 'job_location', type: 'text', label: 'Location' },
        { key: 'job_intro', type: 'textarea', label: 'Introduction', rows: 3 },
        { key: 'job_shift_description', type: 'textarea', label: 'What a shift involves', rows: 3 },
        { key: 'job_responsibilities', type: 'list', label: 'Responsibilities' },
      ],
    },
    {
      title: 'Details still to confirm',
      description: 'Each one stays hidden on the job page until you fill it in.',
      fields: [
        { key: 'job_pay_range', type: 'text', label: 'Pay', hint: 'Shown exactly as written. Leave empty to hide.' },
        { key: 'job_hours', type: 'text', label: 'Hours and shifts', hint: 'Shown exactly as written. Leave empty to hide.' },
        { key: 'application_review_days', type: 'text', label: 'Review time (business days)', hint: 'For example “3” becomes “We review applications within 3 business days.” Empty: a general sentence is used.' },
        { key: 'job_extra_details', type: 'textarea', label: 'Anything else', rows: 3, hint: 'Optional extra paragraph at the end of the role section.' },
      ],
    },
  ],
  application: [
    {
      title: 'Application form choices',
      description: 'One option per line.',
      fields: [
        { key: 'experience_options', type: 'list', label: 'Experience levels' },
        { key: 'language_options', type: 'list', label: 'Languages' },
        { key: 'source_options', type: 'list', label: 'How they heard about the job' },
      ],
    },
    {
      title: 'Intro video',
      description: 'Candidates record a video on the application form with their camera. They can’t upload a file or send voice only.',
      fields: [
        { key: 'intro_prompts', type: 'list', label: 'Questions they answer', hint: 'One per line. Shown on the job page and on screen while they record.' },
        { key: 'intro_min_seconds', type: 'number', label: 'Minimum length', suffix: 'seconds', min: 0, max: 600 },
        { key: 'intro_max_seconds', type: 'number', label: 'Maximum length', suffix: 'seconds', min: 30, max: 900, hint: 'Recording stops automatically at this length.' },
        { key: 'recording_max_mb', type: 'number', label: 'Largest recording accepted', suffix: 'MB', min: 10, max: 2000, hint: 'Applies to intro and roleplay recordings.' },
      ],
    },
  ],
  training: [
    {
      title: 'Training',
      fields: [
        { key: 'training_deadline_days', type: 'number', label: 'Time to finish training', suffix: 'days', min: 1, max: 90, hint: 'Counted from when a candidate is moved to Training.' },
        { key: 'training_reminder_hours', type: 'number', label: 'Send a reminder', suffix: 'hours before the deadline', min: 1, max: 240 },
        { key: 'watch_threshold_percent', type: 'number', label: 'A video counts as watched at', suffix: '%', min: 50, max: 100 },
      ],
    },
    {
      title: 'Module quizzes',
      fields: [
        { key: 'module_quiz_question_count', type: 'number', label: 'Questions per module quiz', suffix: 'questions', min: 1, max: 50, hint: 'Picked from the module’s own questions. Every new try gets different ones.' },
        { key: 'module_quiz_pass_mark', type: 'number', label: 'Pass mark', suffix: '%', min: 1, max: 100, hint: 'Candidates can try as many times as they need.' },
      ],
    },
    {
      title: 'Final quiz',
      fields: [
        { key: 'quiz_enabled', type: 'boolean', label: 'Candidates take a final quiz', hint: 'When off, only the roleplays are required after training.' },
        { key: 'quiz_question_count', type: 'number', label: 'Questions per quiz', suffix: 'questions', min: 1, max: 200, hint: 'Picked at random from the bank.' },
        { key: 'quiz_time_limit_minutes', type: 'number', label: 'Time limit', suffix: 'minutes', min: 1, max: 240 },
        { key: 'quiz_pass_mark', type: 'number', label: 'Pass mark', suffix: '%', min: 1, max: 100 },
        { key: 'quiz_retries', type: 'number', label: 'Retries after a fail', suffix: 'retries', min: 0, max: 10 },
        { key: 'quiz_retry_wait_hours', type: 'number', label: 'Wait before a retry', suffix: 'hours', min: 0, max: 720 },
      ],
    },
  ],
  interviews: [
    {
      title: 'Booking rules',
      fields: [
        { key: 'interview_duration_min', type: 'number', label: 'Default length', suffix: 'minutes', min: 10, max: 240, hint: 'Pre-filled when you add interview times.' },
        { key: 'interview_min_notice_hours', type: 'number', label: 'Minimum notice', suffix: 'hours', min: 0, max: 336, hint: 'Times sooner than this aren’t offered.' },
        { key: 'interview_reschedule_limit', type: 'number', label: 'Reschedules allowed', suffix: 'per candidate', min: 0, max: 5 },
        { key: 'interview_reschedule_cutoff_hours', type: 'number', label: 'Rescheduling closes', suffix: 'hours before', min: 0, max: 336 },
      ],
    },
    {
      title: 'Video meeting links',
      description: 'How the link in each interview invite is made. A link set on a specific time slot always wins.',
      fields: [
        { key: 'interview_meeting_provider', type: 'provider', label: 'Meeting links' },
        { key: 'interview_static_meeting_url', type: 'url', label: 'Your meeting link', placeholder: 'https://', showIf: (v) => v.interview_meeting_provider === 'static', hint: 'Used for every interview, e.g. a personal meeting room.' },
      ],
    },
  ],
  emails: [
    {
      title: 'Email timing and recipients',
      fields: [
        { key: 'rejection_email_delay_hours', type: 'number', label: 'Delay rejection emails by', suffix: 'hours', min: 0, max: 336, hint: 'Gives you time to undo. Moving the candidate back cancels the email.' },
        { key: 'extra_admin_notification_emails', type: 'text', label: 'Also notify', placeholder: 'name@example.com, other@example.com', hint: 'Extra addresses for team alerts (new applicant, tests submitted, bookings). Separate with commas.' },
      ],
    },
  ],
  privacy: [
    {
      title: 'Privacy (PIPEDA)',
      fields: [
        { key: 'privacy_contact_email', type: 'email', label: 'Privacy contact email', hint: 'Shown on the privacy page for access and deletion requests.' },
        { key: 'retention_enabled', type: 'boolean', label: 'Delete rejected candidates automatically', hint: 'Removes their application, recordings and files after the period below.' },
        { key: 'retention_months', type: 'number', label: 'Keep rejected candidates for', suffix: 'months', min: 1, max: 120 },
      ],
    },
    {
      title: 'Team permissions',
      fields: [{ key: 'reviewers_can_move_stages', type: 'boolean', label: 'Reviewers can move candidates', hint: 'Lets reviewers change stages, bulk reject and manage interview bookings. They still can’t delete, edit content or change settings.' }],
    },
  ],
}

export function SettingsForm({ tab, values, meetingStatus }: { tab: TabId; values: Settings; meetingStatus: Record<'zoom' | 'google_meet', { ok: boolean; reason?: string }> }) {
  const sections = SECTIONS[tab]
  const keys = sections.flatMap((s) => s.fields.map((f) => f.key))
  const [form, setForm] = useState<Settings>(values)
  const { exec, pending } = useAction()
  const dirty = keys.some((k) => JSON.stringify(form[k]) !== JSON.stringify(values[k]))
  const set = (k: Key, v: unknown) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <form
      className="max-w-3xl space-y-6"
      onSubmit={async (e) => {
        e.preventDefault()
        const payload: Record<string, unknown> = {}
        for (const k of keys) payload[k] = Array.isArray(form[k]) ? (form[k] as string[]).map((x) => x.trim()).filter(Boolean) : form[k]
        await exec(() => updateSettings(payload))
      }}
    >
      {sections.map((sec) => (
        <Card key={sec.title}>
          <CardHeader title={sec.title} description={sec.description} />
          <div className="space-y-5 p-5 sm:p-6">
            {sec.fields.map((f) => {
              if ('showIf' in f && f.showIf && !f.showIf(form)) return null
              const id = `s-${f.key}`
              switch (f.type) {
                case 'boolean':
                  return <Toggle key={f.key} checked={!!form[f.key]} onChange={(v) => set(f.key, v)} label={f.label} hint={f.hint} />
                case 'number':
                  return (
                    <div key={f.key}>
                      <label htmlFor={id} className="label">
                        {f.label}
                      </label>
                      <div className="flex items-center gap-2">
                        <input id={id} type="number" min={f.min} max={f.max} className="input w-28" value={String(form[f.key])} onChange={(e) => set(f.key, e.target.value === '' ? '' : Number(e.target.value))} />
                        <span className="text-sm text-muted">{f.suffix}</span>
                      </div>
                      {f.hint && <p className="hint">{f.hint}</p>}
                    </div>
                  )
                case 'textarea':
                  return (
                    <div key={f.key}>
                      <label htmlFor={id} className="label">
                        {f.label}
                      </label>
                      <textarea id={id} rows={f.rows ?? 3} className="input min-h-0 py-2.5" value={String(form[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} />
                      {f.hint && <p className="hint">{f.hint}</p>}
                    </div>
                  )
                case 'list':
                  return <ListField key={f.key} id={id} label={f.label} hint={f.hint} value={form[f.key] as string[]} onChange={(v) => set(f.key, v)} />
                case 'provider':
                  return <ProviderField key={f.key} value={String(form[f.key])} onChange={(v) => set(f.key, v)} status={meetingStatus} />
                default:
                  return (
                    <div key={f.key}>
                      <label htmlFor={id} className="label">
                        {f.label}
                      </label>
                      <input id={id} type={f.type} className="input" placeholder={'placeholder' in f ? f.placeholder : undefined} value={String(form[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} />
                      {f.hint && <p className="hint">{f.hint}</p>}
                    </div>
                  )
              }
            })}
          </div>
        </Card>
      ))}
      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-3 rounded-2xl border border-line bg-white/90 px-4 py-3 shadow-[var(--shadow-lift)] backdrop-blur">
        {dirty ? <span className="text-sm text-amber-700">Unsaved changes</span> : <span className="text-sm text-muted">All changes saved</span>}
        <Button type="button" variant="ghost" disabled={!dirty || pending} onClick={() => setForm(values)}>
          Discard
        </Button>
        <Button type="submit" disabled={!dirty || pending}>
          {pending && <Spinner />} Save changes
        </Button>
      </div>
    </form>
  )
}

function ListField({ id, label, hint, value, onChange }: { id: string; label: string; hint?: string; value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('')
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <ul className="space-y-1.5">
        {value.map((item, i) => (
          <li key={i} className="flex items-center gap-2">
            <input className="input h-10" value={item} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`${label} ${i + 1}`} />
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600" aria-label={`Remove ${item}`}>
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          id={id}
          className="input h-10"
          value={draft}
          placeholder="Add another"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (draft.trim()) {
                onChange([...value, draft.trim()])
                setDraft('')
              }
            }
          }}
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            if (draft.trim()) {
              onChange([...value, draft.trim()])
              setDraft('')
            }
          }}
        >
          <Plus className="size-4" />
        </Button>
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

function ProviderField({ value, onChange, status }: { value: string; onChange: (v: string) => void; status: Record<'zoom' | 'google_meet', { ok: boolean; reason?: string }> }) {
  const opts = [
    { v: 'none', title: 'Add links myself', body: 'Interviews are booked without a link. Add one per time slot or per interview.' },
    { v: 'static', title: 'One fixed link', body: 'The same meeting room for every interview.' },
    { v: 'zoom', title: 'Zoom', body: 'A new Zoom meeting is created for each booking.' },
    { v: 'google_meet', title: 'Google Meet', body: 'A Google Calendar event with a Meet link is created for each booking.' },
  ]
  return (
    <fieldset>
      <legend className="label">Meeting links</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {opts.map((o) => {
          const st = o.v === 'zoom' || o.v === 'google_meet' ? status[o.v] : null
          return (
            <label key={o.v} className={cx('flex cursor-pointer gap-3 rounded-xl border p-3.5 transition-colors', value === o.v ? 'border-brand-400 bg-brand-50/60 ring-1 ring-brand-400' : 'border-line hover:border-slate-300')}>
              <input type="radio" name="provider" value={o.v} checked={value === o.v} onChange={() => onChange(o.v)} className="mt-1 size-4 accent-brand-600" />
              <span className="text-sm">
                <span className="font-semibold">{o.title}</span>
                <span className="mt-0.5 block text-muted">{o.body}</span>
                {st && (
                  <span className={cx('mt-1.5 flex items-center gap-1 text-xs font-medium', st.ok ? 'text-emerald-700' : 'text-amber-800')}>
                    {st.ok ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
                    {st.ok ? 'Credentials set on the server' : `${st.reason}. Bookings will have no link until this is set.`}
                  </span>
                )}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
