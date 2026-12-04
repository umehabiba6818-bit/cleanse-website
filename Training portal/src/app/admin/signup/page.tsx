import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { AuthShell } from '@/components/public-shell'
import { TeamSignupForm } from '@/components/auth-forms'
import { currentAdmin } from '@/lib/auth/session'
import { getDb } from '@/lib/db'
import { adminUsers } from '@/lib/db/schema'

export const metadata: Metadata = { title: 'Join the hiring team', robots: { index: false } }

/** Team sign-up. New accounts have no access until an Owner approves them on the Team page. */
export default async function AdminSignupPage() {
  if (await currentAdmin()) redirect('/admin')
  const db = await getDb()
  // Before the first Owner exists, the portal is set up on /admin/setup instead.
  if ((await db.$count(adminUsers, and(eq(adminUsers.role, 'owner'), eq(adminUsers.isActive, true)))) === 0) redirect('/admin/setup')
  return (
    <AuthShell title="Join the hiring team" subtitle="Create your account. An owner approves it before you can sign in.">
      <TeamSignupForm />
      <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
        Already on the team?{' '}
        <Link href="/admin/login" className="font-semibold text-brand-700 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  )
}
