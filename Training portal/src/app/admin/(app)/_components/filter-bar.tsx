'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { Search, X } from 'lucide-react'
import { cx } from '@/components/ui'
import { Spinner } from '@/components/client-ui'
import { AVAILABILITY_OPTIONS, STAGES, STAGE_LABELS } from '@/lib/constants'

/** One row of filters above the content it scopes. State lives in the URL so views can be shared and bookmarked. */
export function FilterBar({ showStage = false, extra }: { showStage?: boolean; extra?: React.ReactNode }) {
  const router = useRouter()
  const path = usePathname()
  const params = useSearchParams()
  const [pending, start] = useTransition()
  const [q, setQ] = useState(params.get('q') ?? '')

  function set(key: string, value: string) {
    const next = new URLSearchParams(params.toString())
    if (value) next.set(key, value)
    else next.delete(key)
    start(() => router.replace(`${path}${next.size ? `?${next}` : ''}`, { scroll: false }))
  }

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') ?? '') !== q.trim()) set('q', q.trim())
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const active = ['q', 'stage', 'availability', 'from', 'to'].filter((k) => params.get(k)).length

  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
        <span className="sr-only">Search candidates</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or phone" className="input h-10 pl-9" type="search" />
      </label>
      {showStage && (
        <Select label="Stage" value={params.get('stage') ?? ''} onChange={(v) => set('stage', v)} options={STAGES.map((s) => ({ value: s, label: STAGE_LABELS[s] }))} />
      )}
      <Select label="Availability" value={params.get('availability') ?? ''} onChange={(v) => set('availability', v)} options={AVAILABILITY_OPTIONS.map((a) => ({ value: a.value, label: a.label }))} />
      <div className="flex items-center gap-1.5">
        <label className="sr-only" htmlFor="f-from">
          Applied from
        </label>
        <input id="f-from" type="date" value={params.get('from') ?? ''} onChange={(e) => set('from', e.target.value)} className="input h-10 w-[150px] text-sm" title="Applied from" />
        <span className="text-sm text-muted">to</span>
        <label className="sr-only" htmlFor="f-to">
          Applied to
        </label>
        <input id="f-to" type="date" value={params.get('to') ?? ''} onChange={(e) => set('to', e.target.value)} className="input h-10 w-[150px] text-sm" title="Applied to" />
      </div>
      {active > 0 && (
        <button
          onClick={() => {
            setQ('')
            start(() => router.replace(path, { scroll: false }))
          }}
          className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-slate-100 hover:text-ink"
        >
          <X className="size-4" /> Clear
        </button>
      )}
      {pending && <Spinner className="text-brand-600" />}
      {extra && <div className="ml-auto flex items-center gap-2">{extra}</div>}
    </div>
  )
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cx('input h-10 w-auto min-w-[140px] pr-8 text-sm', value && 'border-brand-300 bg-brand-50/60 font-semibold text-brand-800')}>
        <option value="">{label}: all</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
