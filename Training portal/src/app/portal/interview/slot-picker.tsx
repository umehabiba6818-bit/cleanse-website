'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarCheck } from 'lucide-react'
import { Button, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { toast } from '@/components/toaster'
import { bookSlot, rescheduleSlot } from '../actions'

type Day = { key: string; label: string; items: { id: string; time: string; duration: number }[] }

export function SlotPicker({ days, mode, tzName }: { days: Day[]; mode: 'book' | 'reschedule'; tzName?: string }) {
  const router = useRouter()
  const [dayIdx, setDayIdx] = useState(0)
  const [slot, setSlot] = useState<{ id: string; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const day = days[Math.min(dayIdx, days.length - 1)]

  async function confirm() {
    if (!slot) return
    setBusy(true)
    const res = mode === 'book' ? await bookSlot(slot.id) : await rescheduleSlot(slot.id)
    setBusy(false)
    if (!res.ok) {
      toast(res.error, 'error')
      setSlot(null)
      router.refresh()
      return
    }
    toast(mode === 'book' ? 'Interview booked! Check your email for the invite.' : 'Interview rescheduled. Check your email for the updated invite.')
    setSlot(null)
    router.refresh()
  }

  return (
    <div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" role="tablist" aria-label="Days">
        {days.map((d, i) => {
          const [weekday, ...rest] = d.label.split(', ')
          return (
            <button
              key={d.key}
              role="tab"
              aria-selected={i === dayIdx}
              onClick={() => setDayIdx(i)}
              className={cx(
                'flex min-w-[92px] shrink-0 flex-col items-center rounded-xl border px-3 py-2.5 text-center transition-all',
                i === dayIdx ? 'border-brand-500 bg-brand-600 text-white shadow-[0_6px_16px_-6px_rgb(20_116_196/0.7)]' : 'border-line bg-white hover:border-brand-300',
              )}
            >
              <span className={cx('text-xs font-semibold', i === dayIdx ? 'text-brand-100' : 'text-muted')}>{weekday}</span>
              <span className="text-sm font-bold">{rest.join(', ')}</span>
              <span className={cx('mt-0.5 text-[11px]', i === dayIdx ? 'text-brand-100' : 'text-muted')}>{d.items.length} open</span>
            </button>
          )
        })}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tabpanel">
        {day.items.map((s) => (
          <button
            key={s.id}
            onClick={() => setSlot({ id: s.id, label: `${day.label} at ${s.time}` })}
            className="h-12 rounded-xl border border-line bg-white text-sm font-semibold transition-all hover:-translate-y-0.5 hover:border-brand-400 hover:text-brand-700 hover:shadow-[var(--shadow-card)]"
          >
            {s.time}
            <span className="ml-1 text-xs font-normal text-muted">· {s.duration}m</span>
          </button>
        ))}
      </div>
      <Modal
        open={!!slot}
        onClose={() => !busy && setSlot(null)}
        title={mode === 'book' ? 'Book this time?' : 'Move your interview to this time?'}
        description={
          mode === 'reschedule'
            ? `${slot?.label} (${tzName} time). You can only reschedule once, so this will be final.`
            : `${slot?.label} (${tzName} time). You can reschedule once later if you need to.`
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setSlot(null)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={busy}>
            {busy ? <Spinner /> : <CalendarCheck className="size-4" />} {mode === 'book' ? 'Book interview' : 'Reschedule'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
