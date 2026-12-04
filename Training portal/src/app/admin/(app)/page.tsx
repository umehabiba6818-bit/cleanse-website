import Link from 'next/link'
import { and, asc, count, desc, eq, gt, gte, isNull, lt, notExists, sql } from 'drizzle-orm'
import { ArrowRight, CalendarClock, CheckCircle2, ClipboardCheck, Clock, Inbox, UserPlus, Users } from 'lucide-react'
import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { candidates, interviews, roleplayResponses, roleplayScores, stageChanges } from '@/lib/db/schema'
import { STAGES, STAGE_LABELS, type Stage } from '@/lib/constants'
import { setupChecklist } from '@/lib/setup-status'
import { TZ, daysSince, firstName, fmtDateTime, fmtTime, relativeTime, dayKey, fmtLongDate } from '@/lib/format'
import { Avatar, Badge, Card, CardHeader, EmptyState, STAGE_TONES, cx } from '@/components/ui'
import { SetupChecklist } from './_components/setup-checklist'

export const metadata = { title: 'Dashboard' }

export default async function Dashboard() {
  const admin = await requireAdminPage()
  const isOwner = await adminCan(admin, 'settings.manage')
  const db = await getDb()
  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * 86400_000)
  const weekAhead = new Date(now.getTime() + 7 * 86400_000)

  const [stageRows, newThisWeek, ungraded, upcoming, applied, review, overdue, recent, checklist] = await Promise.all([
    db.select({ stage: candidates.stage, n: count() }).from(candidates).groupBy(candidates.stage),
    db.$count(candidates, gte(candidates.createdAt, weekAgo)),
    db
      .select({ n: count() })
      .from(roleplayResponses)
      .where(notExists(db.select({ x: sql`1` }).from(roleplayScores).where(eq(roleplayScores.responseId, roleplayResponses.id)))),
    db
      .select({ iv: interviews, name: candidates.fullName })
      .from(interviews)
      .innerJoin(candidates, eq(candidates.id, interviews.candidateId))
      .where(and(eq(interviews.status, 'booked'), gt(interviews.startsAt, new Date(now.getTime() - 60 * 60_000))))
      .orderBy(asc(interviews.startsAt))
      .limit(6),
    db.select().from(candidates).where(eq(candidates.stage, 'applied')).orderBy(asc(candidates.createdAt)).limit(5),
    db.select().from(candidates).where(eq(candidates.stage, 'tests_submitted')).orderBy(asc(candidates.stageChangedAt)).limit(5),
    db
      .select()
      .from(candidates)
      .where(and(eq(candidates.stage, 'training'), isNull(candidates.trainingCompletedAt), lt(candidates.trainingDeadline, now)))
      .orderBy(asc(candidates.trainingDeadline))
      .limit(5),
    db
      .select({ ch: stageChanges, name: candidates.fullName })
      .from(stageChanges)
      .innerJoin(candidates, eq(candidates.id, stageChanges.candidateId))
      .orderBy(desc(stageChanges.createdAt))
      .limit(8),
    isOwner ? setupChecklist() : Promise.resolve([]),
  ])

  const byStage = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>
  for (const r of stageRows) byStage[r.stage] = Number(r.n)
  const active = byStage.applied + byStage.training + byStage.tests_submitted + byStage.interview
  const total = STAGES.reduce((n, s) => n + byStage[s], 0)
  const interviewsThisWeek = upcoming.filter((u) => u.iv.startsAt <= weekAhead).length
  const ungradedCount = Number(ungraded[0]?.n ?? 0)
  const maxStage = Math.max(1, ...STAGES.map((s) => byStage[s]))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="eyebrow mb-1.5">{fmtLongDate(now)}</div>
          <h1 className="text-2xl font-bold sm:text-[28px]">Welcome back, {firstName(admin.name)}</h1>
        </div>
        <Link href="/admin/pipeline" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          Open the pipeline <ArrowRight className="size-4" />
        </Link>
      </div>

      {isOwner && checklist.some((c) => !c.ok) && <SetupChecklist items={checklist} />}

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi href="/admin/candidates" label="Active candidates" value={active} hint={`${total} total`} icon={<Users className="size-[18px]" />} />
        <Kpi href="/admin/candidates?sort=newest" label="New applicants" value={newThisWeek} hint="Last 7 days" icon={<UserPlus className="size-[18px]" />} />
        <Kpi href="/admin/grading" label="Roleplays to grade" value={ungradedCount} hint={ungradedCount ? 'Waiting for a score' : 'All graded'} icon={<ClipboardCheck className="size-[18px]" />} />
        <Kpi href="/admin/interviews" label="Interviews" value={interviewsThisWeek} hint="Next 7 days" icon={<CalendarClock className="size-[18px]" />} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader title="Needs attention" description="Oldest first, so nobody waits too long." />
          <div className="divide-y divide-line">
            <Queue
              title="New applications"
              empty="No applications waiting."
              href="/admin/candidates?stage=applied"
              total={byStage.applied}
              rows={applied.map((c) => ({ id: c.id, name: c.fullName, meta: `Applied ${relativeTime(c.createdAt)}`, age: daysSince(c.createdAt), tab: 'overview' }))}
            />
            <Queue
              title="Tests submitted"
              empty="No tests waiting for review."
              href="/admin/candidates?stage=tests_submitted"
              total={byStage.tests_submitted}
              rows={review.map((c) => ({ id: c.id, name: c.fullName, meta: `Submitted ${relativeTime(c.stageChangedAt)}`, age: daysSince(c.stageChangedAt), tab: 'assessments' }))}
            />
            <Queue
              title="Training overdue"
              empty="Nobody is past their training deadline."
              href="/admin/training/progress"
              total={overdue.length}
              rows={overdue.map((c) => ({ id: c.id, name: c.fullName, meta: `Deadline was ${fmtDateTime(c.trainingDeadline)}`, age: c.trainingDeadline ? daysSince(c.trainingDeadline) : 0, tab: 'training' }))}
            />
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Upcoming interviews"
              action={
                <Link href="/admin/interviews" className="text-sm font-semibold text-brand-700 hover:underline">
                  All
                </Link>
              }
            />
            {upcoming.length ? (
              <ul className="divide-y divide-line">
                {upcoming.map(({ iv, name }) => {
                  const today = dayKey(iv.startsAt) === dayKey(now)
                  return (
                    <li key={iv.id}>
                      <Link href={`/admin/candidates/${iv.candidateId}?tab=interview`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50 sm:px-6">
                        <div className={cx('grid w-12 shrink-0 place-items-center rounded-xl py-1.5 text-center', today ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-800')}>
                          <span className="text-[10px] font-bold tracking-wide uppercase">{today ? 'Today' : iv.startsAt.toLocaleDateString('en-CA', { weekday: 'short', timeZone: TZ })}</span>
                          <span className="text-base leading-tight font-bold">{iv.startsAt.toLocaleDateString('en-CA', { day: 'numeric', timeZone: TZ })}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold">{name}</div>
                          <div className="truncate text-xs text-muted">{fmtTime(iv.startsAt)} · {iv.durationMin} min</div>
                        </div>
                        {iv.meetingUrl ? <Badge tone="green">Link ready</Badge> : <Badge tone="amber">No link</Badge>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="px-6 py-8 text-center text-sm text-muted">No interviews booked.</p>
            )}
          </Card>

          <Card>
            <CardHeader title="Candidates by stage" description={`${total} in total`} />
            <ul className="space-y-1 p-3">
              {STAGES.map((s) => (
                <li key={s}>
                  <Link href={`/admin/candidates?stage=${s}`} className="group grid grid-cols-[110px_1fr_auto] items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-slate-50">
                    <span className="truncate text-sm font-medium">{STAGE_LABELS[s]}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-brand-50" aria-hidden>
                      <span className="block h-full rounded-full bg-brand-500 transition-[width] group-hover:bg-brand-600" style={{ width: `${(byStage[s] / maxStage) * 100}%` }} />
                    </span>
                    <span className="w-8 text-right text-sm font-semibold tabular-nums">{byStage[s]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title="Recent activity" />
        {recent.length ? (
          <ul className="divide-y divide-line">
            {recent.map(({ ch, name }) => (
              <li key={ch.id}>
                <Link href={`/admin/candidates/${ch.candidateId}?tab=history`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm transition-colors hover:bg-slate-50 sm:px-6">
                  <Avatar name={name} size={28} />
                  <span className="font-semibold">{name}</span>
                  <span className="text-muted">{ch.fromStage ? 'moved to' : 'entered'}</span>
                  <Badge tone={STAGE_TONES[ch.toStage]}>{STAGE_LABELS[ch.toStage]}</Badge>
                  <span className="text-muted">by {ch.changedByLabel}</span>
                  <span className="ml-auto text-xs text-muted">{relativeTime(ch.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState className="m-5 border-none" icon={<Inbox className="size-6" />} title="No activity yet">
            New applications and stage changes show up here.
          </EmptyState>
        )}
      </Card>
    </div>
  )
}

function Kpi({ href, label, value, hint, icon }: { href: string; label: string; value: number; hint: string; icon: React.ReactNode }) {
  return (
    <Link href={href} className="card group block p-5 transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted">{label}</span>
        <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">{icon}</span>
      </div>
      <div className="mt-3 text-[32px] leading-none font-bold">{value.toLocaleString('en-CA')}</div>
      <div className="mt-2 text-xs text-muted">{hint}</div>
    </Link>
  )
}

function Queue({
  title,
  rows,
  empty,
  href,
  total,
}: {
  title: string
  rows: { id: string; name: string; meta: string; age: number; tab: string }[]
  empty: string
  href: string
  total: number
}) {
  return (
    <div className="px-5 py-4 sm:px-6">
      <div className="mb-2 flex items-center justify-between">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          {title}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">{total}</span>
        </h4>
        {total > rows.length && (
          <Link href={href} className="text-xs font-semibold text-brand-700 hover:underline">
            See all
          </Link>
        )}
      </div>
      {rows.length ? (
        <ul className="-mx-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/candidates/${r.id}?tab=${r.tab}`} className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50">
                <Avatar name={r.name} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{r.name}</span>
                  <span className="block truncate text-xs text-muted">{r.meta}</span>
                </span>
                {r.age >= 3 && (
                  <span className={cx('inline-flex items-center gap-1 text-xs font-semibold', r.age >= 7 ? 'text-red-600' : 'text-amber-700')}>
                    <Clock className="size-3.5" /> {r.age}d
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 py-1 text-sm text-muted">
          <CheckCircle2 className="size-4 text-emerald-500" /> {empty}
        </p>
      )}
    </div>
  )
}
