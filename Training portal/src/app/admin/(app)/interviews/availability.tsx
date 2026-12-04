'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { CalendarPlus, Link2, Plus, Trash2, UserRound, X } from 'lucide-react'
import { Badge, Button, Card, EmptyState, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { createSlots, deleteSlots } from '../_actions/interviews'
import { useAction } from '../_components/use-action'
import { toast } from '@/components/toaster'

export type SlotView = {
  id: string
  time: string
  durationMin: number
  host: string | null
  hasLink: boolean
  booking: { candidateId: string; name: string; status: string; hasLink: boolean } | null
  past: boolean
}
export type DayView = { key: string; label: string; slots: SlotView[] }

function addMinutes(t: string, m: number) {
  const [h, mm] = t.split(':').map(Number)
  const total = h * 60 + mm + m
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function tomorrow() {
  const d = new Date(Date.now() + 86400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function Availability({
  days,
  canManage,
  admins,
  defaults,
}: {
  days: DayView[]
  canManage: boolean
  admins: { id: string; name: string }[]
  defaults: { durationMin: number; myId: string }
}) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const { exec, pending } = useAction()

  // Form state
  const [date, setDate] = useState(tomorrow())
  const [from, setFrom] = useState('10:00')
  const [to, setTo] = useState('16:00')
  const [gap, setGap] = useState(0)
  const [duration, setDuration] = useState(defaults.durationMin)
  const [times, setTimes] = useState<string[]>([])
  const [single, setSingle] = useState('')
  const [weeks, setWeeks] = useState(0)
  const [host, setHost] = useState(defaults.myId)
  const [link, setLink] = useState('')

  const generated = useMemo(() => {
    const out: string[] = []
    if (!from || !to || duration < 10) return out
    let t = from
    while (addMinutes(t, duration) <= to && out.length < 40) {
      out.push(t)
      t = addMinutes(t, duration + gap)
    }
    return out
  }, [from, to, duration, gap])

  const finalTimes = [...new Set([...times, ...generated])].sort()

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div>
          <h3 className="text-[15px] font-semibold">Availability</h3>
          <p className="mt-0.5 text-sm text-muted">Upcoming interview times, by day.</p>
        </div>
        <div className="flex gap-2">
          {canManage && selected.size > 0 && (
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={async () => {
                const r = await exec(() => deleteSlots([...selected]), { success: false })
                if (r) {
                  toast(`${r.deleted} time${r.deleted === 1 ? '' : 's'} removed`)
                  setSelected(new Set())
                }
              }}
            >
              <Trash2 className="size-4" /> Remove {selected.size}
            </Button>
          )}
          {canManage && (
            <Button size="sm" onClick={() => setOpen(true)}>
              <CalendarPlus className="size-4" /> Add times
            </Button>
          )}
        </div>
      </div>

      {days.length ? (
        <div className="divide-y divide-line">
          {days.map((d) => (
            <div key={d.key} className="grid gap-3 px-5 py-4 sm:grid-cols-[180px_1fr] sm:px-6">
              <div className="text-sm font-semibold">{d.label}</div>
              <ul className="flex flex-wrap gap-2">
                {d.slots.map((s) => {
                  const isSel = selected.has(s.id)
                  if (s.booking) {
                    return (
                      <li key={s.id}>
                        <Link
                          href={`/admin/candidates/${s.booking.candidateId}?tab=interview`}
                          className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm transition-colors hover:border-brand-400"
                        >
                          <span className="font-semibold tabular-nums">{s.time}</span>
                          <span className="text-brand-800">{s.booking.name}</span>
                          {s.booking.status === 'completed' ? <Badge tone="green">Done</Badge> : !s.booking.hasLink && <Badge tone="amber">No link</Badge>}
                        </Link>
                      </li>
                    )
                  }
                  return (
                    <li key={s.id}>
                      <label
                        className={cx(
                          'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors',
                          s.past ? 'border-dashed border-slate-200 text-slate-400' : 'border-line bg-white',
                          canManage && !s.past && 'cursor-pointer hover:border-slate-300',
                          isSel && 'border-red-300 bg-red-50',
                        )}
                        title={`${s.durationMin} min${s.host ? ` · host ${s.host}` : ''}${s.hasLink ? ' · has its own meeting link' : ''}`}
                      >
                        {canManage && !s.past && (
                          <input
                            type="checkbox"
                            className="size-3.5 accent-red-600"
                            checked={isSel}
                            onChange={(e) =>
                              setSelected((cur) => {
                                const n = new Set(cur)
                                if (e.target.checked) n.add(s.id)
                                else n.delete(s.id)
                                return n
                              })
                            }
                            aria-label={`Select ${s.time} on ${d.label}`}
                          />
                        )}
                        <span className="font-semibold tabular-nums">{s.time}</span>
                        <span className="text-xs text-muted">{s.durationMin}m</span>
                        {s.host && <UserRound className="size-3.5 text-slate-400" aria-label={`Host ${s.host}`} />}
                        {s.hasLink && <Link2 className="size-3.5 text-slate-400" aria-label="Own meeting link" />}
                        {!s.past && <span className="text-xs font-medium text-emerald-700">Open</span>}
                      </label>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState className="m-5 border-none" icon={<CalendarPlus className="size-6" />} title="No interview times yet" action={canManage && <Button onClick={() => setOpen(true)}>Add times</Button>}>
          Add the times you’re free. Invited candidates pick one in their portal.
        </EmptyState>
      )}

      <Modal open={open} onClose={() => !pending && setOpen(false)} title="Add interview times" description="Times are in Toronto time. Candidates see them as soon as you save." wide>
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="s-date">
                Date
              </label>
              <input id="s-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="s-dur">
                Length (minutes)
              </label>
              <input id="s-dur" type="number" min={10} max={240} step={5} className="input" value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
            </div>
            <div>
              <label className="label" htmlFor="s-weeks">
                Repeat weekly
              </label>
              <select id="s-weeks" className="input" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                <option value={0}>Just this date</option>
                {[1, 2, 3, 4, 6, 8, 12].map((w) => (
                  <option key={w} value={w}>
                    For {w} more week{w === 1 ? '' : 's'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="rounded-xl border border-line p-4">
            <legend className="px-1 text-sm font-semibold">Fill a block of time</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="s-from">
                  From
                </label>
                <input id="s-from" type="time" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="s-to">
                  Until
                </label>
                <input id="s-to" type="time" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="s-gap">
                  Break between
                </label>
                <select id="s-gap" className="input" value={gap} onChange={(e) => setGap(Number(e.target.value))}>
                  {[0, 5, 10, 15, 30].map((g) => (
                    <option key={g} value={g}>
                      {g ? `${g} minutes` : 'None'}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-3 flex items-end gap-2">
              <div className="flex-1">
                <label className="label" htmlFor="s-single">
                  Or add a single time
                </label>
                <input id="s-single" type="time" className="input" value={single} onChange={(e) => setSingle(e.target.value)} />
              </div>
              <Button
                variant="secondary"
                type="button"
                disabled={!single}
                onClick={() => {
                  setTimes((t) => [...new Set([...t, single])])
                  setSingle('')
                }}
              >
                <Plus className="size-4" /> Add
              </Button>
            </div>
            <div className="mt-4">
              <div className="mb-2 text-xs font-semibold text-muted">
                {finalTimes.length} time{finalTimes.length === 1 ? '' : 's'} per day
              </div>
              <div className="flex flex-wrap gap-1.5">
                {finalTimes.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-800 tabular-nums">
                    {t}
                    {times.includes(t) && !generated.includes(t) && (
                      <button type="button" onClick={() => setTimes((x) => x.filter((y) => y !== t))} aria-label={`Remove ${t}`} className="text-brand-500 hover:text-brand-800">
                        <X className="size-3" />
                      </button>
                    )}
                  </span>
                ))}
                {!finalTimes.length && <span className="text-xs text-muted">No times yet.</span>}
              </div>
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="s-host">
                Interviewer <span className="ml-1 text-xs font-normal text-muted">Optional</span>
              </label>
              <select id="s-host" className="input" value={host} onChange={(e) => setHost(e.target.value)}>
                <option value="">No one specific</option>
                {admins.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="s-link">
                Meeting link for these times <span className="ml-1 text-xs font-normal text-muted">Optional</span>
              </label>
              <input id="s-link" type="url" className="input" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
              <p className="hint">Overrides the link setting for these times only.</p>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              disabled={pending || !finalTimes.length || !date}
              onClick={async () => {
                const r = await exec(() => createSlots({ date, times: finalTimes, durationMin: duration, repeatWeeks: weeks, hostAdminId: host || null, meetingUrl: link || null }), { success: false })
                if (r) {
                  toast(`${r.created} time${r.created === 1 ? '' : 's'} added${r.skipped ? ` (${r.skipped} already existed or were in the past)` : ''}`)
                  setOpen(false)
                  setTimes([])
                }
              }}
            >
              {pending && <Spinner />} Add {finalTimes.length * (weeks + 1)} time{finalTimes.length * (weeks + 1) === 1 ? '' : 's'}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}
