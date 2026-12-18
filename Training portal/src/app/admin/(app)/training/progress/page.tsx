import Link from 'next/link'
import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm'
import { Check, Lock } from 'lucide-react'
import { requireAdminPage } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { candidates, moduleProgress } from '@/lib/db/schema'
import { activeModules } from '@/lib/training'
import { triesByModule } from '@/lib/module-quiz'
import { practiceTriesByModule } from '@/lib/practice'
import { isPracticeTask } from '@/lib/practice/tasks'
import { getSetting } from '@/lib/settings'
import { fmtDate } from '@/lib/format'
import { Avatar, EmptyState, PageHeader, cx } from '@/components/ui'

export const metadata = { title: 'Training progress' }

export default async function ProgressMatrix(props: { searchParams: Promise<{ show?: string }> }) {
  await requireAdminPage('candidates.view')
  const { show } = await props.searchParams
  const all = show === 'all'
  const db = await getDb()
  const threshold = Number(await getSetting('watch_threshold_percent'))
  const mods = await activeModules()
  const people = await db
    .select()
    .from(candidates)
    .where(all ? isNotNull(candidates.trainingStartedAt) : and(eq(candidates.stage, 'training'), isNotNull(candidates.trainingStartedAt)))
    .orderBy(asc(candidates.trainingDeadline))
    .limit(300)
  const prog = people.length ? await db.select().from(moduleProgress).where(inArray(moduleProgress.candidateId, people.map((p) => p.id))) : []
  const key = (c: string, m: string) => `${c}:${m}`
  const pm = new Map(prog.map((p) => [key(p.candidateId, p.moduleId), p]))
  const tries = await triesByModule(people.map((p) => p.id))
  const tasks = await practiceTriesByModule(people.map((p) => p.id))
  const now = Date.now()

  return (
    <div>
      <PageHeader
        back={{ href: '/admin/training', label: 'Training modules' }}
        title="Training progress"
        description={`Who has finished what. A video counts once ${threshold}% of it has been watched.`}
        actions={
          <div className="inline-flex rounded-xl border border-line bg-white p-1 shadow-sm">
            <Link href="/admin/training/progress" className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold', !all ? 'bg-navy-900 text-white' : 'text-muted hover:text-ink')}>
              In training now
            </Link>
            <Link href="/admin/training/progress?show=all" className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold', all ? 'bg-navy-900 text-white' : 'text-muted hover:text-ink')}>
              Everyone who started
            </Link>
          </div>
        }
      />
      {people.length === 0 ? (
        <EmptyState title="Nobody is in training right now">Move a candidate to Training from the pipeline to start their modules.</EmptyState>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-slate-50/70 text-left text-xs font-semibold tracking-wide text-muted uppercase">
                <th className="sticky left-0 z-10 min-w-[220px] bg-slate-50 px-4 py-3">Candidate</th>
                <th className="px-3 py-3 whitespace-nowrap">Deadline</th>
                {mods.map((m, i) => (
                  <th key={m.id} className="px-1.5 py-3 text-center" title={m.title}>
                    {i + 1}
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Done</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {people.map((p) => {
                let prevDone = true
                let done = 0
                const overdue = !p.trainingCompletedAt && p.trainingDeadline && p.trainingDeadline.getTime() < now
                return (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="sticky left-0 z-10 bg-white px-4 py-2.5">
                      <Link href={`/admin/candidates/${p.id}?tab=training`} className="flex items-center gap-2 font-semibold hover:text-brand-700">
                        <Avatar name={p.fullName} size={26} /> <span className="truncate">{p.fullName}</span>
                      </Link>
                    </td>
                    <td className={cx('px-3 py-2.5 text-xs whitespace-nowrap', overdue ? 'font-semibold text-red-600' : 'text-muted')}>{p.trainingCompletedAt ? 'Finished' : fmtDate(p.trainingDeadline)}</td>
                    {mods.map((m) => {
                      const pr = pm.get(key(p.id, m.id))
                      const complete = !!pr?.completedAt
                      const unlocked = prevDone
                      prevDone = prevDone && complete
                      if (complete) done++
                      const pct = Math.round(pr?.watchPercent ?? 0)
                      const quiz = tries.get(key(p.id, m.id))
                      const tried = quiz ? `, quiz ${quiz.passed ? 'passed' : 'not passed'} after ${quiz.tries} ${quiz.tries === 1 ? 'try' : 'tries'}` : ''
                      const task = tasks.get(key(p.id, m.id))
                      const triedTask = task ? `, practice task ${task.passed ? 'passed' : 'not passed'} after ${task.tries} ${task.tries === 1 ? 'try' : 'tries'}` : ''
                      const atTask = !complete && unlocked && isPracticeTask(m.practiceTask) && !pr?.practicePassedAt && (!m.requireKnowledgeCheck || !!pr?.knowledgeCheckAt) && (pct >= threshold || !!task)
                      const atQuiz = !complete && unlocked && !atTask && m.requireKnowledgeCheck && (pct >= threshold || !!quiz)
                      return (
                        <td key={m.id} className="px-1.5 py-2.5 text-center">
                          <span
                            title={`${m.title}: ${complete ? 'complete' : unlocked ? `${pct}% watched` : 'locked'}${tried}${triedTask}`}
                            className={cx(
                              'mx-auto grid size-8 place-items-center rounded-lg text-[10px] font-bold tabular-nums',
                              complete ? 'bg-emerald-500 text-white' : atQuiz || atTask ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 ring-inset' : unlocked ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-200 ring-inset' : 'bg-slate-100 text-slate-300',
                            )}
                          >
                            {complete ? <Check className="size-4" /> : atTask ? 'Task' : atQuiz ? 'Quiz' : unlocked ? `${pct}%` : <Lock className="size-3" />}
                          </span>
                        </td>
                      )
                    })}
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {done}/{mods.length}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-line px-4 py-3 text-xs text-muted">
            {mods.map((m, i) => (
              <span key={m.id}>
                <strong className="text-ink">{i + 1}</strong> {m.title}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
