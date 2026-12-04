import type { Metadata } from 'next'
import { CheckCircle2, Mail, KeyRound, ListChecks } from 'lucide-react'
import { PublicHeader } from '@/components/public-shell'
import { LinkButton } from '@/components/ui'
import { getSettings, reviewTimeSentence } from '@/lib/settings'
import { Greeting } from './greeting'

export const metadata: Metadata = { title: 'Application received' }

export default async function SubmittedPage() {
  const s = await getSettings()
  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader showApply={false} />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-20">
        <div className="card animate-fade-up overflow-hidden">
          <div className="hero-bg relative px-6 py-10 text-center sm:px-10">
            <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/30">
              <CheckCircle2 className="size-8" />
            </div>
            <h1 className="mt-5 text-3xl font-bold text-white">
              <Greeting />
            </h1>
            <p className="mx-auto mt-3 max-w-md text-white/75">Thanks, we&apos;ve got your application. {reviewTimeSentence(s)}</p>
          </div>
          <div className="p-6 sm:p-10">
            <h2 className="text-lg font-bold">What happens next</h2>
            <ol className="mt-4 space-y-4">
              {[
                { icon: Mail, title: 'Check your email', text: "We've sent a confirmation with a link to set your password." },
                { icon: KeyRound, title: 'Set your password', text: 'Then log in at any time to see your status.' },
                { icon: ListChecks, title: 'Watch for the next step', text: "If you're a fit, we'll move you to training and email you a login link." },
              ].map((x) => (
                <li key={x.title} className="flex gap-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <x.icon className="size-5" />
                  </span>
                  <div>
                    <div className="font-semibold">{x.title}</div>
                    <div className="text-[15px] text-muted">{x.text}</div>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm text-muted">Didn&apos;t get the email? Check your spam folder, or use &ldquo;Forgot password&rdquo; on the login page.</p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <LinkButton href="/login" variant="primary">
                Go to candidate login
              </LinkButton>
              <LinkButton href="/careers/sales-rep" variant="secondary">
                Back to the job page
              </LinkButton>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
