import type { Metadata } from 'next'
import { Clock, ShieldCheck, Smartphone } from 'lucide-react'
import { PublicHeader } from '@/components/public-shell'
import { getSettings } from '@/lib/settings'
import { ApplyForm } from './apply-form'

export const metadata: Metadata = { title: 'Apply: Sales Representative' }

export default async function ApplyPage() {
  const s = await getSettings()
  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader showApply={false} />
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-20 sm:px-6 sm:pt-12">
        <div className="mb-8 animate-fade-up">
          <div className="eyebrow">Apply</div>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{s.job_title}</h1>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4 text-brand-500" /> Under 10 minutes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="size-4 text-brand-500" /> Phone or laptop with a camera
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-brand-500" /> Your video is private to our hiring team
            </span>
          </div>
        </div>
        <ApplyForm
          options={{
            prompts: s.intro_prompts,
            experience: s.experience_options,
            languages: s.language_options,
            sources: s.source_options,
            minSeconds: Number(s.intro_min_seconds),
            maxSeconds: Number(s.intro_max_seconds),
            maxBytes: Number(s.recording_max_mb) * 1024 * 1024,
          }}
        />
      </main>
    </div>
  )
}
