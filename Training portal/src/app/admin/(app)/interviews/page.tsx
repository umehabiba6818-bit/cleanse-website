import Link from 'next/link'
import { and, asc, eq, isNull, lt } from 'drizzle-orm'
import { CalendarClock } from 'lucide-react'
import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { adminUsers, candidates, interviews } from '@/lib/db/schema'
import { slotsWithBookings } from '@/lib/interviews'
import { getSettings } from '@/lib/settings'
import { dayKey, fmtDateTime, fmtLongDate, fmtTime } from '@/lib/format'
import { Alert, Avatar, Badge, Card, CardHeader, PageHeader } from '@/components/ui'
import { Availability, type DayView } from './availability'

export const metadata = { title: 'Interviews' }

export default async function InterviewsPage() {
  const admin = await requireAdminPage('candidates.view')
  const canManage = await adminCan(admin, 'availability.manage')
  const db = await getDb()
  const s = await getSettings()
  const startOfToday = new Date(Date.now() - 24 * 3600_000)
  const [rows, admins, awaiting] = await Promise.all([
    slotsWithBookings(startOfToday),
    db.select({ id: adminUsers.id, name: adminUsers.name }).from(adminUsers).where(eq(adminUsers.isActive, true)),
    db
      .select({ iv: interviews, name: candidates.fullName })
      .from(interviews)
      .innerJoin(candidates, eq(candidates.id, interviews.candidateId))
      .where(and(eq(interviews.status, 'booked'), lt(interviews.startsAt, new Date()), isNull(interviews.decision)))
      .orderBy(asc(interviews.startsAt)),
  ])
  const hostName = new Map(admins.map((a) => [a.id, a.name]))
  const days = new Map<string, DayView>()
  for (const r of rows) {
    if (r.slot.startsAt.getTime() < Date.now() - 2 * 3600_000 && !r.iv) continue
    const key = dayKey(r.slot.startsAt)
    if (!days.has(key)) days.set(key, { key, label: fmtLongDate(r.slot.startsAt), slots: [] })
    days.get(key)!.slots.push({
      id: r.slot.id,
      time: fmtTime(r.slot.startsAt),
      durationMin: r.slot.durationMin,
      host: r.slot.hostAdminId ? (hostName.get(r.slot.hostAdminId) ?? null) : null,
      hasLink: !!r.slot.meetingUrl,
      booking: r.iv && r.candidateId ? { candidateId: r.candidateId, name: r.candidateName ?? 'Candidate', status: r.iv.status, hasLink: !!r.iv.meetingUrl } : null,
      past: r.slot.startsAt.getTime() < Date.now(),
    })
  }
  const dayList = [...days.values()]
  const booked = rows.filter((r) => r.iv?.status === 'booked' && r.slot.startsAt.getTime() > Date.now())
  const open = rows.filter((r) => !r.iv && r.slot.startsAt.getTime() > Date.now())

  return (
    <div className="space-y-6">
      <PageHeader title="Interviews" description="Set the times candidates can book. Each time can be booked by one candidate. Times are shown in Toronto time." />

      {awaiting.length > 0 && (
        <Card className="border-amber-200">
          <CardHeader title="Waiting for a decision" description="These interviews have happened. Record the outcome on the candidate’s Interview tab." />
          <ul className="divide-y divide-line">
            {awaiting.map(({ iv, name }) => (
              <li key={iv.id}>
                <Link href={`/admin/candidates/${iv.candidateId}?tab=interview`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 sm:px-6">
                  <Avatar name={name} size={30} />
                  <span className="flex-1 text-sm font-semibold">{name}</span>
                  <span className="text-xs text-muted">{fmtDateTime(iv.startsAt)}</span>
                  <Badge tone="amber">Decide</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="text-[13px] font-medium text-muted">Booked (upcoming)</div>
          <div className="mt-2 text-[28px] leading-none font-bold">{booked.length}</div>
        </Card>
        <Card className="p-5">
          <div className="text-[13px] font-medium text-muted">Open times</div>
          <div className="mt-2 text-[28px] leading-none font-bold">{open.length}</div>
        </Card>
        <Card className="p-5">
          <div className="text-[13px] font-medium text-muted">Meeting links</div>
          <div className="mt-2 text-sm font-semibold">
            {s.interview_meeting_provider === 'zoom' ? 'Zoom (automatic)' : s.interview_meeting_provider === 'google_meet' ? 'Google Meet (automatic)' : s.interview_meeting_provider === 'static' ? 'Your fixed link' : 'Added manually'}
          </div>
          {canManage && (
            <Link href="/admin/settings?tab=interviews" className="mt-1 inline-block text-xs font-semibold text-brand-700 hover:underline">
              Change
            </Link>
          )}
        </Card>
      </div>

      {open.length === 0 && (
        <Alert tone="warning" title="No open interview times">
          Candidates you invite can’t book until you add times.
        </Alert>
      )}

      <Availability
        days={dayList}
        canManage={canManage}
        admins={admins}
        defaults={{ durationMin: Number(s.interview_duration_min), myId: admin.id }}
      />
      {!dayList.length && !canManage && (
        <div className="flex items-center gap-2 text-sm text-muted">
          <CalendarClock className="size-4" /> No times have been added yet.
        </div>
      )}
    </div>
  )
}
