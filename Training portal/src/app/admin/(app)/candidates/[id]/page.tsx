import Link from 'next/link'
import { notFound } from 'next/navigation'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Circle,
  ClipboardCheck,
  Download,
  FileText,
  History,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Timer,
  UserRound,
} from 'lucide-react'
import { requireAdminPage, adminPermissions } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import {
  adminUsers,
  candidateNotes,
  candidates,
  emailOutbox,
  interviews,
  media,
  recordings,
  roleplayResponses,
  roleplayScores,
  stageChanges,
  stageRatings,
} from '@/lib/db/schema'
import { STAGE_LABELS, STAGES, type Stage } from '@/lib/constants'
import { trainingState } from '@/lib/training'
import { moduleAttempts } from '@/lib/module-quiz'
import { practiceAttemptsFor } from '@/lib/practice'
import { PRACTICE_TASKS } from '@/lib/practice/tasks'
import { quizRequirement, roleplayRequirement } from '@/lib/pipeline'
import { mediaUrl, formatBytes } from '@/lib/media'
import { getSettings } from '@/lib/settings'
import { templateEnabledMap } from '@/lib/admin-queries'
import { daysSince, dayKey, firstName, fmtDate, fmtDateTime, fmtDuration, relativeTime, TZ } from '@/lib/format'
import { Alert, Avatar, Badge, Card, CardHeader, EmptyState, KeyValue, ProgressBar, STAGE_TONES, cx } from '@/components/ui'
import { MediaPlayer } from '@/components/media-player'
import { telHref } from '@/lib/phone'
import { ProfileActions } from './profile-actions'
import { LoginLinkButton } from './login-link'
import { emailConfigured } from '@/lib/env'
import { EmailLog, NotesPanel, RoleplayScoreForm, StageRating, type EmailView, type NoteView } from './panels'
import { InterviewPanel, type InterviewView } from './interview-panel'

const TABS = [
  { id: 'overview', label: 'Overview', icon: UserRound },
  { id: 'training', label: 'Training', icon: BookOpen },
  { id: 'assessments', label: 'Assessments', icon: ClipboardCheck },
  { id: 'interview', label: 'Interview', icon: CalendarClock },
  { id: 'notes', label: 'Notes & ratings', icon: MessageSquare },
  { id: 'history', label: 'History & emails', icon: History },
] as const
type Tab = (typeof TABS)[number]['id']

export async function generateMetadata(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const db = await getDb()
  const [c] = await db.select({ name: candidates.fullName }).from(candidates).where(eq(candidates.id, id))
  return { title: c?.name ?? 'Candidate' }
}

