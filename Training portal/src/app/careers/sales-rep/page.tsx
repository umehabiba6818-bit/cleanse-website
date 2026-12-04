import type { Metadata } from 'next'
import Link from 'next/link'
import {
  ArrowRight,
  Clock,
  DollarSign,
  MapPin,
  MessageSquareText,
  Phone,
  Smartphone,
  Video,
  GraduationCap,
  ClipboardCheck,
  CalendarCheck,
  FileText,
  Laptop,
  CheckCircle2,
} from 'lucide-react'
import { PublicFooter, PublicHeader } from '@/components/public-shell'
import { LinkButton } from '@/components/ui'
import { getSettings } from '@/lib/settings'
import { activeModules } from '@/lib/training'
import { fmtLength } from '@/lib/format'

export const metadata: Metadata = {
  title: 'Sales Representative',
  description: "Join Cleanse Co as a sales representative in the GTA. Be the main point of contact for customers and cleaners during your shift.",
}

export default async function JobPage() {
  const s = await getSettings()
  const modules = await activeModules()
  const minLen = Number(s.intro_min_seconds)
  const maxLen = Number(s.intro_max_seconds)
  const introLength = minLen > 0 ? `between ${fmtLength(minLen)} and ${fmtLength(maxLen)}` : `of up to ${fmtLength(maxLen)}`
  const facts = [
    { icon: MapPin, label: 'Location', value: s.job_location },
    s.job_pay_range ? { icon: DollarSign, label: 'Pay', value: s.job_pay_range } : null,
    s.job_hours ? { icon: Clock, label: 'Hours', value: s.job_hours } : null,
  ].filter(Boolean) as { icon: typeof MapPin; label: string; value: string }[]

  const steps = [
    {
      icon: FileText,
      title: 'Apply',
      text: `Fill in a short form and record a video intro ${introLength} with your camera, right in your browser. It takes under 10 minutes.`,
    },
    {
      icon: GraduationCap,
      title: 'Train',
      text: `If you're a fit, you'll get access to ${modules.length || 'our'} short video training modules on the Cleanse Co app and processes. Work through them at your own pace.`,
    },
    {
      icon: ClipboardCheck,
      title: 'Test',
      text: 'Take a short quiz and answer a few realistic customer and cleaner scenarios by recording or typing your reply.',
    },
    {
      icon: CalendarCheck,
      title: 'Interview',
      text: "Pass, and you'll pick your own video interview time. No back-and-forth emails.",
    },
  ]

  return (
    <div className="bg-white">
      {/* Hero */}
      <div className="hero-bg relative overflow-hidden">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <PublicHeader dark />
        <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pt-8 pb-20 sm:px-8 sm:pt-14 lg:min-h-[calc(100dvh-72px)] lg:grid-cols-[1.05fr_0.95fr] lg:pt-4 lg:pb-24">
          <div className="animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[13px] font-medium text-brand-200 backdrop-blur">
              <span className="size-1.5 animate-pulse-dot rounded-full bg-cyan-glow" /> Now hiring in the {s.job_location.replace(/\s*\(.*\)\s*/, '') || 'GTA'}
            </div>
            <h1 className="mt-5 text-[40px] leading-[1.05] font-extrabold text-white sm:text-6xl">
              {s.job_title}
              <span className="mt-2 block bg-gradient-to-r from-brand-300 to-cyan-glow bg-clip-text text-[26px] leading-tight font-bold text-transparent sm:text-4xl">
                at Cleanse Co
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/75">{s.job_intro}</p>
            <ul className="mt-6 flex flex-wrap gap-2.5">
              {facts.map((f) => (
                <li key={f.label} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-2 text-sm text-white">
                  <f.icon className="size-4 text-brand-300" aria-hidden />
                  <span className="text-white/60">{f.label}</span>
                  <span className="font-semibold">{f.value}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <LinkButton href="/careers/sales-rep/apply" size="lg" className="group">
                Apply now <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </LinkButton>
              <Link
                href="#process"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-white/15 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-white/10"
              >
                See how hiring works
              </Link>
            </div>
            <p className="mt-4 text-sm text-white/50">No account needed to apply. Works on any phone or laptop.</p>
          </div>

          {/* Shift inbox: what the role handles */}
          <div className="relative animate-fade-up [animation-delay:120ms]" aria-label="Example of the messages a sales rep handles during a shift">
            <div className="absolute -inset-6 rounded-[32px] bg-gradient-to-br from-brand-500/25 to-cyan-glow/10 blur-2xl" aria-hidden />
            <div className="relative rounded-[22px] border border-white/10 bg-navy-900/80 p-2 shadow-[var(--shadow-glow)] backdrop-blur">
              <div className="flex items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-3">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                  <span className="relative flex size-2.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" />
                  </span>
                  Your shift inbox
                </div>
                <span className="text-xs text-white/50">On shift</span>
              </div>
              <ul className="mt-2 space-y-2">
                {[
                  { icon: Phone, channel: 'Phone call', who: 'Customer', text: 'My cleaner is 45 minutes late.', tone: 'from-red-400/20 text-red-200' },
                  { icon: MessageSquareText, channel: 'Text', who: 'Customer', text: 'Can I book a deep clean for this Saturday?', tone: 'from-brand-400/20 text-brand-200' },
                  { icon: Smartphone, channel: 'In-app message', who: 'Cleaner', text: "I can't make tomorrow's 9 am job.", tone: 'from-amber-400/20 text-amber-200' },
                ].map((m, i) => (
                  <li
                    key={i}
                    className="group flex items-start gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/15 hover:bg-white/[0.06]"
                  >
                    <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br to-transparent ${m.tone}`}>
                      <m.icon className="size-[18px]" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-white/50">
                        <span className="font-semibold text-white/80">{m.channel}</span>· {m.who}
                      </div>
                      <p className="mt-1 text-[15px] text-white">{m.text}</p>
                    </div>
                    <span className="mt-1 hidden rounded-lg bg-brand-500/90 px-2.5 py-1 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 sm:inline">
                      Reply
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* The role */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <div className="eyebrow">The role</div>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">What a sales rep shift looks like</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">{s.job_shift_description}</p>
            {s.job_extra_details && <p className="mt-4 leading-relaxed whitespace-pre-line text-muted">{s.job_extra_details}</p>}
            {facts.length > 1 && (
              <dl className="mt-8 grid gap-3 sm:grid-cols-2">
                {facts.map((f) => (
                  <div key={f.label} className="rounded-2xl border border-line bg-canvas p-4">
                    <dt className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
                      <f.icon className="size-3.5" aria-hidden /> {f.label}
                    </dt>
                    <dd className="mt-1 font-semibold">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className="card overflow-hidden">
            <div className="border-b border-line bg-gradient-to-r from-brand-50 to-white px-6 py-4">
              <h3 className="font-semibold">What you&apos;ll do</h3>
            </div>
            <ul className="divide-y divide-line">
              {s.job_responsibilities.map((r, i) => (
                <li key={i} className="flex gap-4 px-6 py-4">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand-500" aria-hidden />
                  <span className="leading-relaxed">{r}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Process */}
      <section id="process" className="scroll-mt-4 bg-canvas">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <div className="max-w-2xl">
            <div className="eyebrow">How hiring works</div>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Four steps from application to interview</h2>
            <p className="mt-4 text-lg text-muted">
              You&apos;ll see exactly where you are at every step in your candidate portal. We&apos;ll email you each time a new step opens.
            </p>
          </div>
          <ol className="relative mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((st, i) => (
              <li key={st.title} className="card group relative p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-navy-900 text-brand-300 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                    <st.icon className="size-5" aria-hidden />
                  </span>
                  <span className="text-4xl font-extrabold text-slate-100 tabular-nums">{i + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-bold">{st.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{st.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Prepare */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <div className="eyebrow">Before you apply</div>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Your intro video</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">
              Instead of a phone screen, you&apos;ll record a short video {introLength} with your camera, right on the application page. These questions stay
              on screen while you record, and you can watch it back and record again as many times as you like.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 text-sm">
              <span className="inline-flex items-center gap-2 rounded-xl bg-canvas px-3 py-2">
                <Laptop className="size-4 text-brand-600" aria-hidden /> Phone or laptop with a camera
              </span>
              <span className="inline-flex items-center gap-2 rounded-xl bg-canvas px-3 py-2">
                <Video className="size-4 text-brand-600" aria-hidden /> Recorded in your browser
              </span>
              <span className="inline-flex items-center gap-2 rounded-xl bg-canvas px-3 py-2">
                <Clock className="size-4 text-brand-600" aria-hidden /> Up to {fmtLength(maxLen)}
              </span>
            </div>
          </div>
          <div className="card p-6 sm:p-8">
            <div className="text-sm font-semibold text-muted">Questions you&apos;ll answer</div>
            <ol className="mt-4 space-y-3">
              {s.intro_prompts.map((p, i) => (
                <li key={p} className="flex items-start gap-3 rounded-xl border border-line p-4">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{i + 1}</span>
                  <span className="pt-0.5 font-medium">{p}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Close */}
      <section className="hero-bg relative overflow-hidden">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto flex max-w-6xl flex-col items-start gap-6 px-5 py-20 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-3xl font-bold text-white sm:text-4xl">Apply for the sales rep role</h2>
            <p className="mt-3 max-w-xl text-lg text-white/70">It takes under 10 minutes. You can check your status at any time after you apply.</p>
          </div>
          <LinkButton href="/careers/sales-rep/apply" size="lg" className="w-full sm:w-auto">
            Start your application <ArrowRight className="size-4" />
          </LinkButton>
        </div>
      </section>
      <PublicFooter />
    </div>
  )
}
