'use client'

import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Lock, Pause, Play, RotateCcw, Unlock } from 'lucide-react'
import { cx } from '@/components/ui'
import { Confetti, prefersReducedMotion, useTween } from './shared'
import s from './cleaner.module.css'

/* The services and unlock rules from cleansecleaning.ca/join-as-cleaner. `jobs` is the job count in each rule; `top` the top of its pay range. */
const SERVICES = [
  { name: 'Regular Clean', pay: '$20–$23/hr', top: 23, jobs: 0, text: 'Residential regular cleans. Start earning immediately after training.', unlock: null },
  { name: 'Deep Clean', pay: '$23–$24/hr', top: 24, jobs: 5, text: 'Thorough, detailed cleaning of all surfaces, appliances, and hard-to-reach areas.', unlock: 'Complete Deep Clean module + 5 jobs' },
  { name: 'Deep Clean with Expertise in Stain Removal', pay: '$23–$26/hr', top: 26, jobs: 10, text: 'Advanced deep cleaning with specialist techniques for stubborn stains.', unlock: 'Complete Stain Removal module + 10 jobs' },
  { name: 'Carpet & Upholstery Steam Cleaning', pay: '$24–$27/hr', top: 27, jobs: 15, text: 'Steam-cleaning and shampooing using professional-grade equipment.', unlock: 'Complete Carpet module + 15 jobs' },
  { name: 'Post-Construction', pay: '$23–$26/hr', top: 26, jobs: 20, text: 'Specialized cleanup after renovations and construction work.', unlock: 'Complete Post-Con module + 20 jobs' },
  { name: 'Grout Cleaning/Restoration', pay: '$25–$30/hr', top: 30, jobs: 20, text: 'Deep cleaning and restoration of grout lines in kitchens, bathrooms, and tiled areas.', unlock: 'Complete Grout Restoration module + 20 jobs' },
  { name: 'Mattress Steam Cleaning', pay: '$24–$27/hr', top: 27, jobs: 15, text: 'Professional steam cleaning to sanitize and refresh mattresses.', unlock: 'Complete Mattress Care module + 15 jobs' },
]
const MAX_JOBS = 20
const MILESTONES = [5, 10, 15, 20]

/**
 * The career path as a toy: drag (or play) the number of jobs done and watch the services unlock. At 0 jobs it
 * reads exactly like the original list, so nothing is lost without JavaScript.
 */
