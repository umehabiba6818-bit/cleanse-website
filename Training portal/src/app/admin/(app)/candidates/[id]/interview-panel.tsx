'use client'

import { useState } from 'react'
import { AlertTriangle, CalendarX, CheckCircle2, Link2, PauseCircle, Video, XCircle } from 'lucide-react'
import { Alert, Badge, Button, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { cancelBooking, decideInterview, saveInterviewNotes, updateMeetingLink } from '../../_actions/interviews'
import { useAction } from '../../_components/use-action'

export type InterviewView = {
  id: string
  when: string
  durationMin: number
  status: 'booked' | 'cancelled' | 'completed'
  meetingUrl: string | null
  provider: string
  meetingError: string | null
  rescheduleCount: number
  notes: string | null
  decision: 'hired' | 'rejected' | 'on_hold' | null
  decidedBy: string | null
  decidedAt: string | null
  isPast: boolean
}

const PROVIDER: Record<string, string> = { zoom: 'Zoom', google_meet: 'Google Meet', static: 'Fixed link', manual: 'Added by admin', none: 'No link' }

export function InterviewPanel({
  iv,
  perms,
  emailOn,
}: {
  iv: InterviewView
  perms: { manage: boolean; notes: boolean; decide: boolean }
  emailOn: Record<'hired' | 'rejected' | 'on_hold', boolean>
}) {
  const { exec, pending } = useAction()
  const [notes, setNotes] = useState(iv.notes ?? '')
  const [link, setLink] = useState(iv.meetingUrl ?? '')
  const [dialog, setDialog] = useState<null | 'link' | 'cancel' | 'hired' | 'rejected' | 'on_hold'>(null)
  const [notify, setNotify] = useState(true)
  const dirty = notes !== (iv.notes ?? '')

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-4 rounded-2xl border border-line bg-gradient-to-br from-brand-50/70 to-white p-5">
        <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
          <Video className="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold">{iv.when}</span>
            {iv.status === 'booked' && <Badge tone={iv.isPast ? 'amber' : 'blue'}>{iv.isPast ? 'Awaiting decision' : 'Booked'}</Badge>}
            {iv.status === 'completed' && <Badge tone="green">Completed</Badge>}
            {iv.status === 'cancelled' && <Badge tone="neutral">Cancelled</Badge>}
          </div>
          <div className="mt-1 text-sm text-muted">
            {iv.durationMin} minutes · {PROVIDER[iv.provider] ?? iv.provider}
            {iv.rescheduleCount > 0 && ` · Rescheduled ${iv.rescheduleCount}×`}
          </div>
          {iv.meetingUrl ? (
            <a href={iv.meetingUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex max-w-full items-center gap-1.5 truncate text-sm font-semibold text-brand-700 hover:underline">
              <Link2 className="size-4 shrink-0" /> {iv.meetingUrl}
            </a>
          ) : (
            iv.status === 'booked' && (
              <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-amber-800">
                <AlertTriangle className="size-4" /> No meeting link yet.
              </p>
            )
          )}
        </div>
        {iv.status === 'booked' && perms.manage && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setDialog('link')}>
              <Link2 className="size-4" /> {iv.meetingUrl ? 'Change link' : 'Add link'}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDialog('cancel')}>
              <CalendarX className="size-4" /> Cancel booking
            </Button>
          </div>
        )}
      </div>

      {iv.meetingError && iv.status === 'booked' && (
        <Alert tone="warning" title="The meeting link couldn’t be created automatically">
          {iv.meetingError}. Add a link manually so the candidate receives it.
        </Alert>
      )}

      <div>
        <label htmlFor="iv-notes" className="label">
          Interview notes
        </label>
        <textarea
          id="iv-notes"
          rows={6}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          readOnly={!perms.notes}
          className="input min-h-0 py-2.5 text-sm leading-relaxed"
          placeholder={perms.notes ? 'Questions asked, answers, impressions…' : 'No notes yet.'}
        />
        {perms.notes && (
          <div className="mt-2 flex items-center justify-end gap-3">
            {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
            <Button size="sm" variant="secondary" disabled={pending || !dirty} onClick={() => exec(() => saveInterviewNotes(iv.id, notes))}>
              {pending && <Spinner />} Save notes
            </Button>
          </div>
        )}
      </div>

      {iv.decision ? (
        <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <CheckCircle2 className="size-4 text-emerald-600" />
          Decision: <strong>{iv.decision === 'hired' ? 'Hired' : iv.decision === 'rejected' ? 'Rejected' : 'On hold'}</strong>
          {iv.decidedBy && (
            <span className="text-muted">
              by {iv.decidedBy}, {iv.decidedAt}
            </span>
          )}
        </div>
      ) : (
        perms.decide &&
        iv.status !== 'cancelled' && (
          <div className="rounded-2xl border border-line p-4">
            <div className="text-sm font-semibold">Decision</div>
            <p className="mt-0.5 text-sm text-muted">Records the outcome, moves the candidate and (optionally) emails them.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="success" onClick={() => setDialog('hired')}>
                <CheckCircle2 className="size-4" /> Hired
              </Button>
              <Button variant="secondary" onClick={() => setDialog('on_hold')}>
                <PauseCircle className="size-4" /> On hold
              </Button>
              <Button variant="secondary" className="text-red-600" onClick={() => setDialog('rejected')}>
                <XCircle className="size-4" /> Rejected
              </Button>
            </div>
          </div>
        )
      )}

      <Modal open={dialog === 'link'} onClose={() => setDialog(null)} title="Meeting link" description="The candidate gets an email with the new link and an updated calendar invite.">
        <input type="url" value={link} onChange={(e) => setLink(e.target.value)} className="input" placeholder="https://" aria-label="Meeting link" />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDialog(null)}>
            Cancel
          </Button>
          <Button
            disabled={pending || !link.trim()}
            onClick={async () => {
              const r = await exec(() => updateMeetingLink(iv.id, link))
              if (r !== undefined) setDialog(null)
            }}
          >
            {pending && <Spinner />} Save and send
          </Button>
        </div>
      </Modal>

      <Modal open={dialog === 'cancel'} onClose={() => setDialog(null)} title="Cancel this booking?" description="The time slot opens up again. The candidate stays in the Interview stage and can pick a new time.">
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 text-sm hover:bg-slate-50">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
          <span>
            <span className="font-semibold">Email the candidate</span>
            <span className="block text-muted">Sends “Please pick a new interview time” with a calendar cancellation.</span>
          </span>
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDialog(null)}>
            Keep booking
          </Button>
          <Button
            variant="danger"
            disabled={pending}
            onClick={async () => {
              const r = await exec(() => cancelBooking(iv.id, notify))
              if (r !== undefined) setDialog(null)
            }}
          >
            {pending && <Spinner />} Cancel booking
          </Button>
        </div>
      </Modal>

      {(['hired', 'rejected', 'on_hold'] as const).map((d) => (
        <Modal
          key={d}
          open={dialog === d}
          onClose={() => setDialog(null)}
          title={d === 'hired' ? 'Mark as hired?' : d === 'rejected' ? 'Reject after interview?' : 'Put on hold?'}
          description="The candidate moves to this stage and the change is saved in their history."
        >
          {emailOn[d] ? (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 text-sm hover:bg-slate-50">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
              <span>
                <span className="font-semibold">Email the candidate</span>
                <span className="block text-muted">Uses the “{d === 'hired' ? 'Hired' : d === 'rejected' ? 'Rejected' : 'On hold'}” email template.</span>
              </span>
            </label>
          ) : (
            <p className="rounded-xl bg-slate-50 p-3.5 text-sm text-muted">This email template is switched off, so no email is sent.</p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant={d === 'rejected' ? 'danger' : d === 'hired' ? 'success' : 'primary'}
              disabled={pending}
              onClick={async () => {
                const r = await exec(() => decideInterview(iv.id, d, emailOn[d] && notify))
                if (r !== undefined) setDialog(null)
              }}
              className={cx()}
            >
              {pending && <Spinner />} Confirm
            </Button>
          </div>
        </Modal>
      ))}
    </div>
  )
}
