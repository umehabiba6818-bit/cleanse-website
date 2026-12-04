import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { ArrowRight, Bell, BookOpen, CheckCircle2, CircleCheck, Clock, DollarSign, Download, Lock, Smartphone, Sparkles, Star, TrendingUp, Unlock } from 'lucide-react'
import { PublicFooter, PublicHeader } from '@/components/public-shell'
import { cx } from '@/components/ui'
import { withBase } from '@/lib/base-path'
import { EarningsCalculator } from './earnings-calculator'

/*
 * Join as a cleaner: the same content as cleansecleaning.ca/join-as-cleaner (copied 2026-12-04), in the
 * Cleanse Careers look. Cleaners apply in the Cleanse app, so every call to action is the app stores.
 * The photo and app screenshots are the ones from that page, in public/cleaner/.
 */

export const metadata: Metadata = {
  title: 'Join as a cleaner',
  description: 'Earn $20–$30/hr on your own schedule. Download the Cleanse app, tap "Become a Cleaner", and complete your 2-minute application.',
}

const APP_STORE = 'https://apps.apple.com/ca/app/cleanse-co/id6759755289'
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.magiccleanco.services'

const STEPS = [
  { icon: Download, title: 'Download the Cleanse app', text: 'Free on iOS and Android — takes 30 seconds.' },
  { icon: Smartphone, title: 'Tap "Become a Cleaner"', text: 'Open the app and tap the "Become a Cleaner" button at the bottom of the home screen.' },
  { icon: CircleCheck, title: 'Complete your 2-min application', text: 'Quick and simple — no resume needed.' },
  { icon: BookOpen, title: 'Complete training & start earning', text: 'Short video modules walk you through everything, then start accepting jobs.' },
  { icon: Star, title: 'Level up & unlock higher-paying jobs', text: 'Build your track record and unlock premium services with better pay.' },
]

const REASONS = [
  { icon: DollarSign, title: 'Earn $20–$30/hr', text: "Competitive, transparent pay rates with no hidden deductions. Know exactly what you'll earn before you accept any job." },
  { icon: Clock, title: 'Work Your Schedule', text: "Set your own available hours with no minimums. Work 5 hours a week or 40 — you're always in control." },
  { icon: Bell, title: 'Instant Job Alerts', text: 'Mark yourself available and the app notifies you of nearby jobs automatically. No chasing work — it comes to you.' },
  { icon: TrendingUp, title: 'Grow Your Skills', text: 'Complete in-app training to unlock higher-paying premium services. Your effort directly translates to higher income.' },
]

const SERVICES = [
  { name: 'Regular Clean', pay: '$20–$23/hr', text: 'Residential regular cleans. Start earning immediately after training.', unlock: null },
  { name: 'Deep Clean', pay: '$23–$24/hr', text: 'Thorough, detailed cleaning of all surfaces, appliances, and hard-to-reach areas.', unlock: 'Complete Deep Clean module + 5 jobs' },
  { name: 'Deep Clean with Expertise in Stain Removal', pay: '$23–$26/hr', text: 'Advanced deep cleaning with specialist techniques for stubborn stains.', unlock: 'Complete Stain Removal module + 10 jobs' },
  { name: 'Carpet & Upholstery Steam Cleaning', pay: '$24–$27/hr', text: 'Steam-cleaning and shampooing using professional-grade equipment.', unlock: 'Complete Carpet module + 15 jobs' },
  { name: 'Post-Construction', pay: '$23–$26/hr', text: 'Specialized cleanup after renovations and construction work.', unlock: 'Complete Post-Con module + 20 jobs' },
  { name: 'Grout Cleaning/Restoration', pay: '$25–$30/hr', text: 'Deep cleaning and restoration of grout lines in kitchens, bathrooms, and tiled areas.', unlock: 'Complete Grout Restoration module + 20 jobs' },
  { name: 'Mattress Steam Cleaning', pay: '$24–$27/hr', text: 'Professional steam cleaning to sanitize and refresh mattresses.', unlock: 'Complete Mattress Care module + 15 jobs' },
]

