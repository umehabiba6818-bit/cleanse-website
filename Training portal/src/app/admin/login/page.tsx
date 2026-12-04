import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/public-shell'
import { LoginForm } from '@/components/auth-forms'
import { currentAdmin } from '@/lib/auth/session'
import { getDb } from '@/lib/db'
import { adminUsers } from '@/lib/db/schema'

export const metadata: Metadata = { title: 'Team login', robots: { index: false } }

export default async function AdminLoginPage(props: { searchParams: Promise<{ next?: string }> }) {
  if (await currentAdmin()) redirect('/admin')
  const db = await getDb()
  const count = await db.$count(adminUsers)
  if (count === 0) redirect('/admin/setup')
  const { next } = await props.searchParams
  return (
    <AuthShell title="Hiring team login" subtitle="For Cleanse Co owners and reviewers.">
      <LoginForm audience="admin" next={next} />
      <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
        New to the team?{' '}
        <Link href="/admin/signup" className="font-semibold text-brand-700 hover:underline">
          Create an account
        </Link>
      </p>
      <p className="mt-2 text-sm text-muted">
        Applying for a job?{' '}
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Candidate login
        </Link>
      </p>
    </AuthShell>
  )
}
