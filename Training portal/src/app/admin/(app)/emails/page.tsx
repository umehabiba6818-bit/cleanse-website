import Link from 'next/link'
import { count, desc, eq, inArray } from 'drizzle-orm'
import { ChevronRight, Mail, Users } from 'lucide-react'
import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { emailOutbox } from '@/lib/db/schema'
import { TEMPLATE_DEFS } from '@/lib/email/templates'
import { templateEnabledMap } from '@/lib/admin-queries'
import { emailConfigured } from '@/lib/env'
import { fmtDateTime } from '@/lib/format'
import { Alert, Badge, Card, CardHeader, PageHeader, cx } from '@/components/ui'
import { OutboxTable } from './outbox-table'

export const metadata = { title: 'Emails' }

export default async function EmailsPage(props: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  const admin = await requireAdminPage('candidates.view')
  const canEdit = await adminCan(admin, 'emails.manage')
  const { tab: rawTab, status } = await props.searchParams
  const tab = rawTab === 'outbox' ? 'outbox' : 'templates'
  const email = emailConfigured()
  const db = await getDb()
  const enabled = await templateEnabledMap()
  const counts = await db.select({ status: emailOutbox.status, n: count() }).from(emailOutbox).groupBy(emailOutbox.status)
  const n = (s: string) => Number(counts.find((c) => c.status === s)?.n ?? 0)
  const STATUSES = ['queued', 'sent', 'not_configured', 'failed', 'cancelled'] as const
  const statusFilter = STATUSES.find((s) => s === status)
  const outbox =
    tab === 'outbox'
      ? await db
          .select()
          .from(emailOutbox)
          .where(statusFilter ? eq(emailOutbox.status, statusFilter) : inArray(emailOutbox.status, [...STATUSES]))
          .orderBy(desc(emailOutbox.createdAt))
          .limit(300)
      : []

  return (
    <div>
      <PageHeader title="Emails" description="Every automatic email the portal sends. Edit the wording, switch emails on or off, and check what was delivered." />
      {!email.ok && (
        <Alert tone="warning" title="No email provider is connected" className="mb-5">
          Emails are prepared and kept in the outbox with the status “Not sent”, but nothing is delivered yet. {email.reason}.{' '}
          {canEdit && (
            <Link href="/admin/settings?tab=integrations" className="font-semibold underline">
              See what’s needed
            </Link>
          )}
        </Alert>
      )}
      <nav className="mb-5 flex gap-1 border-b border-line" aria-label="Email sections">
        {[
          ['templates', 'Templates'],
          ['outbox', 'Outbox'],
        ].map(([id, label]) => (
          <Link
            key={id}
            href={`/admin/emails?tab=${id}`}
            aria-current={tab === id ? 'page' : undefined}
            className={cx('relative -mb-px flex h-11 items-center gap-2 px-3 text-sm font-semibold', tab === id ? 'text-brand-700' : 'text-muted hover:text-ink')}
          >
            {label}
            {id === 'outbox' && n('not_configured') + n('failed') > 0 && <Badge tone="amber">{n('not_configured') + n('failed')} not sent</Badge>}
            <span className={cx('absolute inset-x-2 bottom-0 h-0.5 rounded-full', tab === id ? 'bg-brand-600' : 'bg-transparent')} />
          </Link>
        ))}
      </nav>

      {tab === 'templates' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {(['candidate', 'admin'] as const).map((aud) => (
            <Card key={aud}>
              <CardHeader title={aud === 'candidate' ? 'Emails to candidates' : 'Emails to your team'} description={aud === 'candidate' ? 'Sent automatically as candidates move through hiring.' : 'Alerts for owners and reviewers who have email notifications on.'} />
              <ul className="divide-y divide-line">
                {TEMPLATE_DEFS.filter((t) => t.audience === aud).map((t) => (
                  <li key={t.key}>
                    <Link href={`/admin/emails/${t.key}`} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50 sm:px-6">
                      <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', enabled[t.key] ? 'bg-brand-50 text-brand-600' : 'bg-slate-100 text-slate-400')}>
                        {aud === 'candidate' ? <Mail className="size-4" /> : <Users className="size-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{t.name}</span>
                        <span className="block truncate text-xs text-muted">When: {t.trigger}</span>
                      </span>
                      {!enabled[t.key] && <Badge>Off</Badge>}
                      <ChevronRight className="size-4 text-slate-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2 text-sm">
            {[['', 'All'] as const, ...STATUSES.map((s) => [s, LABELS[s]] as const)].map(([s, label]) => (
              <Link
                key={s || 'all'}
                href={`/admin/emails?tab=outbox${s ? `&status=${s}` : ''}`}
                className={cx('rounded-full border px-3 py-1 font-semibold', (statusFilter ?? '') === s ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-muted hover:text-ink')}
              >
                {label}
                {s && <span className="ml-1.5 opacity-70">{n(s)}</span>}
              </Link>
            ))}
          </div>
          <OutboxTable
            canResend={canEdit}
            rows={outbox.map((e) => ({
              id: e.id,
              to: e.toName ? `${e.toName} <${e.toEmail}>` : e.toEmail,
              subject: e.subject,
              template: TEMPLATE_DEFS.find((t) => t.key === e.templateKey)?.name ?? e.templateKey,
              status: e.status,
              error: e.error,
              when: fmtDateTime(e.sentAt ?? e.createdAt),
              scheduled: e.status === 'queued' && e.sendAfter.getTime() > Date.now() ? fmtDateTime(e.sendAfter) : null,
              candidateId: e.candidateId,
              hasIcs: !!e.ics,
            }))}
          />
        </>
      )}
    </div>
  )
}

const LABELS: Record<string, string> = { queued: 'Queued', sent: 'Sent', not_configured: 'Not sent', failed: 'Failed', cancelled: 'Cancelled' }
