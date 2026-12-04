'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, CircleDashed, ArrowRight } from 'lucide-react'
import { cx } from '@/components/ui'
import type { CheckItem } from '@/lib/setup-status'

export function SetupChecklist({ items }: { items: CheckItem[] }) {
  const done = items.filter((i) => i.ok).length
  const blockers = items.filter((i) => !i.ok && i.level === 'blocker').length
  const [open, setOpen] = useState(true)
  useEffect(() => {
    if (localStorage.getItem('cc_setup_collapsed') === '1' && blockers === 0) setOpen(false)
  }, [blockers])
  const sorted = [...items].sort((a, b) => Number(a.ok) - Number(b.ok) || rank(a.level) - rank(b.level))
  return (
    <section className="card overflow-hidden" aria-labelledby="setup-title">
      <button
        className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 sm:px-6"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o)
          localStorage.setItem('cc_setup_collapsed', open ? '1' : '0')
        }}
      >
        <span className="relative grid size-11 shrink-0 place-items-center">
          <svg viewBox="0 0 36 36" className="size-11 -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15" fill="none" className="stroke-brand-100" strokeWidth="4" />
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              className="stroke-brand-500 transition-[stroke-dasharray] duration-700"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={`${(done / items.length) * 94.2} 94.2`}
            />
          </svg>
          <span className="absolute text-[11px] font-bold">
            {done}/{items.length}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span id="setup-title" className="block font-semibold">
            Finish setting up the portal
          </span>
          <span className="block text-sm text-muted">
            {blockers ? `${blockers} item${blockers === 1 ? '' : 's'} block part of the candidate journey.` : 'The essentials are in place. A few details are still open.'}
          </span>
        </span>
        <ChevronDown className={cx('size-5 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="divide-y divide-line border-t border-line">
          {sorted.map((it) => (
            <li key={it.id} className="flex flex-wrap items-start gap-3 px-5 py-3.5 sm:flex-nowrap sm:px-6">
              {it.ok ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" aria-label="Done" />
              ) : it.level === 'blocker' ? (
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-500" aria-label="Needs attention" />
              ) : (
                <CircleDashed className="mt-0.5 size-5 shrink-0 text-slate-400" aria-label="Open" />
              )}
              <div className="min-w-0 flex-1">
                <div className={cx('text-sm font-semibold', it.ok && 'text-muted line-through decoration-slate-300')}>{it.title}</div>
                <div className="mt-0.5 text-sm text-muted">{it.detail}</div>
              </div>
              {!it.ok && (
                <Link href={it.href} className="ml-8 inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-700 hover:underline sm:ml-0">
                  {it.action} <ArrowRight className="size-3.5" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function rank(l: CheckItem['level']) {
  return l === 'blocker' ? 0 : l === 'warning' ? 1 : 2
}