export default function CleanerPage() {
  return (
    <div className="bg-white">
      {/* Hero */}
      <div className="hero-bg relative overflow-hidden">
        {/* The photo from the original page, turned navy by the luminosity blend so it sits in the Careers palette. */}
        <img
          src={withBase('/cleaner/hero-bg.webp')}
          alt=""
          width={1408}
          height={768}
          fetchPriority="high"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[72%_center] opacity-60 mix-blend-luminosity"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/80 via-45% to-navy-950/10" aria-hidden />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-navy-950/80 to-transparent" aria-hidden />
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <PublicHeader dark showApply={false} />
        <section className="relative mx-auto flex max-w-6xl items-center px-5 pt-8 pb-24 sm:px-8 sm:pt-14 lg:min-h-[calc(100dvh-72px)] lg:pt-4 lg:pb-24">
          <div className="max-w-2xl animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[13px] font-medium text-brand-200 backdrop-blur">
              <Sparkles className="size-3.5 text-cyan-glow" aria-hidden /> Join 200+ cleaners earning with Cleanse
            </div>
            <h1 className="mt-5 text-[40px] leading-[1.05] font-extrabold text-white sm:text-6xl">
              Earn <span className="bg-gradient-to-r from-brand-300 to-cyan-glow bg-clip-text whitespace-nowrap text-transparent">$20–$30/hr</span> on your own schedule
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/75">
              Professional cleaning work that fits your life. Set your own hours, get instant job alerts, and grow into higher-paying services — all through the Cleanse
              app.
            </p>
            <StoreButtons className="mt-8" />
            <p className="mt-4 text-sm text-white/50">Free download · Available on iOS &amp; Android</p>
          </div>
        </section>
      </div>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        {/* Phones: heading, steps, then the app screen. Wide screens: heading and app screen on the left, steps on the right. */}
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-x-16">
          <div>
            <div className="eyebrow">Getting started</div>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">How it works</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">From download to first paycheck in just a few easy steps.</p>
          </div>
          <ol className="relative space-y-3 lg:row-span-2">
            {STEPS.map((st, i) => (
              <li key={st.title} className="group relative flex gap-4 rounded-2xl border border-line bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy-900 text-sm font-extrabold text-brand-300 tabular-nums transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 font-bold">
                    <st.icon className="size-4 shrink-0 text-brand-500" aria-hidden /> {st.title}
                  </h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-muted">{st.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="relative mx-auto lg:col-start-1 lg:mx-0">
            <div className="absolute -inset-8 rounded-[48px] bg-gradient-to-br from-brand-500/20 to-cyan-glow/10 blur-3xl" aria-hidden />
            <Phone src="/cleaner/app-become-a-cleaner.webp" alt='Cleanse app home screen showing "Become a Cleaner" button' width={600} height={1264}>
              {/* Points at the "Become a cleaner" button near the bottom of the screenshot */}
              <span className="absolute bottom-[6.5%] left-1/2 h-9 w-[58%] -translate-x-1/2 animate-pulse rounded-full ring-2 ring-cyan-glow" aria-hidden />
              <span className="absolute right-[-14px] bottom-[14%] rounded-full bg-navy-900 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white shadow-lg ring-1 ring-white/10 sm:right-[-40px]">
                Tap &quot;Become a Cleaner&quot;
              </span>
            </Phone>
          </div>
        </div>
      </section>

      {/* Why cleaners choose Cleanse */}
      <section className="bg-canvas">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <div className="max-w-2xl">
            <div className="eyebrow">Why Cleanse</div>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">
              Why cleaners choose <span className="text-brand-600">Cleanse</span>
            </h2>
            <p className="mt-4 text-lg text-muted">Everything you need to build a reliable income stream on your terms.</p>
          </div>
          <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {REASONS.map((r) => (
              <li key={r.title} className="card group p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                <span className="grid size-11 place-items-center rounded-xl bg-navy-900 text-brand-300 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <r.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-bold">{r.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{r.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Earnings calculator */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <div className="eyebrow">Your pay</div>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">See how much you could earn</h2>
            <p className="mt-4 text-lg text-muted">Drag the slider to match your ideal hours and see your estimated take-home pay.</p>
            <div className="mt-8">
              <EarningsCalculator />
            </div>
          </div>
          <Phone src="/cleaner/app-earnings.webp" alt="Cleanse app earnings screen" width={600} height={1304} className="mx-auto">
            <ScreenBadge>Real earnings screen</ScreenBadge>
          </Phone>
        </div>
      </section>

      {/* Career growth path */}
      <section className="bg-canvas">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-[13px] font-semibold text-brand-700">
              <TrendingUp className="size-3.5" aria-hidden /> Career growth path
            </div>
            <h2 className="mt-4 text-3xl font-bold sm:text-4xl">
              Start earning. Level up. Unlock <span className="text-brand-600">more.</span>
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">
              Your income grows as you do. Complete short in-app training modules and build your job record to unlock higher-paying premium services. The app walks you
              through every step — progress bars, video lessons, and clear milestones so you always know what&apos;s next.
            </p>
            <ul className="mt-8 space-y-3">
              {SERVICES.map((sv) => {
                const open = !sv.unlock
                return (
                  <li
                    key={sv.name}
                    className={cx(
                      'flex gap-4 rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)] sm:p-5',
                      open ? 'border-emerald-200 bg-emerald-50/60' : 'border-line bg-white',
                    )}
                  >
                    <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', open ? 'bg-emerald-100 text-emerald-700' : 'bg-navy-900 text-brand-300')}>
                      {open ? <Unlock className="size-[18px]" aria-hidden /> : <Lock className="size-[18px]" aria-hidden />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h3 className="font-bold">{sv.name}</h3>
                        <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums', open ? 'bg-emerald-100 text-emerald-800' : 'bg-brand-50 text-brand-700')}>{sv.pay}</span>
                      </div>
                      <p className="mt-1 text-[15px] leading-relaxed text-muted">{sv.text}</p>
                      <p className={cx('mt-2 flex items-center gap-1.5 text-[13px] font-medium', open ? 'text-emerald-700' : 'text-slate-500')}>
                        {open ? <CheckCircle2 className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
                        {open ? 'Available on signup' : `Unlock: ${sv.unlock}`}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
          <div className="lg:pt-2">
            <div className="lg:sticky lg:top-10">
              <Phone src="/cleaner/app-training.webp" alt="Cleanse app training modules screen" width={600} height={1304} className="mx-auto">
                <ScreenBadge>Real training screen</ScreenBadge>
              </Phone>
            </div>
          </div>
        </div>
      </section>

      {/* Close */}
      <section className="hero-bg relative overflow-hidden">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-5 py-20 text-center sm:px-8 sm:py-24">
          <h2 className="text-3xl font-bold text-white sm:text-5xl">Ready to start earning?</h2>
          <p className="mt-4 max-w-xl text-lg text-white/75">
            Download the Cleanse app, tap <strong className="font-semibold text-white">&quot;Become a Cleaner&quot;</strong>, and complete your 2-minute application today.
          </p>
          <StoreButtons light className="mt-8 justify-center" />
          <p className="mt-5 inline-flex items-center gap-1.5 text-sm text-white/60">
            <ArrowRight className="size-4" aria-hidden /> Then tap &quot;Become a Cleaner&quot; inside the app
          </p>
        </div>
      </section>
      <PublicFooter />
    </div>
  )
}

/** An app screenshot in a phone frame. */
function Phone({
  src,
  alt,
  width,
  height,
  className,
  children,
}: {
  src: string
  alt: string
  width: number
  height: number
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={cx('relative w-[250px] sm:w-[280px]', className)}>
      <div className="rounded-[44px] bg-navy-950 p-2.5 shadow-[0_40px_80px_-24px_rgb(5_13_31/0.55)] ring-1 ring-white/15">
        <div className="relative overflow-hidden rounded-[35px] bg-black">
          <img src={withBase(src)} alt={alt} width={width} height={height} loading="lazy" className="block h-auto w-full" />
        </div>
      </div>
      {children}
    </div>
  )
}

function ScreenBadge({ children }: { children: ReactNode }) {
  return (
    <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-navy-900 px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-lg ring-1 ring-white/10">
      {children}
    </span>
  )
}

function StoreButtons({ light = false, className }: { light?: boolean; className?: string }) {
  const btn = cx(
    'inline-flex h-14 items-center gap-3 rounded-xl px-5 transition-[transform,background-color] duration-150 hover:-translate-y-0.5 active:scale-[0.97]',
    light ? 'bg-white text-navy-950 hover:bg-brand-50' : 'bg-black text-white ring-1 ring-white/25 hover:bg-navy-900',
  )
  return (
    <div className={cx('flex flex-wrap gap-3', className)}>
      <a className={btn} href={APP_STORE} target="_blank" rel="noopener noreferrer" aria-label="Download the Cleanse app on the App Store (opens in a new tab)">
        <svg viewBox="0 0 24 24" className="size-7 fill-current" aria-hidden>
          <path d="M16.37 12.63c.02 2.15 1.88 2.87 1.9 2.88-.02.05-.3 1.03-.98 2.04-.59.87-1.2 1.74-2.16 1.76-.94.02-1.24-.57-2.31-.57-1.06 0-1.4.55-2.28.59-.92.04-1.63-.94-2.22-1.8-1.2-1.75-2.12-4.95-.89-7.11.61-1.08 1.7-1.77 2.9-1.79.9-.02 1.74.63 2.3.63.55 0 1.58-.78 2.67-.67.46.02 1.75.19 2.58 1.42-.07.04-1.54.9-1.51 2.62M14.63 5.84c.49-.6.82-1.43.73-2.26-.71.03-1.57.47-2.08 1.06-.46.53-.86 1.38-.75 2.19.79.06 1.61-.4 2.1-.99" />
        </svg>
        <span className="text-left leading-tight">
          <span className={cx('block text-[11px] font-medium', light ? 'text-navy-950/60' : 'text-white/70')}>Download on the</span>
          <span className="block text-[17px] font-bold">App Store</span>
        </span>
      </a>
      <a className={btn} href={GOOGLE_PLAY} target="_blank" rel="noopener noreferrer" aria-label="Get the Cleanse app on Google Play (opens in a new tab)">
        <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden>
          <path d="M3.3 2.5a1.7 1.7 0 0 0-.3 1v17a1.7 1.7 0 0 0 .3 1L12 12 3.3 2.5zm1.1-.7 9 9 2.7-2.7L5.5 2a1.6 1.6 0 0 0-1.1-.2zm12.8 7.3L14 12l3.2 2.9 3.7-2.1c.9-.5.9-1.2 0-1.7l-3.7-2zm-1.1 6.7-2.7-2.7-9 9a1.6 1.6 0 0 0 1.1-.2l10.6-6.1z" />
        </svg>
        <span className="text-left leading-tight">
          <span className={cx('block text-[11px] font-medium', light ? 'text-navy-950/60' : 'text-white/70')}>Get it on</span>
          <span className="block text-[17px] font-bold">Google Play</span>
        </span>
      </a>
    </div>
  )
}
