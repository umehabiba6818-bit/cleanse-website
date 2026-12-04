import Link from 'next/link'
import { redirect } from 'next/navigation'
import { asc, eq } from 'drizzle-orm'
import { ArrowRight, CheckCircle2, ClipboardList, Clock, Lock, Mic, PenLine, Timer, Target, RotateCcw } from 'lucide-react'
import { requireCandidatePage } from '@/lib/auth/guards'
import { portalSections, visibleStage } from '@/lib/portal'
import { getDb } from '@/lib/db'
import { roleplayResponses, scenarios } from '@/lib/db/schema'
import { quizStatus } from '@/lib/quiz'
import { fmtDateTime } from '@/lib/format'
import { Alert, Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader, cx } from '@/components/ui'
import { StartQuizButton } from './start-quiz-button'

export default async function TestsPage() {
  const c = await requireCandidatePage()
  const stage = await visibleStage(c)
  if (!portalSections(c, stage).tests) {
    if (stage === 'training') {
      return (
        <div>
          <PageHeader eyebrow="Tests" title="Your tests" />
          <EmptyState icon={<Lock className="size-6" />} title="Tests unlock after training" action={<LinkButton href="/portal/training">Go to training</LinkButton>}>
            Finish all of your training modules first. Your tests open as soon as the last one is complete.
          </EmptyState>
        </div>
      )
    }
    redirect('/portal')
  }
  const open = stage === 'training'
  const db = await getDb()
  const q = await quizStatus(c.id)
  const scs = await db.select().from(scenarios).where(eq(scenarios.isActive, true)).orderBy(asc(scenarios.position), asc(scenarios.createdAt))
  const resp = await db.select().from(roleplayResponses).where(eq(roleplayResponses.candidateId, c.id))
  const answered = new Map(resp.map((r) => [r.scenarioId, r]))
  const best = q.submitted.reduce<number | null>((m, a) => (a.score !== null && (m === null || a.score > m) ? a.score : m), null)
  const quizRequired = q.enabled && q.bank > 0
  const quizDone = !quizRequired || q.passed || q.remaining === 0
  const allDone = quizDone && scs.every((s) => answered.has(s.id))

  return (
    <div>
      <PageHeader
        eyebrow="Tests"
        title="Show what you've learned"
        description="There are two parts: a quiz that's graded automatically, and short roleplay answers our team reviews."
      />
      {!open && (
        <Alert tone="success" className="mb-6" title="All tests submitted">
          Thanks! Our team is reviewing your answers.
        </Alert>
      )}
      {open && allDone && (
        <Alert tone="success" className="mb-6" title="Everything is submitted">
          Our team will review your answers and email you about the next step.
        </Alert>
      )}

      <div className="space-y-6">
        {/* Part A: Quiz */}
        <Card>
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-lg bg-navy-900 text-xs font-bold text-white">A</span> Knowledge quiz
              </span>
            }
            description="Multiple-choice and true/false questions from your training. You see your score right away."
            action={
              q.passed ? (
                <Badge tone="green">Passed · {best}%</Badge>
              ) : q.remaining === 0 && q.submitted.length ? (
                <Badge tone="amber">Submitted · {best}%</Badge>
              ) : q.inProgress ? (
                <Badge tone="blue">In progress</Badge>
              ) : null
            }
          />
          <div className="p-5 sm:p-6">
            {!quizRequired ? (
              <p className="text-sm text-muted">There&apos;s no quiz for this role right now. You only need to complete the roleplays below.</p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-4">
                  <Fact icon={ClipboardList} label="Questions" value={String(q.questionCount)} />
                  <Fact icon={Timer} label="Time limit" value={`${q.timeLimitMin} min`} />
                  <Fact icon={Target} label="Pass mark" value={`${q.passMark}%`} />
                  <Fact icon={RotateCcw} label="Attempts left" value={`${q.remaining} of ${q.allowed}`} />
                </div>
                {q.submitted.length > 0 && (
                  <ul className="mt-5 space-y-2">
                    {q.submitted.map((a, i) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-4 py-2.5 text-sm">
                        <span className="font-medium">Attempt {q.submitted.length - i}</span>
                        <span className="text-muted">{fmtDateTime(a.submittedAt)}</span>
                        <span className="font-semibold">
                          {a.score}% {a.passed ? <span className="text-emerald-600">· Passed</span> : <span className="text-amber-700">· Below pass mark</span>}
                          {a.timedOut && <span className="font-normal text-muted"> · time ran out</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {open && (
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    {q.inProgress ? (
                      <LinkButton href="/portal/tests/quiz" size="lg">
                        Resume quiz <ArrowRight className="size-4" />
                      </LinkButton>
                    ) : q.canStart ? (
                      <StartQuizButton label={q.submitted.length ? 'Retry the quiz' : 'Start the quiz'} minutes={q.timeLimitMin} />
                    ) : q.waitUntil ? (
                      <p className="flex items-center gap-2 text-sm text-muted">
                        <Clock className="size-4" /> You can retry after {fmtDateTime(q.waitUntil)}.
                      </p>
                    ) : null}
                  </div>
                )}
              </>
            )}
          </div>
        </Card>

        {/* Part B: Roleplays */}
        <Card>
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-lg bg-navy-900 text-xs font-bold text-white">B</span> Roleplay scenarios
              </span>
            }
            description="Respond to each realistic situation as you would on shift. Recorded answers can be up to 2 minutes."
            action={<Badge tone={scs.every((s) => answered.has(s.id)) ? 'green' : 'neutral'}>{scs.filter((s) => answered.has(s.id)).length} of {scs.length} done</Badge>}
          />
          {scs.length === 0 ? (
            <div className="p-6 text-sm text-muted">No roleplay scenarios yet.</div>
          ) : (
            <ul className="divide-y divide-line">
              {scs.map((s, i) => {
                const done = answered.get(s.id)
                const Icon = s.responseType === 'text' ? PenLine : Mic
                const inner = (
                  <div className={cx('flex items-center gap-4 px-5 py-4 sm:px-6', !done && open && 'transition-colors hover:bg-brand-50/50')}>
                    <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', done ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-50 text-brand-600')}>
                      {done ? <CheckCircle2 className="size-5" /> : <Icon className="size-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-muted">
                        Scenario {i + 1} · {s.responseType === 'text' ? 'Written reply' : 'Video or voice reply'}
                      </div>
                      <div className="font-semibold">{s.title}</div>
                    </div>
                    {done ? <Badge tone="green">Submitted</Badge> : open ? <ArrowRight className="size-4 text-muted" /> : null}
                  </div>
                )
                return <li key={s.id}>{open || done ? <Link href={`/portal/tests/roleplay/${s.id}`}>{inner}</Link> : inner}</li>
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line p-3.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <Icon className="size-3.5" /> {label}
      </div>
      <div className="mt-1 text-lg font-bold tabular-nums">{value}</div>
    </div>
  )
}
