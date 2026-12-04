'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CalendarClock, ChevronDown, KeyRound, MoreHorizontal, Trash2 } from 'lucide-react'
import { Button, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { STAGES, STAGE_LABELS, type Stage } from '@/lib/constants'
import { deleteCandidate, setTrainingDeadline } from '../../_actions/candidates'
import { MoveDialog, type MoveRequest } from '../../_components/move-dialog'
import { useAction } from '../../_components/use-action'
import { useLoginLink } from './login-link'

const DOT: Record<Stage, string> = {
  applied: 'bg-brand-500',
  training: 'bg-teal-500',
  tests_submitted: 'bg-amber-500',
  interview: 'bg-cyan-500',
  hired: 'bg-emerald-500',
  rejected: 'bg-red-500',
  on_hold: 'bg-slate-400',
}

function useClickAway(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open, close])
  return ref
}

export function ProfileActions({
  candidate,
  perms,
  enabledTemplates,
  rejectionDelayHours,
  deadline,
  emailOn,
}: {
  candidate: { id: string; name: string; stage: Stage; hasPassword: boolean }
  perms: { move: boolean; delete: boolean; deadline: boolean }
  enabledTemplates: Record<string, boolean>
  rejectionDelayHours: number
  deadline: { date: string; time: string } | null
  emailOn: boolean
}) {
  const loginLink = useLoginLink(candidate, emailOn)
  const [request, setRequest] = useState<MoveRequest | null>(null)
  const [stageOpen, setStageOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [dialog, setDialog] = useState<'delete' | 'deadline' | null>(null)
  const stageRef = useClickAway(stageOpen, () => setStageOpen(false))
  const moreRef = useClickAway(moreOpen, () => setMoreOpen(false))
  const { exec, pending } = useAction()
  const router = useRouter()
  const [confirmName, setConfirmName] = useState('')
  const [dl, setDl] = useState(deadline ?? { date: '', time: '17:00' })

  const showMore = perms.delete || perms.deadline
  return (
    <>
      {perms.move && (
        <div ref={stageRef} className="relative">
          <Button onClick={() => setStageOpen((o) => !o)} aria-haspopup="menu" aria-expanded={stageOpen}>
            Move to stage <ChevronDown className="size-4" />
          </Button>
          {stageOpen && (
            <div role="menu" className="absolute right-0 z-30 mt-2 w-56 animate-fade-in overflow-hidden rounded-xl border border-line bg-white py-1 shadow-[var(--shadow-lift)]">
              {STAGES.map((s) => (
                <button
                  key={s}
                  role="menuitem"
                  disabled={s === candidate.stage}
                  onClick={() => {
                    setStageOpen(false)
                    setRequest({ candidateId: candidate.id, name: candidate.name, from: candidate.stage, to: s })
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm hover:bg-slate-50 disabled:cursor-default disabled:bg-slate-50 disabled:font-semibold"
                >
                  <span className={cx('size-2 rounded-full', DOT[s])} />
                  {STAGE_LABELS[s]}
                  {s === candidate.stage && <span className="ml-auto text-xs font-normal text-muted">Current</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {showMore && (
        <div ref={moreRef} className="relative">
          <Button variant="secondary" onClick={() => setMoreOpen((o) => !o)} aria-label="More actions" aria-haspopup="menu" aria-expanded={moreOpen}>
            <MoreHorizontal className="size-4" />
          </Button>
          {moreOpen && (
            <div role="menu" className="absolute right-0 z-30 mt-2 w-64 animate-fade-in overflow-hidden rounded-xl border border-line bg-white py-1 shadow-[var(--shadow-lift)]">
              {perms.deadline && (
                <>
                  <MenuItem
                    icon={<KeyRound className="size-4" />}
                    onClick={async () => {
                      setMoreOpen(false)
                      await loginLink.trigger()
                    }}
                  >
                    {loginLink.label}
                  </MenuItem>
                  {candidate.stage === 'training' && (
                    <MenuItem
                      icon={<CalendarClock className="size-4" />}
                      onClick={() => {
                        setMoreOpen(false)
                        setDialog('deadline')
                      }}
                    >
                      Change training deadline
                    </MenuItem>
                  )}
                </>
              )}
              {perms.delete && (
                <MenuItem
                  danger
                  icon={<Trash2 className="size-4" />}
                  onClick={() => {
                    setMoreOpen(false)
                    setDialog('delete')
                  }}
                >
                  Delete candidate and files
                </MenuItem>
              )}
            </div>
          )}
        </div>
      )}

      <MoveDialog request={request} enabledTemplates={enabledTemplates} rejectionDelayHours={rejectionDelayHours} onClose={() => setRequest(null)} />
      {loginLink.modal}

      <Modal open={dialog === 'deadline'} onClose={() => setDialog(null)} title="Change training deadline" description="Times are in Toronto time. The reminder email is sent again before the new deadline.">
        <div className="flex gap-2">
          <input type="date" className="input" value={dl.date} onChange={(e) => setDl({ ...dl, date: e.target.value })} aria-label="Date" />
          <input type="time" className="input w-36" value={dl.time} onChange={(e) => setDl({ ...dl, time: e.target.value })} aria-label="Time" />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDialog(null)}>
            Cancel
          </Button>
          <Button
            disabled={pending || !dl.date}
            onClick={async () => {
              const r = await exec(() => setTrainingDeadline(candidate.id, dl.date, dl.time))
              if (r !== undefined) setDialog(null)
            }}
          >
            {pending && <Spinner />} Save deadline
          </Button>
        </div>
      </Modal>

      <Modal
        open={dialog === 'delete'}
        onClose={() => !pending && setDialog(null)}
        title={`Delete ${candidate.name}?`}
        description="This permanently removes their application, recordings, résumé, test answers, notes and history. It can’t be undone."
      >
        <label className="label" htmlFor="confirm-name">
          Type their full name to confirm
        </label>
        <input id="confirm-name" className="input" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} autoComplete="off" />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDialog(null)} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={pending || confirmName.trim().toLowerCase() !== candidate.name.trim().toLowerCase()}
            onClick={async () => {
              const r = await exec(() => deleteCandidate(candidate.id), { refresh: false })
              if (r !== undefined) router.replace('/admin/candidates')
            }}
          >
            {pending && <Spinner />} Delete permanently
          </Button>
        </div>
      </Modal>
    </>
  )
}

function MenuItem({ children, icon, onClick, danger }: { children: React.ReactNode; icon: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button role="menuitem" onClick={onClick} className={cx('flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm hover:bg-slate-50', danger ? 'text-red-600' : 'text-ink')}>
      <span className={danger ? 'text-red-500' : 'text-muted'}>{icon}</span>
      {children}
    </button>
  )
}