export function GrowthSim() {
  const [jobs, setJobs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const unlocked = SERVICES.filter((sv) => jobs >= sv.jobs)
  const topRate = Math.max(...unlocked.map((sv) => sv.top))
  const shownRate = useTween(topRate, 420)
  const pct = (jobs / MAX_JOBS) * 100

  // Remember which services just opened, to pop them; confetti when the last ones do.
  const prevJobs = useRef(jobs)
  const [fresh, setFresh] = useState<Record<string, number>>({})
  const [party, setParty] = useState(0)
  useEffect(() => {
    const before = prevJobs.current
    prevJobs.current = jobs
    if (jobs <= before) return
    const opened = SERVICES.filter((sv) => sv.jobs > before && sv.jobs <= jobs)
    if (!opened.length) return
    setFresh((f) => {
      const next = { ...f }
      for (const sv of opened) next[sv.name] = (next[sv.name] ?? 0) + 1
      return next
    })
    if (jobs >= MAX_JOBS) setParty((p) => p + 1)
  }, [jobs])

  // Play: count the jobs up one at a time.
  useEffect(() => {
    if (!playing) return
    const t = window.setInterval(() => setJobs((j) => Math.min(MAX_JOBS, j + 1)), 170)
    return () => window.clearInterval(t)
  }, [playing])
  useEffect(() => {
    if (playing && jobs >= MAX_JOBS) setPlaying(false)
  }, [playing, jobs])

  function togglePlay() {
    if (playing) return setPlaying(false)
    if (prefersReducedMotion()) return setJobs(jobs >= MAX_JOBS ? 0 : MAX_JOBS)
    if (jobs >= MAX_JOBS) setJobs(0)
    setPlaying(true)
  }

  const allOpen = unlocked.length === SERVICES.length

  return (
    <div className="mt-8">
      {/* The controls */}
      <div className="hero-bg relative overflow-hidden rounded-3xl p-5 text-white sm:p-6">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[11px] font-semibold tracking-[0.14em] text-brand-300 uppercase">Try it: your first jobs</div>
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-navy-950 transition-[transform,background-color] duration-150 hover:bg-brand-50 active:scale-[0.96]"
            >
              {playing ? <Pause className="size-3.5" aria-hidden /> : jobs >= MAX_JOBS ? <RotateCcw className="size-3.5" aria-hidden /> : <Play className="size-3.5 fill-current" aria-hidden />}
              {playing ? 'Pause' : jobs >= MAX_JOBS ? 'Replay' : 'Play'}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
            <Stat label="Jobs done" value={String(jobs)} />
            <Stat label="Services" value={`${unlocked.length}/${SERVICES.length}`} />
            <div className="relative">
              <Stat label="Top rate" value={`$${Math.round(shownRate)}/hr`} glow={allOpen} />
              {party > 0 && <Confetti key={party} count={30} />}
            </div>
          </div>

          <label htmlFor="jobs" className="sr-only">
            Jobs completed
          </label>
          <div className="relative mt-5">
            <input
              id="jobs"
              type="range"
              min={0}
              max={MAX_JOBS}
              step={1}
              value={jobs}
              onChange={(e) => {
                setPlaying(false)
                setJobs(Number(e.target.value))
              }}
              className="relative z-10 h-2 w-full cursor-pointer appearance-none rounded-full bg-transparent outline-none focus-visible:ring-4 focus-visible:ring-white/20 [&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[5px] [&::-moz-range-thumb]:border-cyan-glow [&::-moz-range-thumb]:bg-navy-950 [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[5px] [&::-webkit-slider-thumb]:border-cyan-glow [&::-webkit-slider-thumb]:bg-navy-950 [&::-webkit-slider-thumb]:shadow-[0_0_18px_rgb(34_195_238/0.7)]"
              style={{ background: `linear-gradient(to right, #22c3ee ${pct}%, rgb(255 255 255 / 0.14) ${pct}%)` }}
            />
          </div>
          <div className="relative mt-2 h-4 text-[11px] font-medium text-white/55" aria-hidden>
            <span className="absolute left-0">0</span>
            {MILESTONES.map((m) => (
              <span
                key={m}
                className={cx('absolute -translate-x-1/2 transition-colors', m === MAX_JOBS && 'translate-x-[-100%]', jobs >= m && 'font-bold text-cyan-glow')}
                style={{ left: `${(m / MAX_JOBS) * 100}%` }}
              >
                {m}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* The services */}
      <ul className="mt-4 space-y-3">
        {SERVICES.map((sv) => {
          const open = jobs >= sv.jobs
          const signup = !sv.unlock
          const pop = fresh[sv.name] ?? 0
          return (
            <li
              key={`${sv.name}-${pop}`}
              className={cx(
                'relative flex gap-4 overflow-hidden rounded-2xl border p-4 transition-[background-color,border-color,box-shadow] duration-300 sm:p-5',
                open ? 'border-emerald-200 bg-emerald-50/60' : 'border-line bg-white',
                pop > 0 && open && s.bump,
              )}
            >
              {pop > 0 && open && <span className={cx('pointer-events-none absolute inset-0', s.flash)} aria-hidden />}
              <span
                className={cx(
                  'relative grid size-10 shrink-0 place-items-center rounded-xl transition-colors duration-300',
                  open ? 'bg-emerald-100 text-emerald-700' : 'bg-navy-900 text-brand-300',
                )}
              >
                {open ? <Unlock className="size-[18px]" aria-hidden /> : <Lock className="size-[18px]" aria-hidden />}
              </span>
              <div className="relative min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h3 className="font-bold">{sv.name}</h3>
                  <span
                    className={cx(
                      'rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap tabular-nums transition-colors',
                      open ? 'bg-emerald-100 text-emerald-800' : 'bg-brand-50 text-brand-700',
                    )}
                  >
                    {sv.pay}
                  </span>
                </div>
                <p className="mt-1 text-[15px] leading-relaxed text-muted">{sv.text}</p>
                <p className={cx('mt-2 flex items-center gap-1.5 text-[13px] font-medium transition-colors', open ? 'text-emerald-700' : 'text-slate-500')}>
                  {open ? <CheckCircle2 className="size-3.5 shrink-0" aria-hidden /> : <Lock className="size-3.5 shrink-0" aria-hidden />}
                  {signup ? 'Available on signup' : open ? `Unlocked: ${sv.unlock}` : `Unlock: ${sv.unlock}`}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-4 text-[13px] text-muted">Each unlock also needs that service&apos;s training module, done in the app.</p>
    </div>
  )
}

function Stat({ label, value, glow = false }: { label: string; value: string; glow?: boolean }) {
  return (
    <div className={cx('rounded-2xl bg-white/[0.07] px-3 py-3 ring-1 ring-white/10 transition-shadow duration-500 sm:px-4', glow && 'shadow-[0_0_28px_-4px_rgb(34_195_238/0.7)] ring-cyan-glow/60')}>
      <div className="text-[11px] font-medium text-white/60">{label}</div>
      <div className="mt-0.5 text-xl font-extrabold tabular-nums sm:text-2xl">{value}</div>
    </div>
  )
}