export default async function CandidateProfile(props: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const admin = await requireAdminPage('candidates.view')
  const { id } = await props.params
  const { tab: rawTab } = await props.searchParams
  const tab: Tab = (TABS.find((t) => t.id === rawTab)?.id ?? 'overview') as Tab
  const db = await getDb()
  const [c] = await db.select().from(candidates).where(eq(candidates.id, id))
  if (!c) notFound()

  const perms = await adminPermissions(admin)
  const s = await getSettings()
  const [notesRows, ratingRows, templates, admins] = await Promise.all([
    db.select().from(candidateNotes).where(eq(candidateNotes.candidateId, id)).orderBy(desc(candidateNotes.createdAt)),
    db.select().from(stageRatings).where(eq(stageRatings.candidateId, id)),
    templateEnabledMap(),
    db.select({ id: adminUsers.id, name: adminUsers.name }).from(adminUsers),
  ])
  const adminName = new Map(admins.map((a) => [a.id, a.name]))
  const notes: NoteView[] = notesRows.map((n) => ({
    id: n.id,
    author: n.authorName,
    mine: n.adminId === admin.id,
    stage: n.stage,
    body: n.body,
    at: n.createdAt.toISOString(),
    atLabel: relativeTime(n.createdAt),
  }))
  const myRating = (stage: Stage) => ratingRows.find((r) => r.stage === stage && r.adminId === admin.id)?.rating ?? null
  const teamAvg = (stage: Stage) => {
    const rs = ratingRows.filter((r) => r.stage === stage)
    return rs.length ? { avg: rs.reduce((a, r) => a + r.rating, 0) / rs.length, n: rs.length } : null
  }
  const emailOn = emailConfigured().ok
  const daysIn = daysSince(c.stageChangedAt)
  const deadlineParts = c.trainingDeadline
    ? { date: dayKey(c.trainingDeadline), time: new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(c.trainingDeadline) }
    : null

  return (
    <div>
      <Link href="/admin/candidates" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-brand-600">
        ← Candidates
      </Link>

      <header className="mb-5 flex flex-wrap items-start gap-4">
        <Avatar name={c.fullName} size={56} className="shadow-[var(--shadow-card)]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold sm:text-[28px]">{c.fullName}</h1>
            <Badge tone={STAGE_TONES[c.stage]} className="text-[13px]">
              {STAGE_LABELS[c.stage]}
            </Badge>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span>
              Applied {fmtDate(c.createdAt)} · {daysIn === 0 ? 'moved to this stage today' : `${daysIn} day${daysIn === 1 ? '' : 's'} in this stage`}
            </span>
            <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:text-brand-700">
              <Mail className="size-3.5" /> {c.email}
            </a>
            <a href={telHref(c.phone)} className="inline-flex items-center gap-1 hover:text-brand-700">
              <Phone className="size-3.5" /> {c.phone}
            </a>
            {c.linkedinUrl && (
              <a href={c.linkedinUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:text-brand-700">
                <Link2 className="size-3.5" /> LinkedIn
              </a>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ProfileActions
            candidate={{ id: c.id, name: c.fullName, stage: c.stage, hasPassword: !!c.passwordHash }}
            perms={{ move: perms['candidates.move'], delete: perms['candidates.delete'], deadline: perms['candidates.edit_deadline'] }}
            enabledTemplates={templates}
            rejectionDelayHours={Number(s.rejection_email_delay_hours) || 0}
            deadline={deadlineParts}
            emailOn={emailOn}
          />
        </div>
      </header>

      {!emailOn && !c.passwordHash && c.stage !== 'rejected' && perms['candidates.edit_deadline'] && (
        <Alert tone="warning" title={`${firstName(c.fullName)} can’t sign in to the candidate portal yet`} className="mb-5">
          Email isn’t connected, so the link to set a password never reached them. Without it they can’t open training, tests or interview booking. Get the
          link and send it to them yourself.
          <div>
            <LoginLinkButton candidate={{ id: c.id, name: c.fullName, hasPassword: false }} emailOn={false} />
          </div>
        </Alert>
      )}

      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Candidate sections">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin/candidates/${c.id}?tab=${t.id}`}
            scroll={false}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cx(
              'relative -mb-px flex h-11 items-center gap-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors',
              tab === t.id ? 'text-brand-700' : 'text-muted hover:text-ink',
            )}
          >
            <t.icon className="size-4" /> {t.label}
            <span className={cx('absolute inset-x-2 bottom-0 h-0.5 rounded-full', tab === t.id ? 'bg-brand-600' : 'bg-transparent')} />
          </Link>
        ))}
      </nav>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {tab === 'overview' && <Overview c={c} />}
          {tab === 'training' && <TrainingTab c={c} threshold={Number(s.watch_threshold_percent)} />}
          {tab === 'assessments' && <AssessmentsTab c={c} adminId={admin.id} canScore={perms['scores.write']} adminName={adminName} />}
          {tab === 'interview' && <InterviewTab c={c} perms={perms} templates={templates} adminName={adminName} />}
          {tab === 'notes' && (
            <>
              <Card>
                <CardHeader title="Stage ratings" description="Your 1–5 rating for each stage, and your team’s average." />
                <div className="divide-y divide-line">
                  {STAGES.filter((st) => st !== 'rejected' && st !== 'on_hold').map((st) => {
                    const avg = teamAvg(st)
                    const others = ratingRows.filter((r) => r.stage === st && r.adminId !== admin.id)
                    return (
                      <div key={st} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3.5 sm:px-6">
                        <span className="w-36 text-sm font-semibold">{STAGE_LABELS[st]}</span>
                        <StageRating candidateId={c.id} stage={st} mine={myRating(st)} canRate={perms['ratings.write']} />
                        <span className="text-sm text-muted">
                          {avg ? (
                            <>
                              Team average <strong className="text-ink">{avg.avg.toFixed(1)}</strong> from {avg.n}
                              {others.length > 0 && <span className="ml-1">({others.map((o) => `${adminName.get(o.adminId) ?? 'Former admin'}: ${o.rating}`).join(', ')})</span>}
                            </>
                          ) : (
                            'No ratings yet'
                          )}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </Card>
              <Card>
                <CardHeader title="Notes" description="Visible to your hiring team only. Each note is tagged with the stage it was written in." />
                <div className="p-5 sm:p-6">
                  <NotesPanel candidateId={c.id} notes={notes} canWrite={perms['notes.write']} isOwner={admin.role === 'owner'} />
                </div>
              </Card>
            </>
          )}
          {tab === 'history' && <HistoryTab c={c} canResend={perms['emails.manage']} />}
        </div>

        {/* Sidebar */}
        <aside className="space-y-6">
          <Card>
            <CardHeader title="Application" />
            <div className="p-5">
              <KeyValue
                items={[
                  ...(c.area ? [{ label: 'Area', value: c.area }] : []),
                  { label: 'Availability', value: <span className="capitalize">{c.availability.join(', ')}</span> },
                  { label: 'Experience', value: c.experience },
                  { label: 'Languages', value: c.languages.join(', ') },
                  { label: 'Heard about us', value: c.source },
                  { label: 'Portal login', value: c.lastLoginAt ? `Last ${relativeTime(c.lastLoginAt)}` : c.passwordHash ? 'Password set' : 'Password not set yet' },
                ]}
              />
            </div>
          </Card>
          {!['rejected', 'on_hold'].includes(c.stage) && (
            <Card>
              <CardHeader title={`Your rating: ${STAGE_LABELS[c.stage]}`} />
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <StageRating candidateId={c.id} stage={c.stage} mine={myRating(c.stage)} canRate={perms['ratings.write']} />
                <span className="text-xs text-muted">{teamAvg(c.stage) ? `Team ${teamAvg(c.stage)!.avg.toFixed(1)} (${teamAvg(c.stage)!.n})` : 'No team ratings'}</span>
              </div>
            </Card>
          )}
          {tab !== 'notes' && (
            <Card>
              <CardHeader title="Notes" />
              <div className="p-5">
                <NotesPanel candidateId={c.id} notes={notes} canWrite={perms['notes.write']} isOwner={admin.role === 'owner'} compact />
              </div>
            </Card>
          )}
        </aside>
      </div>
    </div>
  )
}

type Cand = typeof candidates.$inferSelect

/* ------------------------------------------------------------------ */

async function Overview({ c }: { c: Cand }) {
  const db = await getDb()
  const [intro] = await db
    .select({ r: recordings, m: media })
    .from(recordings)
    .innerJoin(media, eq(media.id, recordings.mediaId))
    .where(and(eq(recordings.candidateId, c.id), eq(recordings.type, 'intro')))
    .orderBy(desc(recordings.createdAt))
    .limit(1)
  const [resume] = c.resumeMediaId ? await db.select().from(media).where(eq(media.id, c.resumeMediaId)) : []
  const t = ['training', 'tests_submitted', 'interview', 'hired'].includes(c.stage) || c.trainingStartedAt ? await trainingState(c.id) : null
  const quiz = c.trainingCompletedAt ? await quizRequirement(c.id) : null
  const rp = c.trainingCompletedAt ? await roleplayRequirement(c.id) : null
  const [iv] = await db.select().from(interviews).where(eq(interviews.candidateId, c.id)).orderBy(desc(interviews.createdAt)).limit(1)

  return (
    <>
      <Card>
        <CardHeader
          title="Intro recording"
          description={intro ? `${intro.r.mediaType === 'video' ? 'Video' : 'Voice'} · ${fmtDuration(intro.r.durationSec)} · ${intro.r.source === 'uploaded' ? 'Uploaded file' : 'Recorded in the browser'}` : undefined}
        />
        <div className="p-5 sm:p-6">
          {intro ? (
            <>
              <MediaPlayer src={mediaUrl(intro.m.id)} kind={intro.r.mediaType} processing={intro.m.processing === 'queued' || intro.m.processing === 'running'} />
              <Transcript status={intro.r.transcriptStatus} text={intro.r.transcript} />
            </>
          ) : (
            <p className="text-sm text-muted">No intro recording found.</p>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Résumé" />
        <div className="p-5 sm:p-6">
          {resume ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <FileText className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{resume.originalFilename}</div>
                <div className="text-xs text-muted">{formatBytes(resume.sizeBytes)}</div>
              </div>
              {resume.contentType === 'application/pdf' && (
                <a href={mediaUrl(resume.id)} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand-700 hover:underline">
                  Open
                </a>
              )}
              <a href={mediaUrl(resume.id, { download: true })} className="inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:border-brand-300 hover:bg-brand-50">
                <Download className="size-4" /> Download
              </a>
            </div>
          ) : (
            <p className="text-sm text-muted">No résumé was uploaded (it’s optional).</p>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Progress at a glance" />
        <div className="grid gap-px overflow-hidden rounded-b-[var(--radius-card)] bg-line sm:grid-cols-2 lg:grid-cols-4">
          <Glance label="Training" value={t ? `${t.completedCount} of ${t.total}` : '–'} sub={c.trainingCompletedAt ? `Finished ${fmtDate(c.trainingCompletedAt)}` : c.trainingDeadline ? `Due ${fmtDate(c.trainingDeadline)}` : 'Not started'} href={`?tab=training`} />
          <Glance
            label="Quiz"
            value={quiz?.required ? (quiz.best !== null ? `${quiz.best}%` : 'Not taken') : quiz ? 'No quiz' : '–'}
            sub={quiz?.required ? (quiz.passed ? 'Passed' : quiz.attemptsUsed ? `${quiz.attemptsUsed} of ${quiz.allowed} attempts` : 'Open') : 'Opens after training'}
            href={`?tab=assessments`}
          />
          <Glance label="Roleplays" value={rp ? `${rp.answered} of ${rp.total}` : '–'} sub={rp ? (rp.done ? 'All answered' : 'In progress') : 'Opens after training'} href={`?tab=assessments`} />
          <Glance label="Interview" value={iv ? (iv.status === 'cancelled' ? 'Cancelled' : fmtDate(iv.startsAt)) : '–'} sub={iv ? (iv.decision ? `Decision: ${STAGE_LABELS[iv.decision]}` : iv.status === 'booked' ? 'Booked' : iv.status) : 'Not booked'} href={`?tab=interview`} />
        </div>
      </Card>
    </>
  )
}

function Glance({ label, value, sub, href }: { label: string; value: string; sub: string; href: string }) {
  return (
    <Link href={href} scroll={false} className="block bg-white p-5 transition-colors hover:bg-slate-50">
      <div className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</div>
      <div className="mt-1.5 text-xl font-bold">{value}</div>
      <div className="mt-0.5 text-xs text-muted">{sub}</div>
    </Link>
  )
}

function Transcript({ status, text }: { status: string; text: string | null }) {
  if (status === 'done' && text) {
    return (
      <details className="group mt-4 rounded-xl border border-line">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold">
          Transcript <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <p className="border-t border-line px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">{text}</p>
      </details>
    )
  }
  if (status === 'queued') return <p className="mt-3 text-xs text-muted">Transcript in progress…</p>
  if (status === 'failed') return <p className="mt-3 text-xs text-red-600">The transcript couldn’t be created.</p>
  return null
}

/* ------------------------------------------------------------------ */

async function TrainingTab({ c, threshold }: { c: Cand; threshold: number }) {
  if (!c.trainingStartedAt && !['training', 'tests_submitted', 'interview', 'hired'].includes(c.stage)) {
    return (
      <EmptyState icon={<BookOpen className="size-6" />} title="Training hasn’t started">
        Move {c.fullName.split(' ')[0]} to Training to unlock the modules and start their deadline.
      </EmptyState>
    )
  }
  const t = await trainingState(c.id)
  const tries = (await moduleAttempts(c.id)).filter((a) => a.status === 'submitted')
  const triesOf = (moduleId: string) => tries.filter((a) => a.moduleId === moduleId)
  const practice = await practiceAttemptsFor(c.id)
  const practiceOf = (moduleId: string) => practice.filter((a) => a.moduleId === moduleId)
  const anyTask = t.modules.some((m) => m.practiceTask)
  const overdue = !c.trainingCompletedAt && c.trainingDeadline && c.trainingDeadline.getTime() < Date.now()
  return (
    <Card>
      <CardHeader
        title={`${t.completedCount} of ${t.total} modules complete`}
        description={
          <>
            Started {fmtDateTime(c.trainingStartedAt)}
            {c.trainingCompletedAt ? ` · Finished ${fmtDateTime(c.trainingCompletedAt)}` : c.trainingDeadline ? ` · Deadline ${fmtDateTime(c.trainingDeadline)}` : ''}
          </>
        }
        action={overdue ? <Badge tone="red">Past deadline</Badge> : c.trainingCompletedAt ? <Badge tone="green">Complete</Badge> : null}
      />
      <div className="px-5 pt-4 sm:px-6">
        <ProgressBar value={t.total ? (t.completedCount / t.total) * 100 : 0} label="Modules complete" />
      </div>
      <div className="overflow-x-auto p-2 sm:p-3">
        <table className="w-full min-w-[620px] text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold tracking-wide text-muted uppercase">
              <th className="px-3 py-2">Module</th>
              <th className="px-3 py-2">Watched</th>
              <th className="px-3 py-2">Quiz</th>
              {anyTask && <th className="px-3 py-2">Practice task</th>}
              <th className="px-3 py-2">Completed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {t.modules.map((m) => (
              <tr key={m.module.id}>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2.5">
                    {m.completed ? <CheckCircle2 className="size-4 shrink-0 text-emerald-500" /> : m.unlocked ? <Circle className="size-4 shrink-0 text-brand-400" /> : <Lock className="size-4 shrink-0 text-slate-300" />}
                    <span className="font-medium">
                      {m.index + 1}. {m.module.title}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3">
                  {m.hasVideo ? (
                    <div className="flex items-center gap-2">
                      <ProgressBar value={m.progress?.watchPercent ?? 0} className="h-1.5 w-20" tone={(m.progress?.watchPercent ?? 0) >= threshold ? 'green' : 'brand'} />
                      <span className="text-xs text-muted tabular-nums">{Math.round(m.progress?.watchPercent ?? 0)}%</span>
                    </div>
                  ) : (
                    <span className="text-xs text-muted">No video</span>
                  )}
                </td>
                <td className="px-3 py-3 text-xs">
                  {triesOf(m.module.id).length ? (
                    <span className={m.progress?.knowledgeCheckAt ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                      {m.progress?.knowledgeCheckAt ? 'Passed' : 'Not passed'} · {m.progress?.knowledgeCheckScore ?? 0}% · {triesOf(m.module.id).length} {triesOf(m.module.id).length === 1 ? 'try' : 'tries'}
                    </span>
                  ) : m.knowledgeCheckCount ? (
                    <span className="text-muted">Not taken</span>
                  ) : (
                    <span className="text-slate-300">–</span>
                  )}
                </td>
                {anyTask && (
                  <td className="px-3 py-3 text-xs">
                    {practiceOf(m.module.id).length ? (
                      <span className={m.progress?.practicePassedAt ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                        {m.progress?.practicePassedAt ? 'Passed' : 'Not passed'} · {practiceOf(m.module.id).length} {practiceOf(m.module.id).length === 1 ? 'try' : 'tries'}
                      </span>
                    ) : m.practiceTask ? (
                      <span className="text-muted">Not done</span>
                    ) : (
                      <span className="text-slate-300">–</span>
                    )}
                  </td>
                )}
                <td className="px-3 py-3 text-xs text-muted">{m.progress?.completedAt ? fmtDateTime(m.progress.completedAt) : m.unlocked ? 'In progress' : 'Locked'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {tries.length > 0 && (
        <div className="border-t border-line px-5 py-5 sm:px-6">
          <h3 className="font-semibold">Quiz answers</h3>
          <ul className="mt-2 divide-y divide-line">
            {t.modules
              .filter((m) => triesOf(m.module.id).length)
              .map((m) => (
                <li key={m.module.id}>
                  <details className="group py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm">
                      <span className="font-medium">
                        {m.index + 1}. {m.module.title}
                      </span>
                      <span className="flex items-center gap-2 text-xs text-muted">
                        {triesOf(m.module.id).length} {triesOf(m.module.id).length === 1 ? 'try' : 'tries'}
                        <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                      </span>
                    </summary>
                    <ol className="mt-3 space-y-4">
                      {triesOf(m.module.id).map((a) => {
                        const wrong = a.items.filter((q) => a.answers[q.questionId] !== q.correctOptionId)
                        return (
                          <li key={a.id} className="rounded-xl bg-canvas px-4 py-3 text-sm">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <Badge tone={a.passed ? 'green' : 'amber'}>{a.passed ? 'Passed' : 'Not passed'}</Badge>
                              <span className="font-semibold">
                                {a.correctCount} of {a.total} right
                              </span>
                              <span className="text-xs text-muted">{fmtDateTime(a.submittedAt)}</span>
                            </div>
                            {wrong.length > 0 && (
                              <ul className="mt-2.5 space-y-2">
                                {wrong.map((q) => (
                                  <li key={q.questionId}>
                                    <p className="font-medium">{q.text}</p>
                                    <p className="text-red-700">Their answer: {q.options.find((o) => o.id === a.answers[q.questionId])?.text ?? 'None'}</p>
                                    <p className="text-emerald-700">Right answer: {q.options.find((o) => o.id === q.correctOptionId)?.text}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        )
                      })}
                    </ol>
                  </details>
                </li>
              ))}
          </ul>
        </div>
      )}
      {practice.length > 0 && (
        <div className="border-t border-line px-5 py-5 sm:px-6">
          <h3 className="font-semibold">Practice task tries</h3>
          <ol className="mt-3 space-y-3">
            {practice.map((a) => {
              const m = t.modules.find((x) => x.module.id === a.moduleId)
              return (
                <li key={a.id} className="rounded-xl bg-canvas px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Badge tone={a.passed ? 'green' : 'amber'}>{a.passed ? 'Passed' : 'Not passed'}</Badge>
                    <span className="font-semibold">
                      {a.rightCount} of {a.total} right
                    </span>
                    <span className="text-muted">
                      {m ? `${m.index + 1}. ` : ''}
                      {a.task in PRACTICE_TASKS ? PRACTICE_TASKS[a.task as keyof typeof PRACTICE_TASKS].title : a.task}
                    </span>
                    <span className="text-xs text-muted">{fmtDateTime(a.createdAt)}</span>
                  </div>
                  {a.wrong.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {a.wrong.map((w) => (
                        <li key={w.id}>
                          <span className="font-medium">{w.title}:</span> <span className="text-red-700">{w.why}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ */

async function AssessmentsTab({ c, adminId, canScore, adminName }: { c: Cand; adminId: string; canScore: boolean; adminName: Map<string, string> }) {
  if (!c.trainingCompletedAt) {
    return (
      <EmptyState icon={<ClipboardCheck className="size-6" />} title="Tests open after training">
        The quiz and roleplays unlock when {c.fullName.split(' ')[0]} finishes every training module.
      </EmptyState>
    )
  }
  const db = await getDb()
  const quiz = await quizRequirement(c.id)
  const responses = await db.select().from(roleplayResponses).where(eq(roleplayResponses.candidateId, c.id)).orderBy(asc(roleplayResponses.submittedAt))
  const recIds = responses.map((r) => r.recordingId).filter(Boolean) as string[]
  const recs = recIds.length ? await db.select({ r: recordings, m: media }).from(recordings).innerJoin(media, eq(media.id, recordings.mediaId)).where(inArray(recordings.id, recIds)) : []
  const recMap = new Map(recs.map((x) => [x.r.id, x]))
  const scores = responses.length ? await db.select().from(roleplayScores).where(inArray(roleplayScores.responseId, responses.map((r) => r.id))) : []
  const rp = await roleplayRequirement(c.id)

  return (
    <>
      <Card>
        <CardHeader
          title="Final quiz"
          description={quiz.required ? `Pass mark ${quiz.attempts[0]?.passMark ?? '–'}% · ${quiz.attemptsUsed} of ${quiz.allowed} attempts used` : 'There’s no quiz right now (it’s switched off or the question bank is empty).'}
          action={quiz.required ? quiz.passed ? <Badge tone="green">Passed</Badge> : quiz.done ? <Badge tone="red">Did not pass</Badge> : <Badge tone="blue">Open</Badge> : null}
        />
        {quiz.attempts.length ? (
          <div className="divide-y divide-line">
            {[...quiz.attempts].reverse().map((a, i) => {
              const used = a.submittedAt ? Math.round((a.submittedAt.getTime() - a.startedAt.getTime()) / 1000) : null
              return (
                <details key={a.id} className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-slate-50 sm:px-6">
                    <span className="text-sm font-semibold">Attempt {i + 1}</span>
                    {a.status === 'in_progress' ? (
                      <Badge tone="blue">In progress</Badge>
                    ) : (
                      <>
                        <span className={cx('text-lg font-bold', a.passed ? 'text-emerald-700' : 'text-red-600')}>{a.score}%</span>
                        <span className="text-sm text-muted">
                          {a.correctCount} of {a.total} correct
                        </span>
                        {a.timedOut && <Badge tone="amber">Time ran out</Badge>}
                      </>
                    )}
                    <span className="ml-auto flex items-center gap-3 text-xs text-muted">
                      {used !== null && (
                        <span className="inline-flex items-center gap-1">
                          <Timer className="size-3.5" /> {fmtDuration(used)}
                        </span>
                      )}
                      {fmtDateTime(a.submittedAt ?? a.startedAt)}
                      <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                    </span>
                  </summary>
                  <ol className="space-y-3 border-t border-line bg-slate-50/50 px-5 py-4 sm:px-6">
                    {a.items.map((it, qi) => {
                      const chosen = a.answers[it.questionId]
                      const right = chosen === it.correctOptionId
                      return (
                        <li key={it.questionId} className="text-sm">
                          <div className="flex gap-2 font-medium">
                            <span className={cx('mt-0.5 size-4 shrink-0 rounded-full', right ? 'bg-emerald-500' : 'bg-red-500')} aria-label={right ? 'Correct' : 'Incorrect'} />
                            {qi + 1}. {it.text}
                          </div>
                          <div className="mt-1 pl-6 text-xs text-muted">
                            Answered: <span className={right ? 'text-emerald-700' : 'text-red-600'}>{it.options.find((o) => o.id === chosen)?.text ?? 'No answer'}</span>
                            {!right && (
                              <>
                                {' '}
                                · Correct: <span className="text-emerald-700">{it.options.find((o) => o.id === it.correctOptionId)?.text}</span>
                              </>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </details>
              )
            })}
          </div>
        ) : (
          quiz.required && <p className="px-6 py-5 text-sm text-muted">Not taken yet.</p>
        )}
      </Card>

      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">Roleplays</h2>
        <span className="text-sm text-muted">
          {rp.answered} of {rp.total} answered
        </span>
      </div>
      {responses.length === 0 && <EmptyState title="No roleplay answers yet">They appear here as soon as they’re submitted.</EmptyState>}
      {responses.map((r) => {
        const rec = r.recordingId ? recMap.get(r.recordingId) : null
        const rs = scores.filter((x) => x.responseId === r.id)
        const mine = rs.find((x) => x.reviewerId === adminId) ?? null
        const avg = (k: 'tone' | 'accuracy' | 'problemSolving') => (rs.length ? rs.reduce((a, x) => a + x[k], 0) / rs.length : null)
        return (
          <Card key={r.id} id={`response-${r.id}`}>
            <CardHeader
              title={r.scenarioTitle}
              description={`Submitted ${fmtDateTime(r.submittedAt)}`}
              action={rs.length ? <Badge tone="green">Graded by {rs.length}</Badge> : <Badge tone="amber">Needs grading</Badge>}
            />
            <div className="space-y-5 p-5 sm:p-6">
              <details className="group rounded-xl bg-slate-50">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-sm font-semibold text-muted">
                  The scenario <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-4 pb-4 text-sm leading-relaxed whitespace-pre-wrap">{r.scenarioPrompt}</p>
              </details>
              {rec ? (
                <>
                  <MediaPlayer src={mediaUrl(rec.m.id)} kind={rec.r.mediaType} processing={rec.m.processing === 'queued' || rec.m.processing === 'running'} />
                  <Transcript status={rec.r.transcriptStatus} text={rec.r.transcript} />
                </>
              ) : r.textResponse ? (
                <blockquote className="rounded-xl border-l-4 border-brand-400 bg-brand-50/40 px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">{r.textResponse}</blockquote>
              ) : (
                <p className="text-sm text-muted">The recording was removed.</p>
              )}

              {rs.length > 0 && (
                <div className="rounded-xl border border-line">
                  <div className="grid grid-cols-3 divide-x divide-line border-b border-line text-center">
                    {(
                      [
                        ['Tone', avg('tone')],
                        ['Accuracy', avg('accuracy')],
                        ['Problem-solving', avg('problemSolving')],
                      ] as const
                    ).map(([l, v]) => (
                      <div key={l} className="px-2 py-3">
                        <div className="text-xl font-bold">{v?.toFixed(1)}</div>
                        <div className="text-xs text-muted">{l}</div>
                      </div>
                    ))}
                  </div>
                  <ul className="divide-y divide-line">
                    {rs.map((x) => (
                      <li key={x.id} className="px-4 py-2.5 text-sm">
                        <span className="font-semibold">{adminName.get(x.reviewerId) ?? 'Former admin'}</span>
                        <span className="ml-2 text-muted">
                          Tone {x.tone} · Accuracy {x.accuracy} · Problem-solving {x.problemSolving}
                        </span>
                        {x.comment && <p className="mt-1 text-slate-700">{x.comment}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {canScore && (
                <div className="rounded-xl border border-brand-200 bg-brand-50/30 p-4">
                  <div className="mb-3 text-sm font-semibold">{mine ? 'Your score' : 'Score this answer'}</div>
                  <RoleplayScoreForm responseId={r.id} initial={mine ? { tone: mine.tone, accuracy: mine.accuracy, problemSolving: mine.problemSolving, comment: mine.comment } : null} />
                </div>
              )}
            </div>
          </Card>
        )
      })}
    </>
  )
}

/* ------------------------------------------------------------------ */

async function InterviewTab({ c, perms, templates, adminName }: { c: Cand; perms: Record<string, boolean>; templates: Record<string, boolean>; adminName: Map<string, string> }) {
  const db = await getDb()
  const rows = await db.select().from(interviews).where(eq(interviews.candidateId, c.id)).orderBy(desc(interviews.createdAt))
  const current = rows.find((r) => r.status !== 'cancelled') ?? null
  const past = rows.filter((r) => r !== current)
  const toView = (iv: (typeof rows)[number]): InterviewView => ({
    id: iv.id,
    when: fmtDateTime(iv.startsAt),
    durationMin: iv.durationMin,
    status: iv.status,
    meetingUrl: iv.meetingUrl,
    provider: iv.meetingProvider,
    meetingError: iv.meetingError,
    rescheduleCount: iv.rescheduleCount,
    notes: iv.notes,
    decision: iv.decision,
    decidedBy: iv.decidedByAdminId ? (adminName.get(iv.decidedByAdminId) ?? null) : null,
    decidedAt: iv.decidedAt ? fmtDateTime(iv.decidedAt) : null,
    isPast: iv.startsAt.getTime() < Date.now(),
  })
  return (
    <>
      {current ? (
        <Card>
          <CardHeader title="Interview" />
          <div className="p-5 sm:p-6">
            <InterviewPanel
              iv={toView(current)}
              perms={{ manage: perms['interviews.manage'], notes: perms['interviews.notes'], decide: perms['candidates.move'] }}
              emailOn={{ hired: templates.hired !== false, rejected: templates.rejected !== false, on_hold: templates.on_hold !== false }}
            />
          </div>
        </Card>
      ) : c.stage === 'interview' ? (
        <EmptyState icon={<CalendarClock className="size-6" />} title="Waiting for the candidate to book" action={<Link href="/admin/interviews" className="text-sm font-semibold text-brand-700 hover:underline">Manage interview times</Link>}>
          They were invited to pick a time. Make sure there are open times they can choose from.
        </EmptyState>
      ) : (
        <EmptyState icon={<CalendarClock className="size-6" />} title="No interview yet">
          Move {c.fullName.split(' ')[0]} to the Interview stage to invite them to book a time.
        </EmptyState>
      )}
      {past.length > 0 && (
        <Card>
          <CardHeader title="Earlier bookings" />
          <ul className="divide-y divide-line">
            {past.map((iv) => (
              <li key={iv.id} className="flex items-center justify-between px-5 py-3 text-sm sm:px-6">
                <span>{fmtDateTime(iv.startsAt)}</span>
                <Badge tone="neutral">{iv.status === 'cancelled' ? 'Cancelled' : iv.status}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */

async function HistoryTab({ c, canResend }: { c: Cand; canResend: boolean }) {
  const db = await getDb()
  const [changes, emails] = await Promise.all([
    db.select().from(stageChanges).where(eq(stageChanges.candidateId, c.id)).orderBy(desc(stageChanges.createdAt)),
    db.select().from(emailOutbox).where(eq(emailOutbox.candidateId, c.id)).orderBy(desc(emailOutbox.createdAt)).limit(100),
  ])
  const emailViews: EmailView[] = emails.map((e) => ({
    id: e.id,
    subject: e.subject,
    to: e.toEmail,
    status: e.status,
    error: e.error,
    at: fmtDateTime(e.createdAt),
    sentAt: e.sentAt ? fmtDateTime(e.sentAt) : null,
  }))
  const hasUnsent = emails.some((e) => e.status === 'not_configured')
  return (
    <>
      <Card>
        <CardHeader title="Stage history" description="Every move, who made it and when." />
        <ol className="relative px-5 py-5 sm:px-6">
          {changes.map((ch, i) => (
            <li key={ch.id} className="relative flex gap-4 pb-5 last:pb-0">
              {i < changes.length - 1 && <span className="absolute top-6 left-[11px] h-[calc(100%-12px)] w-px bg-line" aria-hidden />}
              <span className={cx('relative mt-1 grid size-6 shrink-0 place-items-center rounded-full ring-4 ring-white', i === 0 ? 'bg-brand-600' : 'bg-slate-200')}>
                <span className={cx('size-2 rounded-full', i === 0 ? 'bg-white' : 'bg-slate-400')} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {ch.fromStage && (
                    <>
                      <Badge tone={STAGE_TONES[ch.fromStage]}>{STAGE_LABELS[ch.fromStage]}</Badge>
                      <span className="text-muted">→</span>
                    </>
                  )}
                  <Badge tone={STAGE_TONES[ch.toStage]}>{STAGE_LABELS[ch.toStage]}</Badge>
                </div>
                <div className="mt-1 text-xs text-muted">
                  {ch.changedByLabel} · {fmtDateTime(ch.createdAt)}
                </div>
                {ch.note && <p className="mt-1.5 text-sm text-slate-700">“{ch.note}”</p>}
              </div>
            </li>
          ))}
        </ol>
      </Card>
      <Card>
        <CardHeader title="Emails" description="Everything sent to this candidate, with delivery status." />
        <div className="px-5 sm:px-6">
          {hasUnsent && (
            <Alert tone="warning" className="mt-4">
              Some emails weren’t delivered because no email provider is connected. They can be sent once one is set up.
            </Alert>
          )}
          <EmailLog emails={emailViews} canResend={canResend} />
        </div>
      </Card>
    </>
  )
}
