import type { Metadata } from 'next'
import Link from 'next/link'
import { eq } from 'drizzle-orm'
import { AuthShell } from '@/components/public-shell'
import { SetPasswordForm } from '@/components/auth-forms'
import { peekAuthToken } from '@/lib/auth/tokens'
import { getDb } from '@/lib/db'
import { adminUsers, candidates } from '@/lib/db/schema'

export const metadata: Metadata = { title: 'Set your password', robots: { index: false } }

export default async function SetPasswordPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params
  const row = await peekAuthToken(token)
  if (!row) {
    return (
      <AuthShell title="This link has expired" subtitle="Password links work once and expire after a while.">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href="/forgot-password" className="font-semibold text-brand-700 hover:underline">
            Candidates: request a new link
          </Link>
          <span className="hidden text-muted sm:inline">·</span>
          <Link href="/admin/forgot-password" className="font-semibold text-brand-700 hover:underline">
            Team members: request a new link
          </Link>
        </div>
      </AuthShell>
    )
  }
  const db = await getDb()
  let email = ''
  let name = ''
  if (row.subjectType === 'candidate') {
    const [c] = await db.select().from(candidates).where(eq(candidates.id, row.subjectId))
    email = c?.email ?? ''
    name = c?.fullName ?? ''
  } else {
    const [a] = await db.select().from(adminUsers).where(eq(adminUsers.id, row.subjectId))
    email = a?.email ?? ''
    name = a?.name ?? ''
  }
  const title = row.purpose === 'reset_password' ? 'Choose a new password' : 'Set your password'
  return (
    <AuthShell title={title} subtitle={<>For <span className="font-semibold text-ink">{email}</span>{name ? ` (${name})` : ''}</>}>
      <SetPasswordForm token={token} email={email} />
    </AuthShell>
  )
}
