'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CalendarDays, Inbox, RotateCw } from 'lucide-react'
import { Badge, Button, EmptyState } from '@/components/ui'
import { resendEmails } from '../_actions/emails'
import { useAction } from '../_components/use-action'

type Row = { id: string; to: string; subject: string; template: string; status: string; error: string | null; when: string; scheduled: string | null; candidateId: string | null; hasIcs: boolean }

const TONE: Record<string, 'green' | 'blue' | 'amber' | 'red' | 'neutral'> = { sent: 'green', queued: 'blue', not_configured: 'amber', failed: 'red', cancelled: 'neutral' }
const LABEL: Record<string, string> = { sent: 'Sent', queued: 'Queued', not_configured: 'Not sent', failed: 'Failed', cancelled: 'Cancelled' }

export function OutboxTable({ rows, canResend }: { rows: Row[]; canResend: boolean }) {
  const { exec, pending } = useAction()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const retryable = rows.filter((r) => r.status === 'failed' || r.status === 'not_configured')
  if (!rows.length) return <EmptyState icon={<Inbox className="size-6" />} title="No emails here" />
  return (
    <div className="card overflow-hidden">
      {canResend && retryable.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 text-sm">
          <span className="text-muted">{retryable.length} not delivered</span>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => exec(() => resendEmails((sel.size ? [...sel] : retryable.map((r) => r.id)).slice(0, 500)))}>
            <RotateCw className="size-3.5" /> {sel.size ? `Retry ${sel.size} selected` : 'Retry all not delivered'}
          </Button>
          <span className="text-xs text-muted">Retrying without a connected provider marks them “Not sent” again.</span>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-line bg-slate-50/70 text-left text-xs font-semibold tracking-wide text-muted uppercase">
            <tr>
              {canResend && <th className="w-10 px-3" />}
              <th className="px-3 py-2.5">Email</th>
              <th className="px-3 py-2.5">To</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">When</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id} className="align-top hover:bg-slate-50/60">
                {canResend && (
                  <td className="px-3 py-3">
                    {(r.status === 'failed' || r.status === 'not_configured') && (
                      <input
                        type="checkbox"
                        className="size-4 accent-brand-600"
                        aria-label={`Select ${r.subject}`}
                        checked={sel.has(r.id)}
                        onChange={(e) =>
                          setSel((s) => {
                            const n = new Set(s)
                            if (e.target.checked) n.add(r.id)
                            else n.delete(r.id)
                            return n
                          })
                        }
                      />
                    )}
                  </td>
                )}
                <td className="px-3 py-3">
                  <div className="font-semibold">{r.subject}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                    {r.template}
                    {r.hasIcs && (
                      <span className="inline-flex items-center gap-0.5" title="Includes a calendar invite">
                        <CalendarDays className="size-3" /> invite
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-3 text-xs break-all text-muted">
                  {r.candidateId ? (
                    <Link href={`/admin/candidates/${r.candidateId}?tab=history`} className="hover:text-brand-700 hover:underline">
                      {r.to}
                    </Link>
                  ) : (
                    r.to
                  )}
                </td>
                <td className="px-3 py-3">
                  <Badge tone={TONE[r.status] ?? 'neutral'}>{LABEL[r.status] ?? r.status}</Badge>
                  {r.error && r.status !== 'sent' && <div className="mt-1 max-w-[260px] text-xs text-muted">{r.error}</div>}
                </td>
                <td className="px-3 py-3 text-xs whitespace-nowrap text-muted">{r.scheduled ? `Scheduled ${r.scheduled}` : r.when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
