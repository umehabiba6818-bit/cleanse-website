'use client'

import { useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, ClipboardCheck, Lock, PlayCircle, RotateCcw, XCircle } from 'lucide-react'
import { Button, Card, CardHeader, LinkButton, cx } from '@/components/ui'
import { Spinner } from '@/components/client-ui'
import { toast } from '@/components/toaster'
import type { ModuleQuizResult, ServedQuestion } from '@/lib/module-quiz'
import { startModuleQuiz, submitModuleQuiz } from '../../actions'

export type QuizInfo = {
  count: number
  needed: number
  tries: number
  last: { correct: number; total: number } | null
  open: { id: string; questions: ServedQuestion[] } | null
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

/** The quiz at the end of a module. Passing it finishes the module; a failed try can be repeated with other questions. */
export function ModuleQuiz({
  moduleId,
  info,
  required,
  videoOk,
  threshold,
  canEdit,
  passed,
  onPassed,
  practiceHref,
  onSeek,
  nextModule,
}: {
  moduleId: string
  info: QuizInfo
  required: boolean
  videoOk: boolean
  threshold: number
  canEdit: boolean
  passed: boolean
  /** completed: the module is finished (no practice task left). */
  onPassed: (r: { completed: boolean; allComplete: boolean }) => void
  /** Set while a practice task still comes after this quiz. */
  practiceHref: string | null
  onSeek: ((sec: number) => void) | null
  nextModule: { id: string; title: string } | null
}) {
  const [attempt, setAttempt] = useState<{ id: string; questions: ServedQuestion[] } | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<ModuleQuizResult | null>(null)
  const [last, setLast] = useState(info.last)
  const [resume, setResume] = useState(info.open)
  const [busy, setBusy] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const toTop = () => requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

  async function start() {
    if (resume) {
      setAttempt(resume)
      setResume(null)
      toTop()
      return
    }
    setBusy(true)
    const res = await startModuleQuiz(moduleId)
    setBusy(false)
    if (!res.ok) return toast(res.error, 'error')
    setAnswers({})
    setResult(null)
    setAttempt({ id: res.attemptId, questions: res.questions })
    toTop()
  }

  async function submit() {
    if (!attempt) return
    setBusy(true)
    const res = await submitModuleQuiz(moduleId, attempt.id, answers)
    setBusy(false)
    if (!res.ok) return toast(res.error, 'error')
    setResult(res.result)
    setLast({ correct: res.result.correct, total: res.result.total })
    setAttempt(null)
    toTop()
    if (res.result.passed) onPassed({ completed: res.completed, allComplete: res.allComplete })
  }

  const answered = attempt ? attempt.questions.filter((q) => answers[q.id]).length : 0
  const rule = `${info.count} question${info.count === 1 ? '' : 's'}. Get ${info.needed} right to pass.`

  return (
    <div ref={top} id="quiz" className="scroll-mt-32">
      <Card>
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              <ClipboardCheck className="size-4 text-brand-600" /> Module quiz
            </span>
          }
          description={required ? `${rule} Passing opens ${practiceHref ? 'the practice task' : 'the next module'}.` : `${rule} This quiz is optional.`}
        />
        <div className="p-5 sm:p-6">
          {result ? (
            <Result result={result} busy={busy} onRetry={start} onSeek={onSeek} nextModule={practiceHref ? null : nextModule} practiceHref={practiceHref} />
          ) : attempt ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
              className="space-y-6"
            >
              {attempt.questions.map((q, i) => (
                <fieldset key={q.id}>
                  <legend className="mb-2 font-semibold">
                    {i + 1}. {q.text}
                  </legend>
                  <div className="space-y-2">
                    {q.options.map((o) => (
                      <label
                        key={o.id}
                        className={cx(
                          'flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[15px] transition-colors',
                          answers[q.id] === o.id ? 'border-brand-400 bg-brand-50' : 'border-line hover:border-slate-300',
                        )}
                      >
                        <input type="radio" name={q.id} className="size-4 shrink-0" checked={answers[q.id] === o.id} onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))} />
                        <span className="flex-1">{o.text}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <span className="text-sm text-muted tabular-nums" aria-live="polite">
                  {answered} of {attempt.questions.length} answered
                </span>
                <Button type="submit" disabled={busy || answered < attempt.questions.length}>
                  {busy && <Spinner />} Submit answers
                </Button>
              </div>
            </form>
          ) : passed ? (
            <p className="flex items-center gap-2 font-semibold text-emerald-700">
              <CheckCircle2 className="size-5 shrink-0" /> You passed this quiz{last ? ` with ${last.correct} of ${last.total} right` : ''}.
            </p>
          ) : !videoOk ? (
            <p className="flex items-start gap-2.5 text-[15px] text-muted">
              <Lock className="mt-0.5 size-4 shrink-0" /> The quiz opens when you&apos;ve watched {threshold}% of the video.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-[15px] text-muted">
                {last ? (
                  <>
                    Last try: {last.correct} of {last.total} right. A new try brings new questions.
                  </>
                ) : (
                  <>You can try as many times as you need. Each try brings new questions.</>
                )}
              </p>
              <Button onClick={start} disabled={busy || !canEdit}>
                {busy && <Spinner />} {resume ? 'Continue the quiz' : last ? 'Try again' : 'Start the quiz'}
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}

function Result({
  result,
  busy,
  onRetry,
  onSeek,
  nextModule,
  practiceHref,
}: {
  practiceHref: string | null
  result: ModuleQuizResult
  busy: boolean
  onRetry: () => void
  onSeek: ((sec: number) => void) | null
  nextModule: { id: string; title: string } | null
}) {
  return (
    <div className="space-y-6">
      <div role="status" className={cx('flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3.5', result.passed ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-950')}>
        <div>
          <div className="font-semibold">
            {result.passed ? 'You passed' : 'Not yet'}: {result.correct} of {result.total} right
          </div>
          {!result.passed && <div className="text-sm">You need {result.needed}. Go over the ones you missed, then try again.</div>}
        </div>
        {result.passed && practiceHref && (
          <a href={practiceHref} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700">
            Practice task <ArrowRight className="size-4" />
          </a>
        )}
        {result.passed && nextModule && (
          <LinkButton size="sm" variant="success" href={`/portal/training/${nextModule.id}`}>
            Next module <ArrowRight className="size-4" />
          </LinkButton>
        )}
        {!result.passed && (
          <Button size="sm" onClick={onRetry} disabled={busy}>
            {busy ? <Spinner /> : <RotateCcw className="size-4" />} Try again
          </Button>
        )}
      </div>
      <ol className="space-y-5">
        {result.questions.map((q, i) => (
          <li key={q.id}>
            <p className="flex items-start gap-2 font-semibold">
              {q.correct ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-label="Right" /> : <XCircle className="mt-0.5 size-5 shrink-0 text-red-500" aria-label="Wrong" />}
              <span>
                {i + 1}. {q.text}
              </span>
            </p>
            <div className="mt-1.5 space-y-1.5 pl-7 text-[15px]">
              <p className={q.correct ? 'text-ink' : 'text-red-700'}>
                Your answer: {q.options.find((o) => o.id === q.picked)?.text}
              </p>
              {!q.correct && q.correctOptionId && <p>Right answer: {q.options.find((o) => o.id === q.correctOptionId)?.text}</p>}
              {q.explanation && <p className="text-sm text-muted">{q.explanation}</p>}
              {!q.correct &&
                (q.videoAtSec !== null && onSeek ? (
                  <button type="button" onClick={() => onSeek(q.videoAtSec!)} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
                    <PlayCircle className="size-4" /> Watch this part again ({clock(q.videoAtSec)})
                  </button>
                ) : (
                  !result.passed && <p className="text-sm text-muted">Look for this in the video or the written summary.</p>
                ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
