import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CheckCircle2, Clock, Lock, PlayCircle, CalendarClock, ArrowRight } from 'lucide-react'
import { requireCandidatePage } from '@/lib/auth/guards'
import { portalSections, visibleStage } from '@/lib/portal'
import { trainingState } from '@/lib/training'
import { getSetting } from '@/lib/settings'
import { fmtDateTime } from '@/lib/format'
import { Badge, Card, EmptyState, PageHeader, ProgressBar, LinkButton, Alert, cx } from '@/components/ui'

export default async function TrainingPage() {
  const c = await requireCandidatePage()
  const stage = await visibleStage(c)
  if (!portalSections(c, stage).training) redirect('/portal')
  const t = await trainingState(c.id)
  const threshold = Number(await getSetting('watch_threshold_percent'))
  const pct = t.total ? (t.completedCount / t.total) * 100 : 0
  const overdue = stage === 'training' && c.trainingDeadline && c.trainingDeadline.getTime() < Date.now() && !t.allComplete
  const nextUp = t.modules.find((m) => m.unlocked && !m.completed)

  return (
    <div>
      <PageHeader eyebrow="Training" title="Your training modules" description={t.modules.some((m) => m.quizRequired) ? 'Watch each video, then pass its short quiz. Passing opens the next module.' : 'Watch each video, read the summary, then mark the module complete. Finishing a module unlocks the next one.'} />

      <Card className="mb-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <div className="text-lg font-bold">
                {t.completedCount} of {t.total} complete
              </div>
              <div className="text-sm font-semibold text-muted tabular-nums">{Math.round(pct)}%</div>
            </div>
            <ProgressBar value={pct} className="mt-3" tone={t.allComplete ? 'green' : 'brand'} label="Training progress" />
          </div>
          {stage === 'training' && c.trainingDeadline && !t.allComplete && (
            <div className={cx('flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm', overdue ? 'bg-red-50 text-red-800' : 'bg-brand-50 text-brand-800')}>
              <CalendarClock className="size-5 shrink-0" />
              <div>
                <div className="text-xs font-semibold uppercase opacity-70">{overdue ? 'Deadline passed' : 'Finish by'}</div>
                <div className="font-semibold">{fmtDateTime(c.trainingDeadline)}</div>
              </div>
            </div>
          )}
        </div>
        {t.allComplete && stage === 'training' && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3">
            <div className="flex items-center gap-2 font-semibold text-emerald-800">
              <CheckCircle2 className="size-5" /> Training complete. Your tests are unlocked.
            </div>
            <LinkButton href="/portal/tests" variant="success" size="sm">
              Go to tests <ArrowRight className="size-4" />
            </LinkButton>
          </div>
        )}
        {nextUp && !t.allComplete && (
          <div className="mt-5 flex justify-end">
            <LinkButton href={`/portal/training/${nextUp.module.id}`}>
              <PlayCircle className="size-4" /> {nextUp.progress?.watchPercent ? 'Continue' : 'Start'} module {nextUp.index + 1}
            </LinkButton>
          </div>
        )}
      </Card>

      {overdue && (
        <Alert tone="warning" className="mb-6">
          Your training deadline has passed. You can still finish your modules. Our team can see your progress.
        </Alert>
      )}

      {t.total === 0 ? (
        <EmptyState title="Training modules are being prepared">Check back soon. We&apos;ll email you if anything changes.</EmptyState>
      ) : (
        <ol className="space-y-3">
          {t.modules.map((m) => {
            const locked = !m.unlocked
            const watched = Math.round(m.progress?.watchPercent ?? 0)
            const body = (
              <div
                className={cx(
                  'card flex items-center gap-4 p-4 transition-all sm:p-5',
                  locked ? 'opacity-60' : 'hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[var(--shadow-lift)]',
                )}
              >
                <span
                  className={cx(
                    'grid size-12 shrink-0 place-items-center rounded-2xl text-lg font-bold',
                    m.completed ? 'bg-emerald-50 text-emerald-600' : locked ? 'bg-slate-100 text-slate-400' : 'bg-gradient-to-br from-brand-500 to-brand-700 text-white',
                  )}
                >
                  {m.completed ? <CheckCircle2 className="size-6" /> : locked ? <Lock className="size-5" /> : m.index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-muted">Module {m.index + 1}</div>
                  <div className="font-semibold">{m.module.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-sm text-muted">{m.module.objectives}</div>
                  {!m.completed && !locked && watched > 0 && <ProgressBar value={watched} className="mt-2 max-w-xs" label={`Watched ${watched}%`} />}
                </div>
                <div className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
                  {m.completed ? (
                    <Badge tone="green">Completed</Badge>
                  ) : locked ? (
                    <Badge>Locked</Badge>
                  ) : m.practiceTask && !m.progress?.practicePassedAt && (!m.quizRequired || m.progress?.knowledgeCheckAt) && (!m.hasVideo || watched >= threshold) ? (
                    <Badge tone="amber">Practice task is next</Badge>
                  ) : m.quizRequired && (!m.hasVideo || watched >= threshold) ? (
                    <Badge tone="amber">Quiz is next</Badge>
                  ) : watched > 0 ? (
                    <Badge tone="blue">{watched}% watched</Badge>
                  ) : (
                    <Badge tone="blue">Ready to start</Badge>
                  )}
                  {m.module.videoDurationSec ? (
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <Clock className="size-3" /> {Math.max(1, Math.round(m.module.videoDurationSec / 60))} min
                    </span>
                  ) : null}
                </div>
              </div>
            )
            return (
              <li key={m.module.id}>
                {locked ? (
                  <div aria-disabled title="Finish the previous module to unlock this one">
                    {body}
                  </div>
                ) : (
                  <Link href={`/portal/training/${m.module.id}`} className="block rounded-[var(--radius-card)]">
                    {body}
                  </Link>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
