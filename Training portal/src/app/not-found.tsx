import { SearchX } from 'lucide-react'
import { LinkButton } from '@/components/ui'
import { PublicHeader } from '@/components/public-shell'

export const metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <PublicHeader showApply={false} />
      <main className="grid flex-1 place-items-center px-5 py-16">
        <div className="card w-full max-w-md p-7 text-center sm:p-8">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <SearchX className="size-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold">We couldn&apos;t find that page</h1>
          <p className="mt-2 text-sm text-muted">The link may be old, or the page may have moved.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <LinkButton href="/careers/sales-rep">See the open role</LinkButton>
            <LinkButton href="/login" variant="secondary">
              Candidate login
            </LinkButton>
          </div>
        </div>
      </main>
    </div>
  )
}
