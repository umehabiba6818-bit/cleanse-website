import Link from 'next/link'
import { requireAdminPage } from '@/lib/auth/guards'
import { hiringAnalytics, RANGES, type RangeId } from '@/lib/analytics'
import { Card, CardHeader, EmptyState, PageHeader, cx } from '@/components/ui'
import { BarList, ColumnChart } from '../_components/charts'

export const metadata = { title: 'Analytics' }

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`)
const daysFmt = (v: number | null) => (v === null ? '–' : v < 1 ? `${Math.max(1, Math.round(v * 24))} h` : `${v < 10 ? v.toFixed(1) : Math.round(v)} d`)

export default async function AnalyticsPage(props: { searchParams: Promise<{ range?: string }> }) {
  await requireAdminPage('candidates.view')
  const { range: raw } = await props.searchParams
  const rangeId = (RANGES.find((r) => r.id === raw)?.id ?? '90d') as RangeId
  const a = await hiringAnalytics(rangeId)
  const weekLabel = (k: string) => {
    const d = new Date(`${k}T12:00:00Z`)
    return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" description="How hiring is going, for candidates who applied in the selected period." />

      {/* One filter row scopes everything below. */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Date range">
        {RANGES.map((r) => (
          <Link
            key={r.id}
            href={`/admin/analytics?range=${r.id}`}
            aria-current={rangeId === r.id ? 'true' : undefined}
            className={cx('rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors', rangeId === r.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-muted hover:text-ink')}
          >
            {r.label}
          </Link>
        ))}
      </div>

      {a.total === 0 ? (
        <EmptyState title="No applicants in this period">Numbers appear here once people start applying.</EmptyState>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Headline numbers">
            <Tile label="Applicants" value={a.total.toLocaleString('en-CA')} hint={a.range.label} />
            <Tile label="Hired" value={a.hired.toLocaleString('en-CA')} hint={a.total ? `${pct(a.hired / a.total)} of applicants` : undefined} />
            <Tile label="Median time to hire" value={daysFmt(a.timing.timeToHire)} hint="From application to hired" />
            <Tile label="Quiz pass rate" value={pct(a.quiz.passRate)} hint={a.quiz.takers ? `${a.quiz.takers} took the quiz` : 'No quiz results yet'} />
          </section>

          <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
            <Card>
              <CardHeader title="Applicants per week" description="Weeks start on Monday." />
              <div className="p-5 sm:p-6">
                <ColumnChart title="Applicants per week" valueLabel="Applicants" data={a.weeks.map((w) => ({ label: `Week of ${weekLabel(w.key)}`, short: weekLabel(w.key), value: w.n }))} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Hiring funnel" description="How many applicants reached each step." />
              <div className="p-5 sm:p-6">
                <BarList
                  rows={a.funnel.map((f, i) => ({ label: f.label, value: f.n, sub: i > 0 && a.funnel[i - 1].n ? `${pct(f.n / a.funnel[i - 1].n)} of previous` : null }))}
                  of={a.funnel[0].n}
                />
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Where applicants heard about the job" />
              <div className="p-5 sm:p-6">
                <BarList rows={a.sources.slice(0, 8).map((s) => ({ label: s.label, value: s.n, sub: pct(s.n / a.total) }))} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Time spent at each step" description="Median, for candidates who completed the step." />
              <div className="p-5 sm:p-6">
                <dl className="divide-y divide-line">
                  {[
                    ['Application → training', a.timing.toTraining],
                    ['Training, start to finish', a.timing.training],
                    ['Tests submitted → interview invite', a.timing.testsToInterview],
                    ['Application → hired', a.timing.timeToHire],
                  ].map(([l, v]) => (
                    <div key={l as string} className="flex items-center justify-between py-2.5 text-sm">
                      <dt className="text-muted">{l}</dt>
                      <dd className="font-semibold tabular-nums">{daysFmt(v as number | null)}</dd>
                    </div>
                  ))}
                  <div className="flex items-center justify-between py-2.5 text-sm">
                    <dt className="text-muted">Finished training</dt>
                    <dd className="font-semibold tabular-nums">
                      {a.training.completed} of {a.training.started} ({pct(a.training.rate)})
                    </dd>
                  </div>
                </dl>
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Quiz results" />
              <div className="grid grid-cols-3 divide-x divide-line">
                <Mini label="Took the quiz" value={a.quiz.takers.toLocaleString('en-CA')} />
                <Mini label="Average first try" value={a.quiz.firstTryAvg === null ? '–' : `${Math.round(a.quiz.firstTryAvg)}%`} />
                <Mini label="Needed a retry" value={a.quiz.retried.toLocaleString('en-CA')} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Roleplay scores" description={a.roleplay.n ? `Average of ${a.roleplay.n} scores, out of 5` : 'No scores yet'} />
              <div className="p-5 sm:p-6">
                {a.roleplay.n ? (
                  <BarList
                    of={5}
                    rows={[
                      { label: 'Tone', value: a.roleplay.tone ?? 0 },
                      { label: 'Accuracy', value: a.roleplay.accuracy ?? 0 },
                      { label: 'Problem-solving', value: a.roleplay.problemSolving ?? 0 },
                    ].map((r) => ({ ...r, display: `${r.value.toFixed(1)} / 5` }))}
                  />
                ) : (
                  <p className="text-sm text-muted">Scores appear once reviewers grade roleplay answers.</p>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-5">
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className="mt-2 text-[32px] leading-none font-bold">{value}</div>
      {hint && <div className="mt-2 text-xs text-muted">{hint}</div>}
    </Card>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-4 py-5 text-center">
      <div className="text-2xl font-bold">{value}</div>
      <div className="mt-1 text-xs text-muted">{label}</div>
    </div>
  )
}
