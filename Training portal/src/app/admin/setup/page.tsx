import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/public-shell'
import { SetupForm } from '@/components/auth-forms'
import { Alert } from '@/components/ui'
import { getDb } from '@/lib/db'
import { adminUsers } from '@/lib/db/schema'
import { builtInSetupKeyOk, setupToken } from '@/lib/env'

export const metadata: Metadata = { title: 'Set up the hiring portal', robots: { index: false }, referrer: 'no-referrer' }

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ key?: string | string[] }> }) {
  const db = await getDb()
  if ((await db.$count(adminUsers)) > 0) redirect('/admin/login')
  const k = (await searchParams).key
  const key = typeof k === 'string' && builtInSetupKeyOk(k) ? k : null
  return (
    <AuthShell title="Set up the hiring portal" subtitle="Create the first Owner account. You can invite the rest of your team afterwards.">
      {key ? (
        <SetupForm setupKey={key} />
      ) : setupToken() ? (
        <SetupForm />
      ) : (
        <Alert tone="warning" title="Open your setup link">
          To create the first Owner account, open the setup link you were given. Or add <code className="rounded bg-amber-100 px-1">SETUP_TOKEN</code> to the
          server&apos;s environment, restart it and reload this page.
        </Alert>
      )}
    </AuthShell>
  )
}
