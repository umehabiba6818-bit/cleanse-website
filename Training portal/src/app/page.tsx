import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowRight, Headset, MapPin, Smartphone, Sparkles } from 'lucide-react'
import { PublicFooter, PublicHeader } from '@/components/public-shell'
import { getSettings } from '@/lib/settings'

export const metadata: Metadata = {
  title: 'Careers',
  description: 'Work with Cleanse in the Greater Toronto Area: join as a cleaner, or apply to be a sales representative.',
}

/** The careers home (/careers): the two roles, cleaner (applies in the app) and sales rep (applies here). */
export default async function CareersHome() {
  const s = await getSettings()
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <div className="hero-bg relative flex-1 overflow-hidden">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <PublicHeader dark showApply={false} />
        <section className="relative mx-auto max-w-6xl px-5 pt-10 pb-20 sm:px-8 sm:pt-16 sm:pb-28">
          <div className="max-w-2xl animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[13px] font-medium text-brand-200 backdrop-blur">
              <span className="size-1.5 animate-pulse-dot rounded-full bg-cyan-glow" /> Now hiring in the GTA
            </div>
            <h1 className="mt-5 text-[40px] leading-[1.05] font-extrabold text-white sm:text-6xl">Careers at Cleanse</h1>
            <p className="mt-5 text-lg leading-relaxed text-white/75">Clean homes on your own schedule, or be the person our customers and cleaners count on. Pick the role that fits you.</p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <RoleCard
              href="/cleaner"
              icon={<Sparkles className="size-5" />}
              how="Apply in the Cleanse app"
              title="Cleaner"
              text="Earn $20–$30/hr on your own schedule. Set your own hours, get instant job alerts, and grow into higher-paying services."
              facts={[
                { icon: <Smartphone className="size-3.5" />, text: '2-minute application, no resume needed' },
                { icon: <MapPin className="size-3.5" />, text: 'Toronto, Mississauga, Oakville' },
              ]}
              cta="Join as a cleaner"
              delay="[animation-delay:80ms]"
            />
            <RoleCard
              href="/sales-rep"
              icon={<Headset className="size-5" />}
              how="Apply online"
              title={s.job_title}
              text={s.job_intro}
              facts={[
                { icon: <MapPin className="size-3.5" />, text: s.job_location },
                ...(s.job_pay_range ? [{ icon: <Sparkles className="size-3.5" />, text: s.job_pay_range }] : []),
              ]}
              cta="See the sales rep role"
              delay="[animation-delay:160ms]"
            />
          </div>
        </section>
      </div>
      <PublicFooter />
    </div>
  )
}

function RoleCard({
  href,
  icon,
  how,
  title,
  text,
  facts,
  cta,
  delay,
}: {
  href: string
  icon: ReactNode
  how: string
  title: string
  text: string
  facts: { icon: ReactNode; text: string }[]
  cta: string
  delay: string
}) {
  return (
    <Link
      href={href}
      className={`group relative flex animate-fade-up flex-col rounded-[22px] border border-white/10 bg-navy-900/70 p-6 backdrop-blur transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-navy-900/90 sm:p-8 ${delay}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_6px_16px_-6px_rgb(20_116_196/0.8)]">{icon}</span>
        <span className="rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-brand-200">{how}</span>
      </div>
      <h2 className="mt-6 text-2xl font-bold text-white sm:text-3xl">{title}</h2>
      <p className="mt-3 leading-relaxed text-white/70">{text}</p>
      <ul className="mt-5 flex flex-wrap gap-2">
        {facts.map((f) => (
          <li key={f.text} className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[13px] text-white/80">
            <span className="text-brand-300">{f.icon}</span>
            {f.text}
          </li>
        ))}
      </ul>
      <span className="mt-8 inline-flex items-center gap-2 font-semibold text-white">
        {cta} <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
      </span>
    </Link>
  )
}
