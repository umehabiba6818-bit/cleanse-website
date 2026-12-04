'use client'

import { useState } from 'react'
import { Bell, Clock, DollarSign, TrendingUp } from 'lucide-react'
import { cx } from '@/components/ui'
import { Reveal } from './shared'
import s from './cleaner.module.css'

const REASONS = [
  { icon: DollarSign, title: 'Earn $20–$30/hr', text: "Competitive, transparent pay rates with no hidden deductions. Know exactly what you'll earn before you accept any job." },
  { icon: Clock, title: 'Work Your Schedule', text: "Set your own available hours with no minimums. Work 5 hours a week or 40 — you're always in control." },
  { icon: Bell, title: 'Instant Job Alerts', text: 'Mark yourself available and the app notifies you of nearby jobs automatically. No chasing work — it comes to you.' },
  { icon: TrendingUp, title: 'Grow Your Skills', text: 'Complete in-app training to unlock higher-paying premium services. Your effort directly translates to higher income.' },
]

/** The four reasons, each with a small live demo on top. Hovering a card replays its loop from the start. */
export function Reasons() {
  return (
    <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {REASONS.map((r, i) => (
        <Reveal as="li" key={r.title} delay={[0, 70, 130, 180][i]} className="h-full">
          <ReasonCard reason={r} index={i} />
        </Reveal>
      ))}
    </ul>
  )
}

function ReasonCard({ reason, index }: { reason: (typeof REASONS)[number]; index: number }) {
  const [replay, setReplay] = useState(0)
  return (
    <div
      className="card group flex h-full flex-col overflow-hidden transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]"
      onMouseEnter={() => index !== 1 && setReplay((n) => n + 1)}
    >
      <div className="hero-bg relative h-36 overflow-hidden">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        {index === 0 && <EarnDemo key={replay} />}
        {index === 1 && <ScheduleDemo />}
        {index === 2 && <AlertDemo key={replay} />}
        {index === 3 && <SkillsDemo key={replay} />}
      </div>
      <div className="flex-1 p-6">
        <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
          <reason.icon className="size-5" aria-hidden />
        </span>
        <h3 className="mt-4 text-lg font-bold">{reason.title}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{reason.text}</p>
      </div>
    </div>
  )
}

function EarnDemo() {
  return (
    <div className="absolute inset-0" aria-hidden>
      <div className="absolute top-4 left-5 text-white">
        <div className="text-[11px] font-semibold tracking-[0.12em] text-brand-300 uppercase">Per hour</div>
        <div className="text-xl font-extrabold">
          $20<span className="text-white/40">–</span>$30
        </div>
      </div>
      <div className="absolute right-5 bottom-0 flex h-24 items-end gap-1.5">
        {[0.38, 0.5, 0.62, 0.8, 1].map((h, i) => (
          <span
            key={i}
            className={cx('w-5 rounded-t-md bg-gradient-to-t from-brand-600 to-cyan-glow', s.bar)}
            style={{ height: `${h * 100}%`, animationDelay: `${[0, 70, 130, 180, 220][i]}ms` }}
          />
        ))}
      </div>
    </div>
  )
}

const DAYS = [
  ['M', 'Monday'],
  ['T', 'Tuesday'],
  ['W', 'Wednesday'],
  ['T', 'Thursday'],
  ['F', 'Friday'],
  ['S', 'Saturday'],
  ['S', 'Sunday'],
]

/** Tap the days: a small taste of setting your own availability. */
function ScheduleDemo() {
  const [on, setOn] = useState([true, false, true, false, true, false, false])
  const count = on.filter(Boolean).length
  return (
    <div className="absolute inset-0 flex flex-col justify-center px-4">
      <div className="flex justify-between" role="group" aria-label="Try it: pick the days you'd work">
        {DAYS.map(([d, full], i) => (
          <button
            key={full}
            type="button"
            aria-pressed={on[i]}
            aria-label={full}
            onClick={() => setOn((v) => v.map((x, j) => (j === i ? !x : x)))}
            className={cx(
              'grid size-8 place-items-center rounded-full text-xs font-bold transition-[background-color,color,transform] duration-200 active:scale-90',
              on[i] ? 'bg-cyan-glow text-navy-950 shadow-[0_0_16px_-2px_rgb(34_195_238/0.8)]' : 'bg-white/10 text-white/70 hover:bg-white/20',
            )}
          >
            {d}
          </button>
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-white/70" aria-live="polite">
        {count === 0 ? 'A week off. Also your call.' : `${count} day${count === 1 ? '' : 's'} a week. `}
        {count > 0 && <span className="font-semibold text-white">Your call.</span>}
      </p>
      <p className="mt-1 text-center text-[10px] tracking-[0.12em] text-brand-300 uppercase">Tap the days</p>
    </div>
  )
}

function AlertDemo() {
  return (
    <div className="absolute inset-0 px-4 pt-4" aria-hidden>
      <div className={cx('flex items-center gap-3 rounded-2xl bg-white/95 p-3 text-navy-950 shadow-lg', s.notify)}>
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
          <Bell className={cx('size-4', s.bell)} />
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-bold">New job nearby</span>
          <span className="block truncate text-xs text-slate-600">Regular Clean · $20–$23/hr</span>
        </span>
        <span className="ml-auto self-start text-[10px] text-slate-400">now</span>
      </div>
      <div className="mt-4 flex items-center justify-center gap-2 text-xs text-white/65">
        <span className="size-2 animate-pulse-dot rounded-full bg-emerald-400" /> You&apos;re available
      </div>
    </div>
  )
}

function SkillsDemo() {
  return (
    <div className="absolute inset-0 flex flex-col justify-center px-5" aria-hidden>
      <div className="flex items-center justify-between text-xs text-white/75">
        <span>Deep Clean module</span>
        <span className={cx('rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-bold text-navy-950', s.levelUp)}>Level up!</span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
        <span className={cx('block h-full rounded-full bg-gradient-to-r from-brand-500 to-cyan-glow', s.xp)} />
      </div>
      <div className="mt-3 text-xs text-white/50">
        Unlocks <span className="font-semibold text-white/85">Deep Clean · $23–$24/hr</span>
      </div>
    </div>
  )
}
