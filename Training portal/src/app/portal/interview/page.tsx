import { redirect } from 'next/navigation'
import { CalendarPlus, Clock, Video, CalendarClock, Info } from 'lucide-react'
import { requireCandidatePage } from '@/lib/auth/guards'
import { portalSections, visibleStage } from '@/lib/portal'
import { activeInterview, latestInterview, linkIsAutomatic, openSlots, rescheduleRules } from '@/lib/interviews'
import { dayKey, fmtDateTime, fmtLongDate, fmtTime, TZ } from '@/lib/format'
import { Alert, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui'
import { withBase } from '@/lib/base-path'
import { SlotPicker } from './slot-picker'

export default async function InterviewPage() {
  const c = await requireCandidatePage()
  const stage = await visibleStage(c)
  if (!portalSections(c, stage).interview) redirect('/portal')
  const booked = await activeInterview(c.id)
  const latest = booked ?? (await latestInterview(c.id))
  const slots = stage === 'interview' ? await openSlots() : []
  const rules = booked ? await rescheduleRules(booked) : null
  // Only promise a video link in the booking email when one will really be in it.
  const linkOnBooking = slots.length > 0 && ((await linkIsAutomatic({ meetingUrl: null })) || slots.every((s) => !!s.meetingUrl))

  const groups = new Map<string, { id: string; time: string; duration: number }[]>()
  for (const s of slots) {
    const k = dayKey(s.startsAt)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push({ id: s.id, time: fmtTime(s.startsAt), duration: s.durationMin })
  }
  const days = [...groups.entries()].map(([key, items]) => ({ key, label: fmtLongDate(new Date(`${key}T12:00:00Z`), 'UTC'), items }))
  const tzName = TZ.split('/').pop()?.replace(/_/g, ' ')

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Interview" title={booked ? 'Your interview' : stage === 'hired' ? 'Interview' : 'Book your interview'} />

      {booked ? (
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="hero-bg relative p-6 text-white sm:p-8">
              <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
              <div className="relative">
                <div className="text-sm font-medium text-brand-200">Video interview</div>
                <div className="mt-1 text-2xl font-bold sm:text-3xl">{fmtDateTime(booked.startsAt)}</div>
                <div className="mt-2 flex items-center gap-2 text-white/75">
                  <Clock className="size-4" /> {booked.durationMin} minutes
                </div>
              </div>
            </div>
            <div className="space-y-4 p-5 sm:p-6">
              {booked.meetingUrl ? (
                <a
                  href={booked.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4 transition-colors hover:bg-brand-100"
                >
                  <Video className="size-5 text-brand-600" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-brand-800">Join the video call</div>
                    <div className="truncate text-sm text-brand-700">{booked.meetingUrl}</div>
                  </div>
                </a>
              ) : (
                <Alert tone="info">We&apos;ll send you the video call link before your interview.</Alert>
              )}
              <a
                href={withBase(`/api/interviews/${booked.id}/ics`)}
                className="inline-flex items-center gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm font-semibold transition-colors hover:border-brand-300 hover:bg-brand-50"
              >
                <CalendarPlus className="size-4 text-brand-600" /> Add to my calendar
              </a>
            </div>
          </Card>

          <Card>
            <CardHeader title="Need a different time?" />
            <div className="p-5 sm:p-6">
              {rules!.allowed ? (
                <>
                  <p className="mb-4 text-sm text-muted">
                    You can reschedule once, up to {rules!.cutoffHours} hours before your interview (until {fmtDateTime(rules!.deadline)}).
                  </p>
                  {days.length ? (
                    <SlotPicker days={days} mode="reschedule" tzName={tzName} />
                  ) : (
                    <p className="text-sm text-muted">No other times are open right now.</p>
                  )}
                </>
              ) : (
                <p className="flex items-start gap-2 text-sm text-muted">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  {rules!.remaining <= 0
                    ? "You've already used your one reschedule. If something comes up, reply to your interview email."
                    : `Rescheduling closed ${rules!.cutoffHours} hours before your interview. If something comes up, reply to your interview email.`}
                </p>
              )}
            </div>
          </Card>
        </div>
      ) : stage === 'interview' ? (
        days.length ? (
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <CalendarClock className="size-4 text-brand-600" /> Pick a time
                </span>
              }
              description={`Times are shown in ${tzName} time. ${linkOnBooking ? 'Your calendar invite and video link arrive by email as soon as you book.' : 'Your calendar invite arrives by email as soon as you book. We’ll email the video link once it’s ready.'}`}
            />
            <div className="p-5 sm:p-6">
              <SlotPicker days={days} mode="book" tzName={tzName} />
            </div>
          </Card>
        ) : (
          <EmptyState icon={<CalendarClock className="size-6" />} title="No interview times are open right now">
            Our team adds new times regularly. Please check back soon.
          </EmptyState>
        )
      ) : latest ? (
        <Card className="p-6">
          <div className="text-sm text-muted">Your interview was on</div>
          <div className="mt-1 text-xl font-bold">{fmtDateTime(latest.startsAt)}</div>
        </Card>
      ) : null}
    </div>
  )
}
