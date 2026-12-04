'use client'

import { useId, useState } from 'react'
import { Table2, BarChart3 } from 'lucide-react'
import { cx } from '@/components/ui'

/** Rounds up to a clean axis maximum (1, 2, 5 × 10ⁿ) and returns evenly spaced ticks. */
function niceTicks(max: number, count = 4, integer = false): number[] {
  if (max <= 0) return [0, 1]
  const raw = max / count
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  let step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw
  // Counts never get fractional gridlines.
  if (integer) step = Math.max(1, Math.round(step))
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks: number[] = []
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 1000) / 1000)
  return ticks
}

/**
 * Single-series column chart. One hue, thin columns (≤ 24px) with a 4px rounded top and a square
 * baseline, hairline grid, hover/focus tooltip on each column, and a table view.
 */
export function ColumnChart({
  data,
  title,
  valueLabel,
  height = 200,
}: {
  data: { label: string; short: string; value: number }[]
  title: string
  valueLabel: string
  height?: number
}) {
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const id = useId()
  const ticks = niceTicks(
    Math.max(...data.map((d) => d.value), 0),
    4,
    data.every((d) => Number.isInteger(d.value)),
  )
  const top = ticks[ticks.length - 1]
  // Show at most ~8 x-axis labels so they never collide.
  const every = Math.max(1, Math.ceil(data.length / 8))
  return (
    <figure aria-labelledby={`${id}-t`} className="m-0">
      <figcaption className="sr-only" id={`${id}-t`}>
        {title}
      </figcaption>
      <div className="mb-2 flex justify-end">
        <ViewToggle table={table} onChange={setTable} />
      </div>
      {table ? (
        <DataTable head={['Week', valueLabel]} rows={data.map((d) => [d.label, d.value.toLocaleString('en-CA')])} />
      ) : (
        <div className="flex gap-2">
          {/* y-axis */}
          <div className="relative w-8 shrink-0 text-right text-[11px] text-muted tabular-nums" style={{ height }} aria-hidden>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 leading-none" style={{ bottom: `calc(${(t / top) * 100}% - 5px)` }}>
                {t.toLocaleString('en-CA')}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height }}>
              {ticks.map((t) => (
                <div key={t} className={cx('absolute inset-x-0 h-px', t === 0 ? 'bg-slate-300' : 'bg-slate-100')} style={{ bottom: `${(t / top) * 100}%` }} aria-hidden />
              ))}
              <div className="absolute inset-0 flex items-end">
                {data.map((d, i) => (
                  <button
                    key={d.label}
                    type="button"
                    className="group relative flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    aria-label={`${d.label}: ${d.value} ${valueLabel.toLowerCase()}`}
                  >
                    <span
                      className={cx('block w-full max-w-6 rounded-t-[4px] transition-colors', hover === i ? 'bg-brand-700' : 'bg-brand-600', d.value === 0 && 'opacity-0')}
                      style={{ height: `${(d.value / top) * 100}%` }}
                    />
                    {hover === i && (
                      <span role="tooltip" className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-lg bg-navy-900 px-2.5 py-1.5 text-left whitespace-nowrap text-white shadow-lg" style={{ bottom: `calc(${(d.value / top) * 100}% + 6px)` }}>
                        <span className="block text-sm font-bold">{d.value.toLocaleString('en-CA')}</span>
                        <span className="block text-[11px] text-white/70">{d.label}</span>
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-1.5 flex text-[11px] text-muted" aria-hidden>
              {data.map((d, i) => (
                <span key={d.label} className="min-w-0 flex-1 truncate text-center">
                  {i % every === 0 ? d.short : ''}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </figure>
  )
}

/**
 * Horizontal bars, one per row, in a fixed order or ranked. Each row prints its value, so
 * nothing depends on hovering. `of` sets the scale (defaults to the largest value).
 * Rows carry ready-made text (`display`, `sub`) because server pages render this component and
 * can't hand functions to client code.
 */
export function BarList({ rows, of }: { rows: { label: string; value: number; display?: string; sub?: string | null }[]; of?: number }) {
  const max = of ?? Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const shown = r.display ?? r.value.toLocaleString('en-CA')
        return (
          <li key={r.label} className="grid grid-cols-[minmax(110px,180px)_1fr_auto] items-center gap-3 text-sm" title={`${r.label}: ${shown}`}>
            <span className="truncate font-medium">{r.label}</span>
            <span className="relative h-3" aria-hidden>
              <span className="absolute inset-y-0 left-0 rounded-r-[4px] bg-brand-600 transition-[width] duration-700" style={{ width: `${max > 0 ? Math.max(r.value > 0 ? 1.5 : 0, (r.value / max) * 100) : 0}%` }} />
            </span>
            <span className="min-w-[3.5rem] text-right">
              <span className="font-semibold tabular-nums">{shown}</span>
              {r.sub && <span className="block text-[11px] text-muted">{r.sub}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function ViewToggle({ table, onChange }: { table: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-line p-0.5" role="group" aria-label="Chart view">
      <button type="button" onClick={() => onChange(false)} aria-pressed={!table} className={cx('rounded-md p-1', !table ? 'bg-slate-100 text-ink' : 'text-muted hover:text-ink')} aria-label="Chart">
        <BarChart3 className="size-3.5" />
      </button>
      <button type="button" onClick={() => onChange(true)} aria-pressed={table} className={cx('rounded-md p-1', table ? 'bg-slate-100 text-ink' : 'text-muted hover:text-ink')} aria-label="Table">
        <Table2 className="size-3.5" />
      </button>
    </div>
  )
}

function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="max-h-[260px] overflow-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-slate-50 text-left text-xs font-semibold text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={cx('px-3 py-2', i > 0 && 'text-right')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) => (
                <td key={i} className={cx('px-3 py-1.5', i > 0 && 'text-right tabular-nums')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
