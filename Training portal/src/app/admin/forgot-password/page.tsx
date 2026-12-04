import type { Metadata } from 'next'
import { AuthShell } from '@/components/public-shell'
import { ForgotForm } from '@/components/auth-forms'

export const metadata: Metadata = { title: 'Reset your password', robots: { index: false } }

export default function AdminForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password" subtitle="Enter your team email. We'll send you a link to set a new password.">
      <ForgotForm audience="admin" />
    </AuthShell>
  )
}
