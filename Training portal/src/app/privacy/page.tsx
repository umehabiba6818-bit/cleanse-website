import type { Metadata } from 'next'
import { PublicFooter, PublicHeader } from '@/components/public-shell'
import { getSettings } from '@/lib/settings'

export const metadata: Metadata = { title: 'Applicant privacy notice' }

/**
 * Describes what this portal actually does with applicant data. The owner can set the contact
 * address and retention period in Admin → Settings.
 */
export default async function PrivacyPage() {
  const s = await getSettings()
  const contact = s.privacy_contact_email
  return (
    <div className="bg-white">
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
        <div className="eyebrow">Privacy</div>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Applicant privacy notice</h1>
        <p className="mt-4 text-lg text-muted">How the Cleanse Co hiring portal collects, uses and protects your personal information.</p>

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed">
          <Section title="What we collect">
            <ul className="list-disc space-y-1 pl-5">
              <li>Your application: name, email, phone, shift availability, experience, languages, how you heard about us, and your LinkedIn link and résumé if you add them.</li>
              <li>Your intro video and any roleplay recordings or written answers you submit.</li>
              <li>Your training progress (which modules you watched and how much), quiz answers and scores.</li>
              <li>Your interview booking, and notes and ratings our hiring team adds while reviewing your application.</li>
            </ul>
          </Section>
          <Section title="Why we use it">
            <p>Only to assess your application for the {s.job_title} role, train you on our processes, and contact you about the hiring process.</p>
          </Section>
          <Section title="Who can see it">
            <p>
              Only Cleanse Co&apos;s hiring team can see your application. Recordings and files are stored privately and can only be opened through
              short-lived links by signed-in team members, or by you. Internal notes and ratings are never shown to candidates.
            </p>
          </Section>
          <Section title="How long we keep it">
            <p>
              {s.retention_enabled
                ? `If your application is not successful, your information and recordings are deleted ${s.retention_months} months after the decision.`
                : 'We keep your information only as long as needed for the hiring process.'}
            </p>
          </Section>
          <Section title="Your choices">
            <p>
              You can ask to see, correct or delete your information at any time
              {contact ? (
                <>
                  {' '}
                  by emailing{' '}
                  <a className="font-semibold text-brand-700 underline" href={`mailto:${contact}`}>
                    {contact}
                  </a>
                </>
              ) : (
                ' by replying to any email from our hiring team'
              )}
              . Deleting your information withdraws your application.
            </p>
          </Section>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      <div className="text-ink/90">{children}</div>
    </section>
  )
}
