import type { Metadata } from 'next'
import { AuthShell } from '@/components/public-shell'
import { ForgotForm } from '@/components/auth-forms'

export const metadata: Metadata = { title: 'Reset your password' }

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password" subtitle="Enter the email you applied with. We'll send you a link to set a new password.">
      <ForgotForm audience="candidate" />
    </AuthShell>
  )
}
