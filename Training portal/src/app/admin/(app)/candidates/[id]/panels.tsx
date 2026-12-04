'use client'

import { useState } from 'react'
import { MessageSquarePlus, RotateCw, Trash2 } from 'lucide-react'
import { Avatar, Badge, Button, STAGE_TONES, cx } from '@/components/ui'
import { ScorePicker, Spinner, StarRating } from '@/components/client-ui'
import { STAGE_LABELS, type Stage } from '@/lib/constants'
import { addNote, deleteNote, rateStage, scoreRoleplay } from '../../_actions/candidates'
import { resendEmails } from '../../_actions/emails'
import { useAction } from '../../_components/use-action'

/* ------------------------------------------------------------------ */
/* Notes                                                               */
/* ------------------------------------------------------------------ */

export type NoteView = { id: string; author: string; mine: boolean; stage: Stage; body: string; at: string; atLabel: string }

export function NotesPanel({ candidateId, notes, canWrite, isOwner, compact }: { candidateId: string; notes: NoteView[]; canWrite: boolean; isOwner: boolean; compact?: boolean }) {
  const [body, setBody] = useState('')
  const { exec, pending } = useAction()
  const shown = compact ? notes.slice(0, 3) : notes
  return (
    <div>
      {canWrite && (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const r = await exec(() => addNote(candidateId, body))
            if (r !== undefined) setBody('')
          }}
          className="mb-4"
        >
          <label htmlFor={`note-${compact ? 'c' : 'f'}`} className="sr-only">
            Add a note
          </label>
          <textarea
            id={`note-${compact ? 'c' : 'f'}`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={compact ? 2 : 3}
            className="input min-h-0 py-2 text-sm"
            placeholder="Add a note for your team…"
          />
          <div className="mt-2 flex justify-end">
            <Button size="sm" type="submit" disabled={pending || !body.trim()}>
              {pending ? <Spinner /> : <MessageSquarePlus className="size-4" />} Add note
            </Button>
          </div>
        </form>
      )}
      {shown.length ? (
        <ul className="space-y-3">
          {shown.map((n) => (
            <li key={n.id} className="group rounded-xl border border-line bg-white p-3">
              <div className={cx('flex gap-2 text-xs', compact ? 'items-start' : 'items-center')}>
                <Avatar name={n.author} size={22} />
                {compact ? (
                  // Narrow sidebar: name on one line, stage and time on the next.
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{n.author}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-muted">
                      <Badge tone={STAGE_TONES[n.stage]} className="!py-0 text-[10px]">
                        {STAGE_LABELS[n.stage]}
                      </Badge>
                      <time dateTime={n.at} title={n.atLabel}>
                        {n.atLabel}
                      </time>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="font-semibold">{n.author}</span>
                    <Badge tone={STAGE_TONES[n.stage]} className="!py-0 text-[10px]">
                      {STAGE_LABELS[n.stage]}
                    </Badge>
                    <time className="ml-auto text-muted" dateTime={n.at} title={n.atLabel}>
                      {n.atLabel}
                    </time>
                  </>
                )}
                {(n.mine || isOwner) && !compact && (
                  <button
                    onClick={() => exec(() => deleteNote(n.id))}
                    className="rounded p-1 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 hover:text-red-600 focus-visible:opacity-100"
                    aria-label="Delete note"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{n.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No notes yet.</p>
      )}
      {compact && notes.length > 3 && <p className="mt-3 text-xs text-muted">+{notes.length - 3} more in the Notes tab</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Stage ratings                                                       */
/* ------------------------------------------------------------------ */

export function StageRating({ candidateId, stage, mine, canRate }: { candidateId: string; stage: Stage; mine: number | null; canRate: boolean }) {
  const [value, setValue] = useState(mine)
  const { exec } = useAction()
  return (
    <StarRating
      value={value}
      readOnly={!canRate}
      label={`Your rating for ${STAGE_LABELS[stage]}`}
      onChange={async (v) => {
        const prev = value
        setValue(v)
        const r = await exec(() => rateStage(candidateId, stage, v))
        if (r === undefined) setValue(prev)
      }}
    />
  )
}

/* ------------------------------------------------------------------ */
/* Roleplay scoring                                                    */
/* ------------------------------------------------------------------ */

export function RoleplayScoreForm({
  responseId,
  initial,
}: {
  responseId: string
  initial: { tone: number; accuracy: number; problemSolving: number; comment: string | null } | null
}) {
  const [tone, setTone] = useState<number | null>(initial?.tone ?? null)
  const [accuracy, setAccuracy] = useState<number | null>(initial?.accuracy ?? null)
  const [ps, setPs] = useState<number | null>(initial?.problemSolving ?? null)
  const [comment, setComment] = useState(initial?.comment ?? '')
  const { exec, pending } = useAction()
  const ready = tone && accuracy && ps
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (!ready) return
        await exec(() => scoreRoleplay(responseId, { tone: tone!, accuracy: accuracy!, problemSolving: ps!, comment }))
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ['Tone', tone, setTone, 'tone'],
            ['Accuracy', accuracy, setAccuracy, 'accuracy'],
            ['Problem-solving', ps, setPs, 'ps'],
          ] as const
        ).map(([label, v, set, key]) => (
          <div key={key}>
            <div className="mb-1.5 text-xs font-semibold text-muted">{label}</div>
            <ScorePicker name={`${responseId}-${key}`} label={label} value={v} onChange={set} />
          </div>
        ))}
      </div>
      <div>
        <label htmlFor={`c-${responseId}`} className="mb-1.5 block text-xs font-semibold text-muted">
          Comment
        </label>
        <textarea id={`c-${responseId}`} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} className="input min-h-0 py-2 text-sm" placeholder="What stood out? What could be better?" />
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted">1 = poor, 5 = excellent.</p>
        <Button size="sm" type="submit" disabled={pending || !ready}>
          {pending && <Spinner />} {initial ? 'Update score' : 'Save score'}
        </Button>
      </div>
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Email log                                                           */
/* ------------------------------------------------------------------ */

export type EmailView = { id: string; subject: string; to: string; status: string; error: string | null; at: string; sentAt: string | null }

const EMAIL_STATUS: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'neutral' | 'blue' }> = {
  sent: { label: 'Sent', tone: 'green' },
  queued: { label: 'Queued', tone: 'blue' },
  failed: { label: 'Failed', tone: 'red' },
  not_configured: { label: 'Not sent: no email provider', tone: 'amber' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export function EmailLog({ emails, canResend }: { emails: EmailView[]; canResend: boolean }) {
  const { exec, pending } = useAction()
  if (!emails.length) return <p className="text-sm text-muted">No emails yet.</p>
  return (
    <ul className="divide-y divide-line">
      {emails.map((e) => {
        const st = EMAIL_STATUS[e.status] ?? { label: e.status, tone: 'neutral' as const }
        return (
          <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{e.subject}</div>
              <div className="text-xs text-muted">
                To {e.to} · {e.sentAt ?? e.at}
                {e.error && e.status !== 'sent' && <span className={cx('ml-1', e.status === 'failed' && 'text-red-600')}>· {e.error}</span>}
              </div>
            </div>
            <Badge tone={st.tone}>{st.label}</Badge>
            {canResend && ['failed', 'not_configured'].includes(e.status) && (
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => exec(() => resendEmails([e.id]))}>
                <RotateCw className="size-3.5" /> Retry
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
