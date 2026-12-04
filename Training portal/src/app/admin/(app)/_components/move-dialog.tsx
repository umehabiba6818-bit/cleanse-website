'use client'

import { useEffect, useState } from 'react'
import { Mail, MailX } from 'lucide-react'
import { Button } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { STAGE_LABELS, type Stage } from '@/lib/constants'
import { moveStage } from '../_actions/candidates'
import { useAction } from './use-action'

/** Which email a move sends. Keys match the email templates. */
export const STAGE_EMAIL: Partial<Record<Stage, { key: string; label: string }>> = {
  training: { key: 'moved_to_training', label: 'the training invitation with their login link and deadline' },
  interview: { key: 'invited_to_interview', label: 'the interview invitation with the booking link' },
  rejected: { key: 'rejected', label: 'the rejection email' },
  hired: { key: 'hired', label: 'the welcome email' },
  on_hold: { key: 'on_hold', label: 'the on-hold email' },
}

export type MoveRequest = { candidateId: string; name: string; from: Stage; to: Stage }

export function MoveDialog({
  request,
  enabledTemplates,
  rejectionDelayHours,
  onClose,
  onDone,
}: {
  request: MoveRequest | null
  enabledTemplates: Record<string, boolean>
  rejectionDelayHours: number
  onClose: () => void
  onDone?: (ok: boolean) => void
}) {
  const { exec, pending } = useAction()
  const [send, setSend] = useState(true)
  const [note, setNote] = useState('')
  useEffect(() => {
    setSend(true)
    setNote('')
  }, [request])
  if (!request) return <Modal open={false} onClose={onClose} title="">{null}</Modal>
  const email = STAGE_EMAIL[request.to]
  const enabled = email ? enabledTemplates[email.key] !== false : false
  const destructive = request.to === 'rejected'
  return (
    <Modal
      open
      onClose={() => {
        if (pending) return
        onClose()
        onDone?.(false)
      }}
      title={`Move ${request.name} to ${STAGE_LABELS[request.to]}?`}
      description={`From ${STAGE_LABELS[request.from]}. The change is saved in their history.`}
    >
      <div className="space-y-4">
        {email ? (
          enabled ? (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 hover:bg-slate-50">
              <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
              <span className="text-sm">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Mail className="size-4 text-brand-600" /> Email the candidate
                </span>
                <span className="mt-0.5 block text-muted">
                  Sends {email.label}.
                  {request.to === 'rejected' && rejectionDelayHours > 0 && ` It goes out after ${rejectionDelayHours} hours, and is cancelled if you move them back first.`}
                </span>
              </span>
            </label>
          ) : (
            <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3.5 text-sm text-muted">
              <MailX className="mt-0.5 size-4 shrink-0" /> The “{STAGE_LABELS[request.to]}” email is switched off in Emails, so no email is sent.
            </p>
          )
        ) : (
          <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3.5 text-sm text-muted">
            <MailX className="mt-0.5 size-4 shrink-0" /> No email is sent for this move.
          </p>
        )}
        <div>
          <label htmlFor="move-note" className="label">
            Note <span className="ml-1 text-xs font-normal text-muted">Optional, visible to your team only</span>
          </label>
          <textarea id="move-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="input min-h-0 py-2" placeholder="Why this move?" />
        </div>
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              onClose()
              onDone?.(false)
            }}
          >
            Cancel
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            disabled={pending}
            onClick={async () => {
              const res = await exec(() => moveStage(request.candidateId, request.to, { note, sendEmail: enabled && send }))
              onDone?.(res !== undefined)
              if (res !== undefined) onClose()
            }}
          >
            {pending && <Spinner />}
            Move to {STAGE_LABELS[request.to]}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
