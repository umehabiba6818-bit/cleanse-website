import Link from 'next/link'
import { desc, eq, inArray } from 'drizzle-orm'
import { ClipboardCheck, FileText, Mic, Video } from 'lucide-react'
import { requireAdminPage } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { candidates, recordings, roleplayResponses, roleplayScores } from '@/lib/db/schema'
import { STAGE_LABELS } from '@/lib/constants'
import { relativeTime } from '@/lib/format'
import { Avatar, Badge, Card, EmptyState, PageHeader, STAGE_TONES, cx } from '@/components/ui'

export const metadata = { title: 'Grading' }

const VIEWS = [
  { id: 'todo', label: 'Not graded yet' },
  { id: 'mine', label: 'Not scored by me' },
  { id: 'all', label: 'All answers' },
] as const

export default async function GradingPage(props: { searchParams: Promise<{ view?: string }> }) {
  const admin = await requireAdminPage('candidates.view')
  const { view: raw } = await props.searchParams
  const view = VIEWS.find((v) => v.id === raw)?.id ?? 'todo'
  const db = await getDb()
  const rows = await db
    .select({ r: roleplayResponses, name: candidates.fullName, stage: candidates.stage, mediaType: recordings.mediaType })
    .from(roleplayResponses)
    .innerJoin(candidates, eq(candidates.id, roleplayResponses.candidateId))
    .leftJoin(recordings, eq(recordings.id, roleplayResponses.recordingId))
    .orderBy(desc(roleplayResponses.submittedAt))
    .limit(500)
  const scores = rows.length
    ? await db.select({ responseId: roleplayScores.responseId, reviewerId: roleplayScores.reviewerId }).from(roleplayScores).where(inArray(roleplayScores.responseId, rows.map((x) => x.r.id)))
    : []
  const count = new Map<string, number>()
  const mine = new Set<string>()
  for (const s of scores) {
    count.set(s.responseId, (count.get(s.responseId) ?? 0) + 1)
    if (s.reviewerId === admin.id) mine.add(s.responseId)
  }
  const filtered = rows.filter((x) => (view === 'todo' ? !count.get(x.r.id) : view === 'mine' ? !mine.has(x.r.id) : true))
  // Oldest first for work queues, newest first for "all".
  if (view !== 'all') filtered.reverse()
  const todoCount = rows.filter((x) => !count.get(x.r.id)).length
  const mineCount = rows.filter((x) => !mine.has(x.r.id)).length

  return (
    <div>
      <PageHeader title="Grading" description="Roleplay answers waiting for a score. Each reviewer scores tone, accuracy and problem-solving from 1 to 5." />
      <div className="mb-5 inline-flex rounded-xl border border-line bg-white p-1 shadow-sm">
        {VIEWS.map((v) => (
          <Link
            key={v.id}
            href={`/admin/grading?view=${v.id}`}
            aria-current={view === v.id ? 'page' : undefined}
            className={cx('rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors', view === v.id ? 'bg-navy-900 text-white' : 'text-muted hover:text-ink')}
          >
            {v.label}
            {v.id !== 'all' && <span className={cx('ml-1.5 tabular-nums', view === v.id ? 'text-white/70' : 'text-slate-400')}>{v.id === 'todo' ? todoCount : mineCount}</span>}
          </Link>
        ))}
      </div>
      {filtered.length ? (
        <Card>
          <ul className="divide-y divide-line">
            {filtered.map(({ r, name, stage, mediaType }) => {
              const n = count.get(r.id) ?? 0
              const Icon = mediaType === 'video' ? Video : mediaType === 'audio' ? Mic : FileText
              return (
                <li key={r.id}>
                  <Link href={`/admin/candidates/${r.candidateId}?tab=assessments#response-${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition-colors hover:bg-slate-50 sm:px-6">
                    <Avatar name={name} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{name}</span>
                        <Badge tone={STAGE_TONES[stage]}>{STAGE_LABELS[stage]}</Badge>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-muted">
                        <Icon className="size-3.5 shrink-0" /> {r.scenarioTitle}
                      </div>
                    </div>
                    <span className="text-xs text-muted">{relativeTime(r.submittedAt)}</span>
                    {n ? <Badge tone={mine.has(r.id) ? 'green' : 'blue'}>{mine.has(r.id) ? 'You scored' : `${n} score${n === 1 ? '' : 's'}`}</Badge> : <Badge tone="amber">Needs grading</Badge>}
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      ) : (
        <EmptyState icon={<ClipboardCheck className="size-6" />} title={view === 'all' ? 'No roleplay answers yet' : 'All caught up'}>
          {view === 'all' ? 'Answers appear here once candidates finish training and submit their roleplays.' : 'There’s nothing waiting for you to grade.'}
        </EmptyState>
      )}
    </div>
  )
}
