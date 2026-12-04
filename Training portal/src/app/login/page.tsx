import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/public-shell'
import { LoginForm } from '@/components/auth-forms'
import { currentCandidate } from '@/lib/auth/session'

export const metadata: Metadata = { title: 'Candidate login' }

export default async function LoginPage(props: { searchParams: Promise<{ next?: string }> }) {
  if (await currentCandidate()) redirect('/portal')
  const { next } = await props.searchParams
  return (
    <AuthShell title="Candidate login" subtitle="Check your application status, training and interview.">
      <LoginForm audience="candidate" next={next} />
      <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
        Haven&apos;t applied yet?{' '}
        <Link href="/careers/sales-rep/apply" className="font-semibold text-brand-700 hover:underline">
          Apply for the sales rep role
        </Link>
      </p>
    </AuthShell>
  )
}
