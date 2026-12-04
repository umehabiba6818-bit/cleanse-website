import { AuthShell } from '@/components/public-shell'
import { LinkButton } from '@/components/ui'

export default function NoAccessPage() {
  return (
    <AuthShell title="You don't have access to this page" subtitle="Your role (Reviewer) can view candidates, score roleplays, rate stages and add notes. Ask an Owner if you need more access.">
      <LinkButton href="/admin">Back to the dashboard</LinkButton>
    </AuthShell>
  )
}
