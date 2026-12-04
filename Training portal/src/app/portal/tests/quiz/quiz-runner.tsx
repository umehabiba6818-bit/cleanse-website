'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, CheckCircle2, Timer, Send, XCircle } from 'lucide-react'
import { Button, LinkButton, ProgressBar, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { toast } from '@/components/toaster'
import { saveQuizAnswer, submitQuiz } from '../../actions'

type Item = { questionId: string; text: string; options: { id: string; text: string }[] }

export function QuizRunner({
  attemptId,
  items,
  initialAnswers,
  remainingMs,
  passMark,
}: {
  attemptId: string
  items: Item[]
  initialAnswers: Record<string, string>
  remainingMs: number
  passMark: number
}) {
  const router = useRouter()
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>(initialAnswers)
  const [left, setLeft] = useState(remainingMs)
  const [confirm, setConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<{ score: number; passed: boolean } | null>(null)
  const endAt = useRef(Date.now() + remainingMs)
  const submitted = useRef(false)
  const answersRef = useRef(answers)
  answersRef.current = answers

  const doSubmit = useCallback(
    async (auto = false) => {
      if (submitted.current) return
      submitted.current = true
      setSubmitting(true)
      const res = await submitQuiz(attemptId, answersRef.current)
      setSubmitting(false)
      setConfirm(false)
      if (!res.ok) {
        submitted.current = false
        toast(res.error, 'error')
        router.refresh()
        return
      }
      if (auto) toast("Time's up. Your answers were submitted.", 'info')
      setResult({ score: res.score, passed: res.passed })
    },
    [attemptId, router],
  )

  useEffect(() => {
    const id = window.setInterval(() => {
      const ms = endAt.current - Date.now()
      setLeft(Math.max(0, ms))
      if (ms <= 0) {
        window.clearInterval(id)
        void doSubmit(true)
      }
    }, 250)
    return () => window.clearInterval(id)
  }, [doSubmit])

  function pick(questionId: string, optionId: string) {
    setAnswers((a) => ({ ...a, [questionId]: optionId }))
    saveQuizAnswer(attemptId, questionId, optionId).then((r) => {
      if (!r.ok) toast(r.error, 'error')
    })
  }

  if (result) {
    return (
      <div className="mx-auto max-w-lg animate-fade-up">
        <div className="card overflow-hidden text-center">
          <div className={cx('px-6 py-10', result.passed ? 'bg-emerald-50' : 'bg-amber-50')}>
            <div className={cx('mx-auto grid size-16 place-items-center rounded-2xl', result.passed ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600')}>
              {result.passed ? <CheckCircle2 className="size-8" /> : <XCircle className="size-8" />}
            </div>
            <div className="mt-4 text-5xl font-extrabold tabular-nums">{result.score}%</div>
            <div className="mt-2 font-semibold">{result.passed ? 'You passed the quiz!' : `The pass mark is ${passMark}%`}</div>
          </div>
          <div className="p-6">
            <p className="text-sm text-muted">
              {result.passed
                ? 'Nice work. Finish any remaining roleplay scenarios to complete your tests.'
                : 'Check the Tests page to see if you have a retry available and when you can take it.'}
            </p>
            <LinkButton href="/portal/tests" className="mt-5">
              Back to tests <ArrowRight className="size-4" />
            </LinkButton>
          </div>
        </div>
      </div>
    )
  }

  const item = items[idx]
  const answeredCount = items.filter((i) => answers[i.questionId]).length
  const mins = Math.floor(left / 60000)
  const secs = Math.floor((left % 60000) / 1000)
  const low = left < 60_000

  return (
    <div className="mx-auto max-w-2xl">
      <div className="sticky top-[7.25rem] z-20 -mx-4 mb-6 border-b border-line bg-canvas/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:bg-white/90">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-semibold">
            Question {idx + 1} <span className="text-muted">of {items.length}</span>
          </div>
          <div
            className={cx('flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-bold tabular-nums', low ? 'animate-pulse-dot bg-red-100 text-red-700' : 'bg-navy-900 text-white')}
            role="timer"
            aria-label={`${mins} minutes ${secs} seconds left`}
          >
            <Timer className="size-4" /> {mins}:{String(secs).padStart(2, '0')}
          </div>
        </div>
        <ProgressBar value={(answeredCount / items.length) * 100} className="mt-2.5" label={`${answeredCount} of ${items.length} answered`} />
      </div>

      <div key={item.questionId} className="card animate-fade-in p-5 sm:p-8">
        <h2 className="text-xl leading-snug font-bold">{item.text}</h2>
        <div className="mt-6 space-y-2.5" role="radiogroup" aria-label="Answers">
          {item.options.map((o, oi) => {
            const on = answers[item.questionId] === o.id
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pick(item.questionId, o.id)}
                className={cx(
                  'flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-[15px] transition-all',
                  on ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100' : 'border-line hover:border-brand-300 hover:bg-slate-50',
                )}
              >
                <span className={cx('grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold', on ? 'bg-brand-600 text-white' : 'bg-slate-100 text-muted')}>
                  {String.fromCharCode(65 + oi)}
                </span>
                <span className="flex-1">{o.text}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <Button variant="secondary" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0}>
          <ArrowLeft className="size-4" /> Previous
        </Button>
        {idx < items.length - 1 ? (
          <Button onClick={() => setIdx((i) => i + 1)}>
            Next <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button variant="success" onClick={() => setConfirm(true)}>
            <Send className="size-4" /> Submit quiz
          </Button>
        )}
      </div>

      <nav className="mt-6 flex flex-wrap justify-center gap-1.5" aria-label="Jump to question">
        {items.map((it, i) => (
          <button
            key={it.questionId}
            onClick={() => setIdx(i)}
            aria-label={`Question ${i + 1}${answers[it.questionId] ? ', answered' : ''}`}
            aria-current={i === idx ? 'step' : undefined}
            className={cx(
              'size-9 rounded-lg text-xs font-bold transition-colors',
              i === idx ? 'bg-navy-900 text-white' : answers[it.questionId] ? 'bg-brand-100 text-brand-800' : 'bg-white text-muted ring-1 ring-line hover:ring-brand-300',
            )}
          >
            {i + 1}
          </button>
        ))}
      </nav>

      <Modal
        open={confirm}
        onClose={() => !submitting && setConfirm(false)}
        title="Submit your quiz?"
        description={
          answeredCount < items.length
            ? `You've answered ${answeredCount} of ${items.length} questions. Unanswered questions count as wrong.`
            : 'You answered every question. You can’t change your answers after submitting.'
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(false)} disabled={submitting}>
            Keep working
          </Button>
          <Button variant="success" onClick={() => doSubmit()} disabled={submitting}>
            {submitting && <Spinner />} Submit
          </Button>
        </div>
      </Modal>
    </div>
  )
}
