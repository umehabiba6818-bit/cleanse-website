import { and, desc, eq } from 'drizzle-orm'
import { ArrowRight, CalendarCheck, CheckCircle2, Clock, FileText, GraduationCap, Hourglass, PartyPopper, PauseCircle, Video } from 'lucide-react'
import { requireCandidatePage } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { recordings } from '@/lib/db/schema'
import { visibleStage } from '@/lib/portal'
import { getSettings, reviewTimeSentence } from '@/lib/settings'
import { trainingState } from '@/lib/training'
import { quizRequirement, roleplayRequirement } from '@/lib/pipeline'
import { activeInterview, type InterviewRow } from '@/lib/interviews'
import { getMedia, mediaUrl } from '@/lib/media'
import { firstName, fmtDate, fmtDateTime, fmtDuration } from '@/lib/format'
import { Alert, Card, CardHeader, KeyValue, LinkButton, ProgressBar, cx } from '@/components/ui'
import { MediaPlayer } from '@/components/media-player'
import type { Stage } from '@/lib/constants'

export default async function PortalHome(props: { searchParams: Promise<{ welcome?: string }> }) {
  const c = await requireCandidatePage()
  const { welcome } = await props.searchParams
  const stage = await visibleStage(c)
  const s = await getSettings()
  const db = await getDb()
  const training = ['training', 'tests_submitted', 'interview', 'hired'].includes(stage) ? await trainingState(c.id) : null
  const quiz = c.trainingCompletedAt ? await quizRequirement(c.id) : null
  const roleplay = c.trainingCompletedAt ? await roleplayRequirement(c.id) : null
  const interview = stage === 'interview' || stage === 'hired' ? await activeInterview(c.id) : null
  const [intro] = await db
    .select()
    .from(recordings)
    .where(and(eq(recordings.candidateId, c.id), eq(recordings.type, 'intro')))
    .orderBy(desc(recordings.createdAt))
    .limit(1)
  const introMedia = intro ? await getMedia(intro.mediaId) : null
  const resume = await getMedia(c.resumeMediaId)

  const steps = journey(stage, !!c.trainingCompletedAt)

  return (
    <div className="space-y-6">
      {welcome && (
        <Alert tone="success" title="Your password is set">
          You can log in at any time to check your status.
        </Alert>
      )}

      {/* Status hero */}
      <section className="hero-bg relative animate-fade-up overflow-hidden rounded-[20px] p-6 text-white shadow-[var(--shadow-lift)] sm:p-8">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative">
          <div className="text-sm font-medium text-brand-200">Hi {firstName(c.fullName)}</div>
          <StageMessage stage={stage} c={c} s={s} training={training} quiz={quiz} roleplay={roleplay} interview={interview} />
          <ol className="mt-8 grid grid-cols-4 gap-2" aria-label="Your hiring journey">
            {steps.map((st, i) => (
              <li key={st.label} className="min-w-0">
                <div
                  className={cx(
                    'h-1.5 rounded-full',
                    st.state === 'done' ? 'bg-emerald-400' : st.state === 'current' ? 'bg-gradient-to-r from-brand-400 to-cyan-glow' : 'bg-white/15',
                  )}
                />
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold sm:text-sm">
                  {st.state === 'done' ? <CheckCircle2 className="size-3.5 shrink-0 text-emerald-300" /> : <span className="text-white/40">{i + 1}</span>}
                  <span className={cx('truncate', st.state === 'upcoming' ? 'text-white/45' : 'text-white')}>{st.label}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Your application" description={`Submitted ${fmtDate(c.createdAt)}`} />
          <div className="p-5 sm:p-6">
            <KeyValue
              items={[
                { label: 'Email', value: c.email },
                { label: 'Phone', value: c.phone },
                ...(c.area ? [{ label: 'Area', value: c.area }] : []),
                { label: 'Availability', value: c.availability.map((a) => a[0].toUpperCase() + a.slice(1)).join(', ') },
                { label: 'Experience', value: c.experience },
                { label: 'Languages', value: c.languages.join(', ') },
              ]}
            />
            {resume && (
              <a
                href={mediaUrl(resume.id, { download: true })}
                className="mt-5 inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:border-brand-300 hover:bg-brand-50"
              >
                <FileText className="size-4 text-brand-600" /> {resume.originalFilename}
              </a>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Your intro recording" description={intro ? `${intro.mediaType === 'video' ? 'Video' : 'Voice'} · ${fmtDuration(intro.durationSec)}` : undefined} />
          <div className="p-5 sm:p-6">
            {intro && introMedia ? (
              <MediaPlayer src={mediaUrl(introMedia.id)} kind={intro.mediaType} processing={introMedia.processing === 'queued' || introMedia.processing === 'running'} />
            ) : (
              <p className="text-sm text-muted">No recording found.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}

type Step = { label: string; state: 'done' | 'current' | 'upcoming' }

function journey(stage: Stage, trainingDone: boolean): Step[] {
  const order = ['Apply', 'Train', 'Test', 'Interview']
  let current = 0
  if (stage === 'applied' || stage === 'rejected' || stage === 'on_hold') current = 0
  if (stage === 'training') current = trainingDone ? 2 : 1
  if (stage === 'tests_submitted') current = 2
  if (stage === 'interview') current = 3
  if (stage === 'hired') current = 4
  return order.map((label, i) => ({
    label,
    state: i < current || (i === 0 && stage !== 'applied' && stage !== 'rejected' && stage !== 'on_hold') ? 'done' : i === current ? 'current' : 'upcoming',
  }))
}

function StageMessage({
  stage,
  c,
  s,
  training,
  quiz,
  roleplay,
  interview,
}: {
  stage: Stage
  c: Awaited<ReturnType<typeof requireCandidatePage>>
  s: Awaited<ReturnType<typeof getSettings>>
  training: Awaited<ReturnType<typeof trainingState>> | null
  quiz: Awaited<ReturnType<typeof quizRequirement>> | null
  roleplay: Awaited<ReturnType<typeof roleplayRequirement>> | null
  interview: InterviewRow | null
}) {
  const H = ({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) => (
    <h1 className="mt-2 flex items-start gap-3 text-2xl font-bold text-white sm:text-3xl">
      <Icon className="mt-1 size-7 shrink-0 text-brand-300" aria-hidden />
      <span>{children}</span>
    </h1>
  )
  const P = ({ children }: { children: React.ReactNode }) => <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-white/75">{children}</p>

  switch (stage) {
    case 'applied':
      return (
        <>
          <H icon={Hourglass}>We&apos;re reviewing your application</H>
          <P>{reviewTimeSentence(s)} We&apos;ll email you as soon as there&apos;s an update.</P>
        </>
      )
    case 'training': {
      if (c.trainingCompletedAt) {
        const left = [quiz && quiz.required && !quiz.done ? 'the quiz' : null, roleplay && !roleplay.done ? `${roleplay.total - roleplay.answered} roleplay answer${roleplay.total - roleplay.answered === 1 ? '' : 's'}` : null].filter(Boolean)
        return (
          <>
            <H icon={CheckCircle2}>Training complete. Your tests are open</H>
            <P>{left.length ? `Still to do: ${left.join(' and ')}.` : 'Everything is submitted.'}</P>
            <LinkButton href="/portal/tests" className="mt-5" size="lg">
              Go to your tests <ArrowRight className="size-4" />
            </LinkButton>
          </>
        )
      }
      const done = training?.completedCount ?? 0
      const total = training?.total ?? 0
      const overdue = c.trainingDeadline && c.trainingDeadline.getTime() < Date.now()
      return (
        <>
          <H icon={GraduationCap}>You&apos;re in training</H>
          <P>
            Work through the video modules at your own pace. When you finish them all, your tests unlock.
            {c.trainingDeadline && (
              <>
                {' '}
                {overdue ? 'Your deadline was ' : 'Please finish by '}
                <strong className="text-white">{fmtDateTime(c.trainingDeadline)}</strong>.
              </>
            )}
          </P>
          <div className="mt-5 max-w-md">
            <div className="mb-1.5 flex justify-between text-sm">
              <span className="font-semibold">
                {done} of {total} complete
              </span>
              <span className="text-white/60">{total ? Math.round((done / total) * 100) : 0}%</span>
            </div>
            <ProgressBar value={total ? (done / total) * 100 : 0} className="bg-white/15" label="Training progress" />
          </div>
          <LinkButton href="/portal/training" className="mt-5" size="lg">
            {done ? 'Continue training' : 'Start training'} <ArrowRight className="size-4" />
          </LinkButton>
        </>
      )
    }
    case 'tests_submitted':
      return (
        <>
          <H icon={CheckCircle2}>Your tests are submitted</H>
          <P>
            Thanks for completing everything. Our team is reviewing your answers
            {quiz?.required && quiz.best !== null ? ` (your quiz score: ${quiz.best}%)` : ''}. We&apos;ll email you about the next step.
          </P>
        </>
      )
    case 'interview':
      return interview ? (
        <>
          <H icon={CalendarCheck}>Your interview is booked</H>
          <P>
            <strong className="text-white">{fmtDateTime(interview.startsAt)}</strong> · {interview.durationMin} minutes
          </P>
          <LinkButton href="/portal/interview" className="mt-5" size="lg">
            <Video className="size-4" /> View interview details
          </LinkButton>
        </>
      ) : (
        <>
          <H icon={CalendarCheck}>You&apos;re invited to interview</H>
          <P>Pick a time that works for you. Your calendar invite is emailed as soon as you book.</P>
          <LinkButton href="/portal/interview" className="mt-5" size="lg">
            Pick an interview time <ArrowRight className="size-4" />
          </LinkButton>
        </>
      )
    case 'hired':
      return (
        <>
          <H icon={PartyPopper}>Welcome to Cleanse Co!</H>
          <P>Congratulations on your new role. Our team will contact you with your next steps.</P>
        </>
      )
    case 'on_hold':
      return (
        <>
          <H icon={PauseCircle}>Your application is on hold</H>
          <P>Thanks for your patience. We&apos;ll be in touch if anything changes.</P>
        </>
      )
    case 'rejected':
      return (
        <>
          <H icon={Hourglass}>Thank you for applying</H>
          <P>
            We&apos;ve decided not to move forward with your application at this time. We appreciate the time you put into it and wish you all the best in your
            search.
          </P>
        </>
      )
  }
}
