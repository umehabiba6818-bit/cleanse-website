'use client'

import { useState } from 'react'
import { DollarSign } from 'lucide-react'

// Same numbers as cleansecleaning.ca/join-as-cleaner: $22 an hour for the estimate, a month is 4.33 weeks.
const HOURLY_ESTIMATE = 22
const WEEKS_PER_MONTH = 4.33
const money = (n: number) => `$${Math.round(n).toLocaleString('en-CA')}`

export function EarningsCalculator() {
  const [hours, setHours] = useState(20)
  const weekly = hours * HOURLY_ESTIMATE
  const monthly = weekly * WEEKS_PER_MONTH
  const pct = ((hours - 5) / (40 - 5)) * 100

  return (
    <div className="card p-6 sm:p-8">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <DollarSign className="size-5" aria-hidden />
        </span>
        <h3 className="text-lg font-bold">Earnings Calculator</h3>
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
        style={{ background: `linear-gradient(to right, var(--color-brand-500) ${pct}%, var(--color-line) ${pct}%)` }}
      />
      <div className="mt-2 flex justify-between text-xs font-medium text-muted">
        <span>5h</span>
        <span>40h</span>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3" aria-live="polite">
        <div className="rounded-2xl bg-brand-50 p-4 text-center sm:p-5">
          <div className="text-sm font-medium text-brand-700">Weekly</div>
          <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums sm:text-3xl">{money(weekly)}</div>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 p-4 text-center text-white shadow-[0_10px_30px_-12px_rgb(20_116_196/0.8)] sm:p-5">
          <div className="text-sm font-medium text-white/80">Monthly</div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums sm:text-3xl">{money(monthly)}</div>
        </div>
      </div>
      <p className="mt-4 text-center text-[13px] text-muted">Based on $24/hr avg · rates vary $20–$30/hr by service type</p>
    </div>
  )
}
