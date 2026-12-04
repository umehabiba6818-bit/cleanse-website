'use client'

import { useEffect, useRef, useState } from 'react'
import { Car, Check, DollarSign, House, Plane, ShoppingBasket, Smartphone } from 'lucide-react'
import { cx } from '@/components/ui'
import { Confetti, useTween } from './shared'
import s from './cleaner.module.css'

// Same numbers as cleansecleaning.ca/join-as-cleaner: $22 an hour for the estimate, a month is 4.33 weeks.
const HOURLY_ESTIMATE = 22
const WEEKS_PER_MONTH = 4.33

const PRESETS = [
  { label: 'Side gig', hours: 10 },
  { label: 'Part-time', hours: 20 },
  { label: 'Full-time', hours: 40 },
]

// Example monthly costs, stacked in order: the month's pay covers each one before the next.
// Full-time (40 h) covers them all, which is where the confetti is.
const GOALS = [
  { icon: Smartphone, label: 'Phone bill', amount: 90 },
  { icon: ShoppingBasket, label: 'Groceries', amount: 400 },
  { icon: Car, label: 'Car payment', amount: 500 },
  { icon: House, label: 'Rent share', amount: 1200 },
  { icon: Plane, label: 'A dream trip', amount: 1500 },
]

const money = (n: number) => `$${Math.round(n).toLocaleString('en-CA')}`

export function EarningsCalculator() {
  const [hours, setHours] = useState(20)
  const weekly = hours * HOURLY_ESTIMATE
  const monthly = weekly * WEEKS_PER_MONTH
  const shownWeekly = useTween(weekly)
  const shownMonthly = useTween(monthly)
  const pct = ((hours - 5) / (40 - 5)) * 100

  // How far the month's pay reaches down the stacked list of costs.
  let left = monthly
  const reach = GOALS.map((g) => {
    const part = Math.max(0, Math.min(1, left / g.amount))
    left -= g.amount
    return part
  })
  const covered = reach.filter((r) => r >= 1).length

  // Pop each cost as it becomes covered; confetti when the last one does.
  const prevCovered = useRef(covered)
  const [bumps, setBumps] = useState(() => GOALS.map(() => 0))
  const [party, setParty] = useState(0)
  useEffect(() => {
    if (covered > prevCovered.current) {
      setBumps((b) => b.map((n, i) => (i >= prevCovered.current && i < covered ? n + 1 : n)))
      if (covered === GOALS.length) setParty((p) => p + 1)
    }
    prevCovered.current = covered
  }, [covered])

  return (
    <div className="card relative p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <DollarSign className="size-5" aria-hidden />
          </span>
          <h3 className="text-lg font-bold">Earnings Calculator</h3>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Quick picks">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setHours(p.hours)}
              aria-pressed={hours === p.hours}
              className={cx(
                'rounded-full px-3 py-1.5 text-xs font-semibold transition-[background-color,color,transform] duration-150 active:scale-95',
                hours === p.hours ? 'bg-navy-900 text-white' : 'bg-slate-100 text-muted hover:bg-slate-200 hover:text-ink',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <label htmlFor="hours" className="mt-6 block text-sm font-semibold text-muted">
        Hours per week: <span className="text-lg font-bold text-brand-700 tabular-nums">{hours}h</span>
      </label>
      <input
        id="hours"
        type="range"
        min={5}
        max={40}
        step={1}
        value={hours}
        onChange={(e) => setHours(Number(e.target.value))}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-4 focus-visible:ring-brand-100 [&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[5px] [&::-moz-range-thumb]:border-brand-600 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[5px] [&::-webkit-slider-thumb]:border-brand-600 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_2px_8px_rgb(15_29_54/0.25)] [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:active:scale-110"
        style={{ background: `linear-gradient(to right, #1f8fe5 ${pct}%, #e3e8f1 ${pct}%)` }}
      />
      <div className="mt-2 flex justify-between text-xs font-medium text-muted">
        <span>5h</span>
        <span>40h</span>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3" aria-live="polite">
        <div className="rounded-2xl bg-brand-50 p-4 text-center sm:p-5">
          <div className="text-sm font-medium text-brand-700">Weekly</div>
          <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums sm:text-3xl">{money(shownWeekly)}</div>
        </div>
        <div className="relative rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 p-4 text-center text-white shadow-[0_10px_30px_-12px_rgb(20_116_196/0.8)] sm:p-5">
          <div className="text-sm font-medium text-white/80">Monthly</div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums sm:text-3xl">{money(shownMonthly)}</div>
          {party > 0 && <Confetti key={party} />}
        </div>
      </div>
      <p className="mt-4 text-center text-[13px] text-muted">Based on $24/hr avg · rates vary $20–$30/hr by service type</p>

      <div className="mt-7 border-t border-line pt-6">
        <div className="flex items-baseline justify-between gap-3">
          <h4 className="text-sm font-bold">What a month could cover</h4>
          <span className="text-xs text-muted">Examples</span>
        </div>
        <ul className="mt-3 space-y-2">
          {GOALS.map((g, i) => {
            const done = reach[i] >= 1
            return (
              <li
                key={`${g.label}-${bumps[i]}`}
                className={cx(
                  'relative flex items-center gap-3 overflow-hidden rounded-xl border px-3 py-2.5 transition-colors duration-300',
                  done ? 'border-emerald-200 bg-emerald-50/70' : 'border-line bg-white',
                  bumps[i] > 0 && done && s.bump,
                )}
              >
                {/* how much of this cost the month reaches */}
                <span
                  className={cx('absolute inset-y-0 left-0 transition-[width] duration-300 ease-out', done ? 'bg-transparent' : 'bg-brand-50')}
                  style={{ width: `${reach[i] * 100}%` }}
                  aria-hidden
                />
                <span className={cx('relative grid size-8 shrink-0 place-items-center rounded-lg transition-colors', done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500')}>
                  {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : <g.icon className="size-4" aria-hidden />}
                </span>
                <span className="relative flex-1 text-sm font-semibold">{g.label}</span>
                <span className={cx('relative text-sm tabular-nums', done ? 'font-semibold text-emerald-700' : 'text-muted')}>{money(g.amount)}</span>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-xs text-muted" aria-live="polite">
          {covered === GOALS.length ? 'All five covered. Full-time pays for the trip too.' : `${covered} of ${GOALS.length} covered at ${hours} hours a week.`}
        </p>
      </div>
    </div>
  )
}
