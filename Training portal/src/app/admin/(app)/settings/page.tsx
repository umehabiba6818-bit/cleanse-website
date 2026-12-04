import Link from 'next/link'
import { CheckCircle2, XCircle } from 'lucide-react'
import { requireAdminPage } from '@/lib/auth/guards'
import { getSettings } from '@/lib/settings'
import { integrationStatus } from '@/lib/setup-status'
import { providerStatus } from '@/lib/calendar'
import { Card, CardHeader, PageHeader, cx } from '@/components/ui'
import { SettingsForm, type TabId } from './settings-form'

export const metadata = { title: 'Settings' }

const TABS: { id: TabId | 'integrations'; label: string }[] = [
  { id: 'job', label: 'Job page' },
  { id: 'application', label: 'Application' },
  { id: 'training', label: 'Training & tests' },
  { id: 'interviews', label: 'Interviews' },
  { id: 'emails', label: 'Emails' },
  { id: 'privacy', label: 'Privacy & access' },
  { id: 'integrations', label: 'Integrations' },
]

export default async function SettingsPage(props: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdminPage('settings.manage')
  const { tab: raw } = await props.searchParams
  const tab = TABS.find((t) => t.id === raw)?.id ?? 'job'
  const s = await getSettings()
  return (
    <div>
      <PageHeader title="Settings" description="How the portal behaves for candidates and your team. Changes apply right away." />
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Settings sections">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin/settings?tab=${t.id}`}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cx('relative -mb-px flex h-11 items-center px-3 text-sm font-semibold whitespace-nowrap', tab === t.id ? 'text-brand-700' : 'text-muted hover:text-ink')}
          >
            {t.label}
            <span className={cx('absolute inset-x-2 bottom-0 h-0.5 rounded-full', tab === t.id ? 'bg-brand-600' : 'bg-transparent')} />
          </Link>
        ))}
      </nav>
      {tab === 'integrations' ? (
        <Integrations />
      ) : (
        <SettingsForm
          key={tab}
          tab={tab}
          values={s}
          meetingStatus={{ zoom: providerStatus('zoom'), google_meet: providerStatus('google_meet') }}
        />
      )}
    </div>
  )
}

function Integrations() {
  const rows = integrationStatus()
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted">
        These services are set with environment variables on the server, never in the browser, so keys stay private. After changing them, restart the app. The status below reflects the
        current configuration; a green check means the required values are present, not that the service has been tested.
      </p>
      {rows.map((r) => (
        <Card key={r.name}>
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                {r.ok ? <CheckCircle2 className="size-5 text-emerald-500" /> : <XCircle className="size-5 text-slate-300" />} {r.name}
              </span>
            }
            description={r.status}
          />
          {!r.ok && (
            <div className="px-5 py-4 sm:px-6">
              <div className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Needed</div>
              <ul className="space-y-1">
                {r.needs.map((n) => (
                  <li key={n} className="font-mono text-[13px]">
                    {n}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      ))}
    </div>
  )
}
