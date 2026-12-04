'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, Lock, Upload, X } from 'lucide-react'
import { Alert, Button, Field, cx } from '@/components/ui'
import { Spinner } from '@/components/client-ui'
import { type RecordingResult } from '@/components/recorder'
import { IntroStudio } from '@/components/intro-studio'
import { uploadFile, UploadFailed } from '@/lib/upload-client'
import { fmtLength } from '@/lib/format'
import { normalizePhone } from '@/lib/phone'
import { submitApplication } from './actions'

type Options = {
  prompts: string[]
  experience: string[]
  languages: string[]
  sources: string[]
  minSeconds: number
  maxSeconds: number
  maxBytes: number
}

const AVAILABILITY = [
  { value: 'mornings', label: 'Mornings' },
  { value: 'afternoons', label: 'Afternoons' },
  { value: 'evenings', label: 'Evenings' },
  { value: 'weekends', label: 'Weekends' },
] as const

const STEPS = ['About you', 'Availability', 'Résumé', 'Intro video', 'Review'] as const

/** What each field is called in the "Still needed" line under a step. */
const NEEDED: Record<string, string> = {
  fullName: 'full name',
  email: 'email',
  phone: 'phone',
  availability: 'shift times',
  experience: 'experience',
  languages: 'languages',
  source: 'how you heard about us',
  resume: 'résumé',
  linkedinUrl: 'a valid LinkedIn link',
  intro: 'intro video',
  consent: 'your consent',
}

type Form = {
  fullName: string
  email: string
  phone: string
  availability: string[]
  experience: string
  languages: string[]
  linkedinUrl: string
  source: string
  consent: boolean
}

const EMPTY: Form = { fullName: '', email: '', phone: '', availability: [], experience: '', languages: [], linkedinUrl: '', source: '', consent: false }
const DRAFT_KEY = 'cleanse-apply-draft-v1'
const MEDIA_KEY = 'cleanse-apply-media-v1'

