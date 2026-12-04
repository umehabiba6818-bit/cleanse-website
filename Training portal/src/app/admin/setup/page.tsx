import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/public-shell'
import { SetupForm } from '@/components/auth-forms'
import { Alert } from '@/components/ui'
import { getDb } from '@/lib/db'
import { adminUsers } from '@/lib/db/schema'
import { setupToken } from '@/lib/env'

export const metadata: Metadata = { title: 'Set up the hiring portal', robots: { index: false } }

export default async function SetupPage() {
  const db = await getDb()
  if ((await db.$count(adminUsers)) > 0) redirect('/admin/login')
  return (
    <AuthShell title="Set up the hiring portal" subtitle="Create the first Owner account. You can invite the rest of your team afterwards.">
      {setupToken() ? (
        <SetupForm />
      ) : (
        <Alert tone="warning" title="Setup token needed">
          Add <code className="rounded bg-amber-100 px-1">SETUP_TOKEN=some-long-random-value</code> to the server&apos;s <code>.env</code> file and restart the
          server. Then reload this page.
        </Alert>
      )}
    </AuthShell>
  )
}
