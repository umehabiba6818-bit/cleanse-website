import Link from 'next/link'
import { requireCandidatePage } from '@/lib/auth/guards'
import { getSettings } from '@/lib/settings'
import { Card, CardHeader, KeyValue, PageHeader } from '@/components/ui'
import { ChangePasswordForm } from '@/components/auth-forms'
import { fmtDate } from '@/lib/format'

export default async function AccountPage() {
  const c = await requireCandidatePage()
  const s = await getSettings()
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow="Account" title="Your account" />
      <Card>
        <CardHeader title="Your details" description={`Applied ${fmtDate(c.createdAt)}`} />
        <div className="p-5 sm:p-6">
          <KeyValue
            items={[
              { label: 'Name', value: c.fullName },
              { label: 'Email (login)', value: c.email },
              { label: 'Phone', value: c.phone },
              ...(c.area ? [{ label: 'Area', value: c.area }] : []),
            ]}
          />
          <p className="mt-5 text-sm text-muted">
            Need to change your details, or want your information deleted?{' '}
            {s.privacy_contact_email ? (
              <>
                Email{' '}
                <a href={`mailto:${s.privacy_contact_email}`} className="font-semibold text-brand-700 underline">
                  {s.privacy_contact_email}
                </a>
                .
              </>
            ) : (
              'Reply to any email from our hiring team.'
            )}{' '}
            <Link href="/careers/privacy" className="font-semibold text-brand-700 underline">
              Privacy notice
            </Link>
          </p>
        </div>
      </Card>
      <Card>
        <CardHeader title="Change password" />
        <div className="max-w-md p-5 sm:p-6">
          <ChangePasswordForm audience="candidate" />
        </div>
      </Card>
    </div>
  )
}
