'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Download, Star, Users, XCircle } from 'lucide-react'
import { Avatar, Badge, Button, EmptyState, STAGE_TONES, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { STAGE_LABELS, type Stage } from '@/lib/constants'
import { TZ } from '@/lib/format'
import { toast } from '@/components/toaster'
import { bulkReject } from '../_actions/candidates'
import { useAction } from '../_components/use-action'

type Row = {
  id: string
  name: string
  email: string
  phone: string
  stage: Stage
  appliedAt: string
  stageChangedAt: string
  availability: string[]
  quizBest: number | null
  quizPassed: boolean
  ungraded: number
  rating: number | null
  source: string | null
}

type SortKey = 'name' | 'appliedAt' | 'stage' | 'days' | 'quiz' | 'rating'
const STAGE_ORDER: Stage[] = ['applied', 'training', 'tests_submitted', 'interview', 'hired', 'on_hold', 'rejected']

export function CandidateTable({ rows, canReject, rejectionEmailOn }: { rows: Row[]; canReject: boolean; rejectionEmailOn: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'appliedAt', dir: -1 })
  const [confirm, setConfirm] = useState(false)
  const [sendEmail, setSendEmail] = useState(true)
  const { exec, pending } = useAction()
  useEffect(() => setSelected((s) => new Set([...s].filter((id) => rows.some((r) => r.id === id)))), [rows])

  const sorted = useMemo(() => {
    const val = (r: Row): string | number => {
      switch (sort.key) {
        case 'name':
          return r.name.toLowerCase()
        case 'appliedAt':
          return r.appliedAt
        case 'stage':
          return STAGE_ORDER.indexOf(r.stage)
        case 'days':
          return -new Date(r.stageChangedAt).getTime()
        case 'quiz':
          return r.quizBest ?? -1
        case 'rating':
          return r.rating ?? -1
      }
    }
    return [...rows].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir)
  }, [rows, sort])

  const rejectable = [...selected].filter((id) => rows.find((r) => r.id === id)?.stage !== 'rejected')
  const allChecked = rows.length > 0 && selected.size === rows.length

  function csv() {
    const head = ['Name', 'Email', 'Phone', 'Stage', 'Applied', 'Availability', 'Best quiz %', 'Avg rating', 'Source']
    const lines = sorted.map((r) =>
      [r.name, r.email, r.phone, STAGE_LABELS[r.stage], r.appliedAt.slice(0, 10), r.availability.join(' '), r.quizBest ?? '', r.rating ?? '', r.source ?? '']
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    )
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `candidates-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (!rows.length) {
    return (
      <EmptyState icon={<Users className="size-6" />} title="No candidates match">
        Try clearing the filters. New applications appear here as soon as they’re submitted.
      </EmptyState>
    )
  }

  const Th = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => (
    <th scope="col" className={cx('px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-muted uppercase', className)} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : k === 'name' || k === 'stage' ? 1 : -1 }))}>
        {children}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </th>
  )

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <span className="text-sm text-muted">
          {selected.size ? (
            <strong className="text-ink">{selected.size} selected</strong>
          ) : (
            <>
              <strong className="text-ink">{rows.length}</strong> candidate{rows.length === 1 ? '' : 's'}
            </>
          )}
        </span>
        {canReject && selected.size > 0 && (
          <Button size="sm" variant="danger" onClick={() => setConfirm(true)} disabled={!rejectable.length}>
            <XCircle className="size-4" /> Reject {rejectable.length || ''}
          </Button>
        )}
        {selected.size > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear selection
          </Button>
        )}
        <Button size="sm" variant="secondary" className="ml-auto" onClick={csv}>
          <Download className="size-4" /> Export CSV
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-line bg-slate-50/70">
            <tr>
              {canReject && (
                <th className="w-10 px-3">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={allChecked}
                    onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                    className="size-4 accent-brand-600"
                  />
                </th>
              )}
              <Th k="name">Candidate</Th>
              <Th k="stage">Stage</Th>
              <Th k="days">In stage</Th>
              <Th k="appliedAt">Applied</Th>
              <th scope="col" className="px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-muted uppercase">
                Availability
              </th>
              <Th k="quiz" className="text-right">
                Quiz
              </Th>
              <Th k="rating" className="text-right">
                Rating
              </Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sorted.map((r) => {
              const days = Math.floor((Date.now() - new Date(r.stageChangedAt).getTime()) / 86400_000)
              const checked = selected.has(r.id)
              return (
                <tr key={r.id} className={cx('transition-colors hover:bg-slate-50', checked && 'bg-brand-50/50')}>
                  {canReject && (
                    <td className="px-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${r.name}`}
                        checked={checked}
                        onChange={(e) =>
                          setSelected((s) => {
                            const n = new Set(s)
                            if (e.target.checked) n.add(r.id)
                            else n.delete(r.id)
                            return n
                          })
                        }
                        className="size-4 accent-brand-600"
                      />
                    </td>
                  )}
                  <td className="px-3 py-2.5">
                    <Link href={`/admin/candidates/${r.id}`} className="flex items-center gap-2.5">
                      <Avatar name={r.name} size={32} />
                      <span className="min-w-0">
                        <span className="block font-semibold hover:text-brand-700 hover:underline">{r.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {r.email}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={STAGE_TONES[r.stage]}>{STAGE_LABELS[r.stage]}</Badge>
                    {r.ungraded > 0 && <span className="ml-1.5 text-xs font-semibold text-amber-700">{r.ungraded} to grade</span>}
                  </td>
                  <td className="px-3 py-2.5 text-muted tabular-nums">{days}d</td>
                  <td className="px-3 py-2.5 text-muted tabular-nums">{new Date(r.appliedAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: TZ })}</td>
                  <td className="px-3 py-2.5 text-xs text-muted capitalize">{r.availability.join(', ')}</td>
                  <td className={cx('px-3 py-2.5 text-right font-semibold tabular-nums', r.quizBest === null ? 'text-slate-300' : r.quizPassed ? 'text-emerald-700' : 'text-red-600')}>
                    {r.quizBest === null ? '–' : `${r.quizBest}%`}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {r.rating === null ? (
                      <span className="text-slate-300">–</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" /> {r.rating.toFixed(1)}
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <Modal open={confirm} onClose={() => !pending && setConfirm(false)} title={`Reject ${rejectable.length} candidate${rejectable.length === 1 ? '' : 's'}?`} description="They move to Rejected. Any booked interview is cancelled. You can move them back later.">
        <div className="space-y-4">
          {rejectionEmailOn ? (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 hover:bg-slate-50">
              <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
              <span className="text-sm">
                <span className="font-semibold">Send the rejection email</span>
                <span className="block text-muted">Each candidate gets the “Rejected” email template.</span>
              </span>
            </label>
          ) : (
            <p className="rounded-xl bg-slate-50 p-3.5 text-sm text-muted">The rejection email is switched off, so no emails are sent.</p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={async () => {
                const res = await exec(() => bulkReject(rejectable, rejectionEmailOn && sendEmail), { success: false })
                if (res) {
                  setConfirm(false)
                  setSelected(new Set())
                  toast(`${res.moved} candidate${res.moved === 1 ? '' : 's'} rejected`)
                }
              }}
            >
              {pending && <Spinner />} Reject
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
