import type { Metadata } from 'next'
import { requireCandidatePage } from '@/lib/auth/guards'
import { portalSections, visibleStage } from '@/lib/portal'
import { Logo } from '@/components/ui'
import { PortalNav, UserMenu } from './portal-nav'

export const metadata: Metadata = { title: 'Candidate portal', robots: { index: false } }

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const c = await requireCandidatePage()
  const stage = await visibleStage(c)
  const sections = portalSections(c, stage)
  const items = [
    { href: '/portal', label: 'Overview', exact: true },
    ...(sections.training ? [{ href: '/portal/training', label: 'Training' }] : []),
    ...(sections.tests ? [{ href: '/portal/tests', label: 'Tests' }] : []),
    ...(sections.interview ? [{ href: '/portal/interview', label: 'Interview' }] : []),
  ]
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo href="/portal" />
          <UserMenu name={c.fullName} email={c.email} />
        </div>
        <div className="mx-auto max-w-5xl px-2 sm:px-4">
          <PortalNav items={items} />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">{children}</main>
    </div>
  )
}
