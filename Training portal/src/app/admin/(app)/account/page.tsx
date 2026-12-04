import { requireAdminPage } from '@/lib/auth/guards'
import { Card, CardHeader, PageHeader } from '@/components/ui'
import { ChangePasswordForm } from '@/components/auth-forms'
import { AccountForm } from './account-form'

export const metadata = { title: 'Your account' }

export default async function AdminAccount() {
  const a = await requireAdminPage()
  return (
    <div className="max-w-2xl">
      <PageHeader title="Your account" />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Profile" description={a.email} />
          <div className="p-5 sm:p-6">
            <AccountForm id={a.id} name={a.name} notifications={a.receivesNotifications} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Password" />
          <div className="p-5 sm:p-6">
            <ChangePasswordForm audience="admin" />
          </div>
        </Card>
      </div>
    </div>
  )
}
