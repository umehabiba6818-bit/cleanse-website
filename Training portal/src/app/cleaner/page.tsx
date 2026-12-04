import type { Metadata } from 'next'
import { ArrowRight, Sparkles, TrendingUp } from 'lucide-react'
import { PublicFooter, PublicHeader } from '@/components/public-shell'
import { Bubbles } from './bubbles'
import { EarningsCalculator } from './earnings-calculator'
import { GrowthSim } from './growth-sim'
import { HeroWindow } from './hero-window'
import { HowItWorks } from './how-it-works'
import { Reasons } from './reasons'
import { PhoneFrame, ScreenBadge, Screenshot } from './shared'
import { StoreButtons } from './store-buttons'

/*
 * Join as a cleaner: the same content as cleansecleaning.ca/join-as-cleaner (copied 2026-12-04), in the
 * Cleanse Careers look, made to be played with: a foggy window to wipe in the hero, a phone that acts out each
 * step, live demos on the reasons, an earnings calculator that fills a month of bills, a career path you can
 * fast-forward, and soap bubbles to pop at the end. Cleaners apply in the Cleanse app, so every call to action
 * is the app stores. The photo and app screenshots are the ones from that page, in public/cleaner/.
 */

export const metadata: Metadata = {
  title: 'Join as a cleaner',
  description: 'Earn $20–$30/hr on your own schedule. Download the Cleanse app, tap "Become a Cleaner", and complete your 2-minute application.',
}

const STATS = [
  { value: '200+', label: 'Cleaners earning' },
  { value: '$20–$30', label: 'Per hour' },
  { value: '7', label: 'Services to unlock' },
]

export default function CleanerPage() {
  return (
    <div className="bg-white">
      {/* Hero */}
      <div className="hero-bg relative overflow-hidden">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <div className="pointer-events-none absolute top-1/3 right-[-12%] size-[620px] rounded-full bg-brand-500/15 blur-[120px]" aria-hidden />
        <PublicHeader dark showApply={false} />
        <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pt-8 pb-20 sm:px-8 sm:pt-12 lg:min-h-[calc(100dvh-72px)] lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pt-2 lg:pb-16">
          <div className="animate-fade-up">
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
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
              {STATS.map((st) => (
                <div key={st.label} className="flex flex-col-reverse">
                  <dt className="mt-1 text-xs text-white/55">{st.label}</dt>
                  <dd className="text-2xl font-extrabold whitespace-nowrap text-white tabular-nums sm:text-[28px]">{st.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mx-auto w-full max-w-[460px] animate-fade-up [animation-delay:120ms]">
            <HeroWindow />
          </div>
        </section>
      </div>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-4 px-5 py-20 sm:px-8 sm:py-28">
        <div className="max-w-2xl">
          <div className="eyebrow">Getting started</div>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">How it works</h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">From download to first paycheck in just a few easy steps.</p>
        </div>
        <HowItWorks />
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
          <Reasons />
        </div>
      </section>

      {/* Earnings calculator */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid gap-12 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <div className="eyebrow">Your pay</div>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">See how much you could earn</h2>
            <p className="mt-4 text-lg text-muted">Drag the slider to match your ideal hours and see your estimated take-home pay.</p>
            <div className="mt-8">
              <EarningsCalculator />
            </div>
          </div>
          <div className="lg:pt-24">
            <div className="relative mx-auto w-fit lg:sticky lg:top-10">
              <div className="absolute -inset-10 rounded-[60px] bg-gradient-to-br from-brand-400/20 to-cyan-glow/10 blur-3xl" aria-hidden />
              <PhoneFrame>
                <Screenshot src="/cleaner/app-earnings.webp" alt="Cleanse app earnings screen" />
              </PhoneFrame>
              <ScreenBadge>Real earnings screen</ScreenBadge>
            </div>
          </div>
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
            <GrowthSim />
          </div>
          <div className="lg:pt-2">
            <div className="relative mx-auto w-fit lg:sticky lg:top-10">
              <PhoneFrame>
                <Screenshot src="/cleaner/app-training.webp" alt="Cleanse app training modules screen" />
              </PhoneFrame>
              <ScreenBadge>Real training screen</ScreenBadge>
            </div>
          </div>
        </div>
      </section>

      {/* Close. The text lets clicks through to the bubbles behind it; only the buttons take them. */}
      <section className="hero-bg relative overflow-hidden">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <Bubbles />
        <div className="pointer-events-none relative z-10 mx-auto flex max-w-3xl flex-col items-center px-5 py-24 text-center sm:px-8 sm:py-32">
          <h2 className="text-3xl font-bold text-white sm:text-5xl">Ready to start earning?</h2>
          <p className="mt-4 max-w-xl text-lg text-white/75">
            Download the Cleanse app, tap <strong className="font-semibold text-white">&quot;Become a Cleaner&quot;</strong>, and complete your 2-minute application today.
          </p>
          <StoreButtons light className="pointer-events-auto mt-8 justify-center" />
          <p className="mt-5 inline-flex items-center gap-1.5 text-sm text-white/60">
            <ArrowRight className="size-4" aria-hidden /> Then tap &quot;Become a Cleaner&quot; inside the app
          </p>
          <p className="mt-10 text-xs text-white/35" aria-hidden>
            Psst. The bubbles pop.
          </p>
        </div>
      </section>
      <PublicFooter />
    </div>
  )
}
