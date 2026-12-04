'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Check, CircleCheck, Download, Lock, Smartphone, Star, Unlock } from 'lucide-react'
import { cx } from '@/components/ui'
import { withBase } from '@/lib/base-path'
import { PhoneFrame, Screenshot, prefersReducedMotion, useInView } from './shared'
import s from './cleaner.module.css'

const STEPS = [
  { icon: Download, title: 'Download the Cleanse app', text: 'Free on iOS and Android — takes 30 seconds.' },
  { icon: Smartphone, title: 'Tap "Become a Cleaner"', text: 'Open the app and tap the "Become a Cleaner" button at the bottom of the home screen.' },
  { icon: CircleCheck, title: 'Complete your 2-min application', text: 'Quick and simple — no resume needed.' },
  { icon: BookOpen, title: 'Complete training & start earning', text: 'Short video modules walk you through everything, then start accepting jobs.' },
  { icon: Star, title: 'Level up & unlock higher-paying jobs', text: 'Build your track record and unlock premium services with better pay.' },
]

/**
 * The five steps beside a phone that acts each one out. Wide screens: the phone stays put while the steps scroll
 * past, and the step in the middle of the screen is the one shown. Phones: the steps play in turn while the
 * section is on screen, until the visitor taps one.
 */
export function HowItWorks() {
  const [active, setActive] = useState(0)
  const [wide, setWide] = useState(false)
  const [chosen, setChosen] = useState(false)
  const stepRefs = useRef<(HTMLLIElement | null)[]>([])
  const [sectionRef, inView] = useInView<HTMLDivElement>()

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const update = () => setWide(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!wide) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i))
      },
      { rootMargin: '-48% 0px -48% 0px' },
    )
    stepRefs.current.forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [wide])

  useEffect(() => {
    if (wide || !inView || chosen || prefersReducedMotion()) return
    const t = window.setInterval(() => setActive((a) => (a + 1) % STEPS.length), 3800)
    return () => window.clearInterval(t)
  }, [wide, inView, chosen])

  function choose(i: number) {
    setActive(i)
    setChosen(true)
    if (wide) stepRefs.current[i]?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })
  }

  return (
    <div ref={sectionRef} className="mt-12 grid gap-10 lg:mt-4 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
      <div>
        <div className="flex flex-col items-center lg:sticky lg:top-[max(1.5rem,calc(50vh-320px))]">
          <div className="relative">
            <div className="absolute -inset-10 rounded-[60px] bg-gradient-to-br from-brand-400/25 to-cyan-glow/15 blur-3xl" aria-hidden />
            <PhoneFrame>
              <Screen on={active === 0}>
                <DownloadScreen on={active === 0} />
              </Screen>
              <Screen on={active === 1}>
                <BecomeScreen on={active === 1} />
              </Screen>
              <Screen on={active === 2}>
                <ApplyScreen on={active === 2} />
              </Screen>
              <Screen on={active === 3}>
                <TrainingScreen on={active === 3} />
              </Screen>
              <Screen on={active === 4}>
                <UnlockScreen on={active === 4} />
              </Screen>
            </PhoneFrame>
          </div>
          <div className="mt-6 flex items-center gap-2" aria-hidden>
            {STEPS.map((_, i) => (
              <span key={i} className={cx('h-1.5 rounded-full transition-all duration-300', i === active ? 'w-6 bg-brand-600' : 'w-1.5 bg-slate-300')} />
            ))}
          </div>
        </div>
      </div>

      <ol className="space-y-3 lg:space-y-0 lg:py-[18vh]">
        {STEPS.map((st, i) => {
          const on = i === active
          return (
            <li
              key={st.title}
              data-i={i}
              ref={(el) => {
                stepRefs.current[i] = el
              }}
              className="lg:flex lg:min-h-[40vh] lg:items-center"
            >
              <button
                type="button"
                onClick={() => choose(i)}
                aria-current={on ? 'step' : undefined}
                className={cx(
                  'group flex w-full gap-4 rounded-2xl border p-5 text-left transition-[background-color,border-color,box-shadow,opacity,transform] duration-300 active:scale-[0.99] sm:p-6',
                  on ? 'border-brand-200 bg-white shadow-[var(--shadow-lift)]' : 'border-line bg-white/70 hover:border-slate-300 lg:opacity-55 lg:hover:opacity-80',
                )}
              >
                <span
                  className={cx(
                    'grid size-12 shrink-0 place-items-center rounded-xl text-sm font-extrabold tabular-nums transition-colors duration-300',
                    on ? 'bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_8px_20px_-8px_rgb(20_116_196/0.8)]' : 'bg-navy-900 text-brand-300',
                  )}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-[17px] font-bold">
                    <st.icon className={cx('size-4 shrink-0 transition-colors', on ? 'text-brand-600' : 'text-brand-500')} aria-hidden /> {st.title}
                  </span>
                  <span className="mt-1 block text-[15px] leading-relaxed text-muted">{st.text}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Screen({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div className={cx('absolute inset-0', s.screen, !on && s.screenOff)} aria-hidden={!on}>
      {children}
    </div>
  )
}

const DARK = 'absolute inset-0 flex flex-col bg-[#0b0b0f] text-white'

function DownloadScreen({ on }: { on: boolean }) {
  return (
    <div className={cx(DARK, 'items-center justify-center px-6 text-center')}>
      <span className="grid size-20 place-items-center rounded-[22px] bg-white shadow-[0_12px_40px_-10px_rgb(34_195_238/0.7)]">
        <img src={withBase('/brand/cleanse-mark.png')} alt="" width={56} height={56} className="size-14" />
      </span>
      <div className="mt-5 text-2xl font-bold">Cleanse</div>
      <div className="mt-1 text-xs text-white/55">Professional Cleaning at Your Fingertips</div>
      <div className="relative mt-8 h-9 w-24">
        {on ? (
          <>
            <span className={cx('absolute inset-0 grid place-items-center rounded-full bg-brand-500 text-sm font-bold', s.getLabel)}>GET</span>
            <span
              className={cx('absolute top-1/2 left-1/2 size-8 -translate-x-1/2 -translate-y-1/2 rounded-full', s.getRing)}
              style={{
                background: 'conic-gradient(#42a8f1 var(--p), rgb(255 255 255 / 0.15) 0)',
                mask: 'radial-gradient(circle, transparent 52%, black 55%)',
                WebkitMask: 'radial-gradient(circle, transparent 52%, black 55%)',
              }}
            />
            <span className={cx('absolute inset-0 grid place-items-center rounded-full bg-white/15 text-sm font-bold', s.openLabel)}>OPEN</span>
          </>
        ) : (
          <span className="absolute inset-0 grid place-items-center rounded-full bg-white/15 text-sm font-bold">OPEN</span>
        )}
      </div>
      <div className="mt-6 text-[11px] text-white/45">Free · iOS &amp; Android</div>
    </div>
  )
}

function BecomeScreen({ on }: { on: boolean }) {
  return (
    <>
      <Screenshot src="/cleaner/app-become-a-cleaner.webp" alt='Cleanse app home screen with the "Become a cleaner" button' />
      {on && (
        <>
          <span className={cx('absolute top-[calc(86%-40px)] left-1/2 size-20 rounded-full ring-2 ring-cyan-glow', s.ripple)} aria-hidden />
          <span className={cx('absolute top-[calc(86%-18px)] left-1/2 size-9 rounded-full bg-white/35 ring-2 ring-white backdrop-blur-[1px]', s.tap)} aria-hidden />
        </>
      )}
    </>
  )
}

function ApplyScreen({ on }: { on: boolean }) {
  const [left, setLeft] = useState(120)
  useEffect(() => {
    if (!on) return
    if (prefersReducedMotion()) {
      setLeft(0)
      return
    }
    setLeft(120)
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 2400)
      setLeft(Math.round(120 * (1 - t)))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [on])
  const done = on && left === 0
  return (
    <div className={cx(DARK, 'px-5 pt-14')}>
      <div className="text-[11px] font-semibold tracking-[0.14em] text-brand-300 uppercase">Become a Cleaner</div>
      <div className="mt-1 text-xl font-bold">Your application</div>
      <div className="mt-7 grid place-items-center">
        <div className="relative grid size-28 place-items-center">
          <span
            className={cx('absolute inset-0 rounded-full', on && s.timerRing)}
            style={{
              background: `conic-gradient(${done ? '#34d399' : '#42a8f1'} var(--p), rgb(255 255 255 / 0.1) 0)`,
              mask: 'radial-gradient(circle, transparent 60%, black 62%)',
              WebkitMask: 'radial-gradient(circle, transparent 60%, black 62%)',
            }}
          />
          {done ? (
            <span className={cx('grid size-12 place-items-center rounded-full bg-emerald-400 text-navy-950', s.checkPop)}>
              <Check className="size-6" strokeWidth={3} />
            </span>
          ) : (
            <span className="text-2xl font-extrabold tabular-nums">
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
            </span>
          )}
        </div>
        <div className="mt-2 text-xs text-white/50">{done ? 'Sent' : 'About 2 minutes'}</div>
      </div>
      <div className="mt-7 space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 rounded-xl bg-white/[0.06] p-3">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
              <span className={cx('block h-full origin-left rounded-full bg-brand-400', on && s.fillRow)} style={{ width: `${[78, 62, 88][i]}%`, animationDelay: `${[150, 650, 1150][i]}ms` }} />
            </span>
            {on ? (
              <span className={cx('grid size-5 place-items-center rounded-full bg-emerald-400 text-navy-950', s.checkPop)} style={{ animationDelay: `${[650, 1150, 1650][i]}ms` }}>
                <Check className="size-3" strokeWidth={3.5} />
              </span>
            ) : (
              <span className="size-5 rounded-full bg-white/10" />
            )}
          </div>
        ))}
      </div>
      <div className="mt-auto mb-8 inline-flex items-center gap-1.5 self-center rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-white/80">
        <Check className="size-3.5 text-emerald-400" /> No resume needed
      </div>
    </div>
  )
}

function TrainingScreen({ on }: { on: boolean }) {
  return (
    <>
      <Screenshot src="/cleaner/app-training.webp" alt="Cleanse app training modules screen" />
      {on && (
        <div className={cx('absolute inset-x-3 bottom-5 flex items-center gap-2.5 rounded-2xl bg-white p-3 text-navy-950 shadow-xl', s.toastUp)}>
          <span className="grid size-8 place-items-center rounded-full bg-emerald-500 text-white">
            <Check className="size-4" strokeWidth={3} />
          </span>
          <span className="text-[13px] leading-tight">
            <span className="block font-bold">Module complete</span>
            <span className="text-slate-500">Ready to accept jobs</span>
          </span>
        </div>
      )}
    </>
  )
}

function UnlockScreen({ on }: { on: boolean }) {
  return (
    <div className={cx(DARK, 'items-center justify-center bg-[radial-gradient(circle_at_50%_32%,#0d3b30,#0b0b0f_62%)] px-6 text-center')}>
      <span className={cx('grid size-20 place-items-center rounded-full bg-emerald-400/15 text-emerald-300', on && s.unlockGlow)}>
        {on ? (
          <Unlock className={cx('size-9', s.checkPop)} style={{ animationDelay: '250ms' }} />
        ) : (
          <Lock className="size-9" />
        )}
      </span>
      <div className="mt-5 text-xs font-semibold tracking-[0.14em] text-emerald-300 uppercase">Unlocked</div>
      <div className="mt-1 text-2xl font-bold">Deep Clean</div>
      <div className="mt-2 rounded-full bg-emerald-400/15 px-3 py-1 text-sm font-bold text-emerald-300 tabular-nums">$23–$24/hr</div>
      <ul className="mt-7 w-full space-y-2 text-left text-[13px]">
        {['Deep Clean module', '5 jobs completed'].map((t, i) => (
          <li key={t} className="flex items-center gap-2.5 rounded-xl bg-white/[0.06] px-3 py-2.5">
            <span className={cx('grid size-5 place-items-center rounded-full bg-emerald-400 text-navy-950', on && s.checkPop)} style={{ animationDelay: `${400 + i * 180}ms` }}>
              <Check className="size-3" strokeWidth={3.5} />
            </span>
            {t}
          </li>
        ))}
      </ul>
    </div>
  )
}