export function ApplyForm({ options }: { options: Options }) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [intro, setIntro] = useState<RecordingResult | null>(null)
  const [resume, setResume] = useState<{ mediaId: string; uploadToken: string; name: string; size: number } | null>(null)
  const [resumeProgress, setResumeProgress] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const topRef = useRef<HTMLDivElement>(null)
  const resumeInput = useRef<HTMLInputElement>(null)

  // Restore a draft so a refresh doesn't lose progress (recordings stay in this tab only).
  useEffect(() => {
    try {
      const d = localStorage.getItem(DRAFT_KEY)
      // Only keep fields the form still has (older drafts may hold ones that were removed).
      if (d) setForm({ ...EMPTY, ...Object.fromEntries(Object.entries(JSON.parse(d)).filter(([k]) => k in EMPTY)), consent: false })
      const m = sessionStorage.getItem(MEDIA_KEY)
      if (m) {
        const parsed = JSON.parse(m)
        // The intro must be a video recorded on this page.
        if (parsed.intro?.mediaType === 'video' && parsed.intro?.source === 'recorded') setIntro(parsed.intro)
        if (parsed.resume) setResume(parsed.resume)
      }
    } catch {
      /* ignore */
    }
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (!loaded) return
    const { consent: _c, ...rest } = form
    void _c
    localStorage.setItem(DRAFT_KEY, JSON.stringify(rest))
  }, [form, loaded])
  useEffect(() => {
    if (!loaded) return
    sessionStorage.setItem(MEDIA_KEY, JSON.stringify({ intro, resume }))
  }, [intro, resume, loaded])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => {
      const n = { ...e }
      delete n[k]
      return n
    })
  }

  function validate(s: number): Record<string, string> {
    const e: Record<string, string> = {}
    if (s === 0) {
      if (form.fullName.trim().length < 2) e.fullName = 'Enter your full name.'
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = 'Enter a valid email address.'
      if (!normalizePhone(form.phone)) e.phone = 'Enter a valid phone number, like +1 416 555 0123.'
    }
    if (s === 1) {
      if (!form.availability.length) e.availability = 'Choose at least one shift time.'
      if (!form.experience) e.experience = 'Choose your experience.'
      if (!form.languages.length) e.languages = 'Choose at least one language.'
      if (!form.source) e.source = 'Tell us how you heard about us.'
    }
    if (s === 2) {
      if (!resume && resumeProgress === null) e.resume = 'Upload your résumé to continue.'
      if (form.linkedinUrl.trim()) {
        try {
          const u = new URL(form.linkedinUrl.trim())
          if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) e.linkedinUrl = 'Enter a LinkedIn profile link (linkedin.com/in/…).'
        } catch {
          e.linkedinUrl = 'Enter a full link, starting with https://'
        }
      }
      if (resumeProgress !== null) e.resume = 'Wait for your résumé to finish uploading.'
    }
    if (s === 3 && !intro) e.intro = 'Record your intro video to continue.'
    if (s === 4 && !form.consent) e.consent = 'Please confirm your consent to continue.'
    return e
  }

  // Continue (and Submit) stay locked until everything this step asks for is in. A click on the
  // locked button shows what's missing next to each field.
  const missing = Object.keys(validate(step)).map((k) => NEEDED[k] ?? k)
  const locked = missing.length > 0

  function go(next: number) {
    if (next > step) {
      const e = validate(step)
      if (Object.keys(e).length) {
        setErrors(e)
        return
      }
    }
    setStep(next)
    setFormError(null)
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  async function onResume(file: File | undefined) {
    if (!file) return
    const ext = (/\.([a-z0-9]+)$/i.exec(file.name)?.[1] || '').toLowerCase()
    if (!['pdf', 'doc', 'docx'].includes(ext)) {
      setErrors((e) => ({ ...e, resume: 'Please upload a PDF or Word document.' }))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrors((e) => ({ ...e, resume: 'Your résumé must be 5 MB or smaller.' }))
      return
    }
    setErrors((e) => {
      const n = { ...e }
      delete n.resume
      return n
    })
    setResumeProgress(0)
    try {
      const r = await uploadFile(file, { purpose: 'resume', filename: file.name, onProgress: setResumeProgress })
      setResume({ mediaId: r.mediaId, uploadToken: r.uploadToken!, name: file.name, size: file.size })
    } catch (err) {
      setErrors((e) => ({ ...e, resume: err instanceof UploadFailed ? err.message : 'Upload failed. Please try again.' }))
    } finally {
      setResumeProgress(null)
    }
  }

  async function submit() {
    const e = validate(4)
    if (Object.keys(e).length) {
      setErrors(e)
      return
    }
    if (!resume) {
      setStep(2)
      setErrors({ resume: 'Upload your résumé to continue.' })
      return
    }
    if (!intro?.uploadToken) {
      setStep(3)
      setErrors({ intro: 'Please record your intro again.' })
      return
    }
    setSubmitting(true)
    setFormError(null)
    try {
      const res = await submitApplication({
        ...form,
        consent: form.consent as true,
        availability: form.availability as ('mornings' | 'afternoons' | 'evenings' | 'weekends')[],
        intro: { mediaId: intro.mediaId, uploadToken: intro.uploadToken, mediaType: intro.mediaType, durationSec: intro.durationSec, source: intro.source },
        resume: { mediaId: resume.mediaId, uploadToken: resume.uploadToken },
      })
      if (res.ok) {
        localStorage.removeItem(DRAFT_KEY)
        sessionStorage.removeItem(MEDIA_KEY)
        sessionStorage.setItem('cleanse-applied-name', res.firstName)
        router.push('/sales-rep/apply/submitted')
        return
      }
      setFormError(res.error)
      if (res.fieldErrors) {
        setErrors(res.fieldErrors)
        const keys = Object.keys(res.fieldErrors)
        const stepFor = (k: string) =>
          ['fullName', 'email', 'phone'].includes(k) ? 0 : ['availability', 'experience', 'languages', 'source'].includes(k) ? 1 : ['resume', 'linkedinUrl'].includes(k) ? 2 : k === 'intro' ? 3 : 4
        const first = Math.min(...keys.map(stepFor))
        if (first < 4) setStep(first)
        if (keys.includes('intro')) setIntro(null)
        if (keys.includes('resume')) setResume(null)
      }
    } catch {
      setFormError('We could not reach the server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const summary = useMemo(
    () => [
      { label: 'Name', value: form.fullName },
      { label: 'Email', value: form.email },
      { label: 'Phone', value: form.phone },
      { label: 'Availability', value: form.availability.map((a) => AVAILABILITY.find((x) => x.value === a)?.label).join(', ') },
      { label: 'Experience', value: form.experience },
      { label: 'Languages', value: form.languages.join(', ') },
      { label: 'Heard about us', value: form.source },
      { label: 'Résumé', value: resume?.name },
      { label: 'LinkedIn', value: form.linkedinUrl },
      {
        label: 'Intro',
        value: intro ? `${intro.mediaType === 'video' ? 'Video' : 'Voice'} · ${Math.floor(intro.durationSec / 60)}:${String(Math.round(intro.durationSec % 60)).padStart(2, '0')}` : '',
      },
    ],
    [form, resume, intro],
  )

  return (
    <div ref={topRef} className="scroll-mt-6">
      {/* Stepper: done steps get a tick, the line fills as you go */}
      <ol className="mb-7 flex items-center" aria-label="Application steps">
        {STEPS.map((label, i) => (
          <li key={label} className={cx('flex items-center', i < STEPS.length - 1 && 'flex-1')} aria-current={i === step ? 'step' : undefined}>
            <span className="flex items-center gap-2.5">
              <span
                className={cx(
                  'grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums transition-[background-color,color,box-shadow] duration-300',
                  i < step
                    ? 'bg-brand-600 text-white'
                    : i === step
                      ? 'bg-white text-brand-700 shadow-[0_4px_12px_-4px_rgb(20_116_196/0.5)] ring-2 ring-brand-500'
                      : 'bg-white text-slate-400 ring-1 ring-line',
                )}
              >
                {i < step ? <Check className="size-4" strokeWidth={3} aria-label="Done" /> : i + 1}
              </span>
              <span className={cx('hidden text-sm font-semibold whitespace-nowrap md:block', i === step ? 'text-ink' : i < step ? 'text-ink/70' : 'text-muted')}>{label}</span>
            </span>
            {i < STEPS.length - 1 && (
              <span className="mx-2 h-0.5 flex-1 overflow-hidden rounded-full bg-slate-200 md:mx-3" aria-hidden>
                <span className={cx('block h-full bg-brand-500 transition-[width] duration-500 ease-out', i < step ? 'w-full' : 'w-0')} />
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="mb-2 text-sm font-medium text-muted md:hidden">
        Step {step + 1} of {STEPS.length} · <span className="text-ink">{STEPS[step]}</span>
      </div>

      <div className="card p-5 sm:p-8">
        {formError && (
          <Alert tone="error" className="mb-5">
            {formError}
          </Alert>
        )}

        {step === 0 && (
          <div key="s0" className="animate-fade-in space-y-5">
            <StepTitle title="About you" text="Your email becomes your login, so use one you check." />
            <Field label="Full name" htmlFor="fullName" required error={errors.fullName}>
              <input id="fullName" className="input" autoComplete="name" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Email" htmlFor="email" required error={errors.email}>
                <input id="email" type="email" inputMode="email" autoComplete="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} />
              </Field>
              <Field label="Phone" htmlFor="phone" required error={errors.phone} hint="Include your country code">
                <input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+1 416 555 0123"
                  maxLength={30}
                  className="input"
                  value={form.phone}
                  onChange={(e) => set('phone', e.target.value)}
                />
              </Field>
            </div>
          </div>
        )}

        {step === 1 && (
          <div key="s1" className="animate-fade-in space-y-6">
            <StepTitle title="Availability and experience" text="Pick every shift time you could work. Every question on this step is required." />
            <fieldset>
              <legend className="label">
                Shift availability <span className="text-brand-600">*</span>
              </legend>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {AVAILABILITY.map((a) => {
                  const on = form.availability.includes(a.value)
                  return (
                    <label
                      key={a.value}
                      className={cx(
                        'flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-semibold transition-all',
                        on ? 'border-brand-400 bg-brand-50 text-brand-800 ring-2 ring-brand-100' : 'border-line hover:border-slate-300',
                      )}
                    >
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={on}
                        onChange={() => set('availability', on ? form.availability.filter((x) => x !== a.value) : [...form.availability, a.value])}
                      />
                      {a.label}
                    </label>
                  )
                })}
              </div>
              {errors.availability && <p className="mt-1.5 text-[13px] font-medium text-red-600">{errors.availability}</p>}
            </fieldset>
            <Field label="Years in customer service, call centre or dispatch" htmlFor="experience" required error={errors.experience}>
              <select id="experience" className="input" value={form.experience} onChange={(e) => set('experience', e.target.value)}>
                <option value="">Choose…</option>
                {options.experience.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <fieldset>
              <legend className="label">
                Languages spoken <span className="text-brand-600">*</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {options.languages.map((l) => {
                  const on = form.languages.includes(l)
                  return (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set('languages', on ? form.languages.filter((x) => x !== l) : [...form.languages, l])}
                      className={cx(
                        'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-all',
                        on ? 'border-brand-500 bg-brand-600 text-white' : 'border-line bg-white hover:border-brand-300',
                      )}
                    >
                      {on && <Check className="size-3.5" />}
                      {l}
                    </button>
                  )
                })}
              </div>
              {errors.languages && <p className="mt-1.5 text-[13px] font-medium text-red-600">{errors.languages}</p>}
            </fieldset>
            <Field label="How did you hear about us?" htmlFor="source" required error={errors.source}>
              <select id="source" className="input" value={form.source} onChange={(e) => set('source', e.target.value)}>
                <option value="">Choose…</option>
                {options.sources.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {step === 2 && (
          <div key="s2" className="animate-fade-in space-y-6">
            <StepTitle title="Résumé and LinkedIn" text="Your résumé is required. Add your LinkedIn profile too if you have one." />
            <div>
              <div className="label">
                Résumé <span className="text-brand-600">*</span>
              </div>
              {resume ? (
                <div className="flex items-center gap-3 rounded-xl border border-line bg-canvas p-3.5">
                  <span className="grid size-10 place-items-center rounded-lg bg-white text-brand-600 ring-1 ring-line">
                    <FileText className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{resume.name}</div>
                    <div className="text-xs text-muted">{(resume.size / 1024).toFixed(0)} KB · uploaded</div>
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setResume(null)} aria-label="Remove résumé">
                    <X className="size-4" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => resumeInput.current?.click()}
                  disabled={resumeProgress !== null}
                  className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-canvas/60 px-4 py-8 text-center transition-colors hover:border-brand-400 hover:bg-brand-50/50"
                >
                  {resumeProgress !== null ? (
                    <>
                      <Spinner className="size-5 text-brand-600" />
                      <span className="text-sm font-medium">Uploading… {Math.round(resumeProgress * 100)}%</span>
                    </>
                  ) : (
                    <>
                      <Upload className="size-5 text-brand-600" />
                      <span className="text-sm font-semibold">Upload your résumé</span>
                      <span className="text-xs text-muted">PDF or DOC, up to 5 MB</span>
                    </>
                  )}
                </button>
              )}
              <input
                ref={resumeInput}
                type="file"
                className="sr-only"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  void onResume(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              {errors.resume && <p className="mt-1.5 text-[13px] font-medium text-red-600">{errors.resume}</p>}
            </div>
            <Field label="LinkedIn URL" htmlFor="linkedin" error={errors.linkedinUrl}>
              <input
                id="linkedin"
                type="url"
                inputMode="url"
                placeholder="https://www.linkedin.com/in/your-name"
                className="input"
                value={form.linkedinUrl}
                onChange={(e) => set('linkedinUrl', e.target.value)}
              />
            </Field>
          </div>
        )}

        {step === 3 && (
          <div key="s3" className="animate-fade-in space-y-5">
            <StepTitle
              title="Your video introduction"
              text={`Record one video ${options.minSeconds > 0 ? `of ${fmtLength(options.minSeconds)} to ${fmtLength(options.maxSeconds)}` : `of up to ${fmtLength(options.maxSeconds)}`} with your camera, right here. Recording stops on its own at the limit, and you can watch it back before you continue.`}
            />
            <IntroStudio
              minSeconds={options.minSeconds}
              maxSeconds={options.maxSeconds}
              maxBytes={options.maxBytes}
              prompts={options.prompts}
              initial={intro}
              onChange={(r) => {
                setIntro(r)
                if (r)
                  setErrors((e) => {
                    const n = { ...e }
                    delete n.intro
                    return n
                  })
              }}
            />
            {errors.intro && <p className="text-[13px] font-medium text-red-600">{errors.intro}</p>}
          </div>
        )}

        {step === 4 && (
          <div key="s4" className="animate-fade-in space-y-6">
            <StepTitle title="Review and submit" text="Check your details. You can go back to change anything." />
            <dl className="divide-y divide-line rounded-xl border border-line">
              {summary.map((row) => (
                <div key={row.label} className="grid grid-cols-[120px_1fr] gap-3 px-4 py-2.5 text-sm sm:grid-cols-[160px_1fr]">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="min-w-0 font-medium break-words">{row.value || <span className="font-normal text-slate-400">–</span>}</dd>
                </div>
              ))}
            </dl>
            <label className={cx('flex gap-3 rounded-xl border p-4 text-sm leading-relaxed', errors.consent ? 'border-red-300 bg-red-50/50' : 'border-line bg-canvas/60')}>
              <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} />
              <span>
                I consent to Cleanse Co collecting and using the information and recordings I provide to assess my application, as described in the{' '}
                <Link href="/privacy" target="_blank" className="font-semibold text-brand-700 underline">
                  privacy notice
                </Link>
                .
              </span>
            </label>
            {errors.consent && <p className="-mt-3 text-[13px] font-medium text-red-600">{errors.consent}</p>}
          </div>
        )}

        <div className="mt-8 border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            {step > 0 ? (
              <Button type="button" variant="ghost" onClick={() => go(step - 1)} disabled={submitting}>
                <ArrowLeft className="size-4" /> Back
              </Button>
            ) : (
              <span />
            )}
            <div className="flex min-w-0 items-center gap-4">
              <StepStatus missing={missing} className="hidden text-right sm:flex" />
              {step < 4 ? (
                <Button type="button" onClick={() => go(step + 1)} size="lg" variant={locked ? 'locked' : 'primary'} aria-disabled={locked || undefined}>
                  {locked && <Lock className="size-4" aria-hidden />}
                  Continue <ArrowRight className="size-4" aria-hidden />
                </Button>
              ) : (
                <Button type="button" onClick={submit} size="lg" variant={locked && !submitting ? 'locked' : 'primary'} aria-disabled={locked || undefined} disabled={submitting}>
                  {submitting ? <Spinner /> : locked ? <Lock className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
                  {submitting ? 'Submitting…' : 'Submit application'}
                </Button>
              )}
            </div>
          </div>
          <StepStatus missing={missing} className="mt-3 justify-end sm:hidden" />
        </div>
      </div>
    </div>
  )
}

/** Under each step: what's still missing (Continue is locked), or that the step is complete. */
function StepStatus({ missing, className }: { missing: string[]; className?: string }) {
  if (!missing.length) {
    return (
      <p className={cx('flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700', className)}>
        <CheckCircle2 className="size-4 shrink-0" aria-hidden /> All set
      </p>
    )
  }
  return (
    <p className={cx('flex items-center gap-1.5 text-[13px] text-muted', className)}>
      <Lock className="size-3.5 shrink-0" aria-hidden />
      <span>Still needed: {new Intl.ListFormat('en', { type: 'conjunction' }).format(missing)}</span>
    </p>
  )
}

function StepTitle({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-1 text-[15px] text-muted">{text}</p>
    </div>
  )
}
