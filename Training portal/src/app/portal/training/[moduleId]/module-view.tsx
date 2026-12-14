'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, Download, FileText, ListChecks, Lightbulb, Clapperboard, XCircle } from 'lucide-react'
import { TrainingPlayer } from '@/components/training-player'
import { StoreButtons } from '@/app/cleaner/store-buttons'
import { Button, Card, CardHeader, cx } from '@/components/ui'
import { Spinner } from '@/components/client-ui'
import { toast } from '@/components/toaster'
import type { VideoSource } from '@/lib/video-url'
import { completeModule, submitKnowledgeCheck } from '../../actions'

type Q = { id: string; text: string; options: { id: string; text: string }[] }

export function ModuleView(props: {
  moduleId: string
  objectives: string
  summary: string
  checklist: string[]
  source: VideoSource | null
  processing: boolean
  threshold: number
  initialPercent: number
  initialPosition: number
  completed: boolean
  canEdit: boolean
  requireCheck: boolean
  checkDone: boolean
  checkScore: number | null
  checkQuestions: Q[]
  attachments: { id: string; title: string; url: string; playUrl?: string; size: string; kind: string }[]
  nextModule: { id: string; title: string } | null
}) {
  const router = useRouter()
  const [percent, setPercent] = useState(props.initialPercent)
  const [completed, setCompleted] = useState(props.completed)
  const [checkDone, setCheckDone] = useState(props.checkDone)
  const [busy, setBusy] = useState(false)
  const [ticks, setTicks] = useState<Record<number, boolean>>({})
  const onProgress = useCallback((p: number) => setPercent(p), [])

  const storeKey = `cleanse-checklist-${props.moduleId}`
  useEffect(() => {
    try {
      setTicks(JSON.parse(localStorage.getItem(storeKey) || '{}'))
    } catch {
      /* ignore */
    }
  }, [storeKey])
  const toggle = (i: number) => {
    const next = { ...ticks, [i]: !ticks[i] }
    setTicks(next)
    localStorage.setItem(storeKey, JSON.stringify(next))
  }

  const videos = props.attachments.filter((a) => a.playUrl)
  const downloads = props.attachments.filter((a) => !a.playUrl)
  const videoOk = !props.source || percent >= props.threshold
  const checkOk = !props.requireCheck || checkDone
  const canComplete = props.canEdit && !completed && videoOk && checkOk

  async function markComplete() {
    setBusy(true)
    const res = await completeModule(props.moduleId)
    setBusy(false)
    if (!res.ok) {
      toast(res.error, 'error')
      return
    }
    setCompleted(true)
    toast(res.allComplete ? 'Training complete! Your tests are unlocked.' : 'Module complete. The next one is unlocked.')
    router.refresh()
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-6">
        {props.source ? (
          <>
            <TrainingPlayer
              moduleId={props.moduleId}
              source={props.source}
              initialPercent={props.initialPercent}
              initialPosition={props.initialPosition}
              threshold={props.threshold}
              onProgress={onProgress}
            />
            {props.processing && <p className="-mt-3 text-xs text-muted">This video is being optimized for phones. It plays now; quality may improve shortly.</p>}
          </>
        ) : videos.length ? null : (
          <div className="grid aspect-video place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <div>
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                <Clapperboard className="size-6" />
              </div>
              <div className="mt-3 font-semibold">Video coming soon</div>
              <p className="mt-1 max-w-sm text-sm text-muted">Cleanse Co hasn&apos;t added the video for this module yet. Read the notes below, then mark it complete.</p>
            </div>
          </div>
        )}

        {videos.map((v, i) => (
          <section key={v.id} className="space-y-2">
            <h2 className="text-base font-semibold">
              <span className="text-muted">Video {i + (props.source ? 2 : 1)}</span> · {v.title}
            </h2>
            <video src={v.playUrl} controls playsInline preload="metadata" className="aspect-video w-full rounded-2xl bg-black" />
          </section>
        ))}

        <Card>
          <CardHeader title="What you'll learn" />
          <div className="p-5 sm:p-6">
            <p className="leading-relaxed">{props.objectives}</p>
            {props.summary ? (
              <div className="prose-body mt-4 border-t border-line pt-4 whitespace-pre-line text-[15px] leading-relaxed text-ink/90">
                <Linked text={props.summary} />
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-canvas px-4 py-3 text-sm text-muted">The written summary for this module hasn&apos;t been added yet.</p>
            )}
          </div>
        </Card>

        {props.checklist.length > 0 && (
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><ListChecks className="size-4 text-brand-600" /> Checklist</span>} description="Tick these off as you go. Only you can see this." />
            <ul className="divide-y divide-line">
              {props.checklist.map((item, i) => (
                <li key={i}>
                  <label className="flex cursor-pointer items-start gap-3 px-5 py-3 hover:bg-slate-50 sm:px-6">
                    <input type="checkbox" className="mt-0.5 size-4" checked={!!ticks[i]} onChange={() => toggle(i)} />
                    <span className={cx('text-[15px]', ticks[i] && 'text-muted line-through')}>{item}</span>
                  </label>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {props.checkQuestions.length > 0 && (
          <KnowledgeCheck
            moduleId={props.moduleId}
            questions={props.checkQuestions}
            required={props.requireCheck}
            done={checkDone}
            lastScore={props.checkScore}
            onDone={() => setCheckDone(true)}
          />
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-32 lg:self-start">
        <Card className="p-5">
          {completed ? (
            <div className="text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="size-6" />
              </div>
              <div className="mt-3 font-semibold">Module complete</div>
              {props.nextModule ? (
                <Link
                  href={`/portal/training/${props.nextModule.id}`}
                  className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-brand-600 px-4 py-3 text-left text-sm font-semibold text-white transition-colors hover:bg-brand-700"
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-brand-100">Next module</span>
                    <span className="block truncate">{props.nextModule.title}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0" />
                </Link>
              ) : (
                <Link href="/portal/tests" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
                  Go to your tests <ArrowRight className="size-4" />
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="font-semibold">Finish this module</div>
              <ul className="mt-3 space-y-2 text-sm">
                {props.source && (
                  <Req ok={percent >= props.threshold}>
                    Watch at least {props.threshold}% of the video ({Math.round(percent)}% so far)
                  </Req>
                )}
                {props.requireCheck && <Req ok={checkDone}>Complete the knowledge check</Req>}
                {!props.source && <Req ok>Read the module notes</Req>}
              </ul>
              <Button className="mt-4 w-full" size="lg" onClick={markComplete} disabled={!canComplete || busy}>
                {busy ? <Spinner /> : <CheckCircle2 className="size-4" />} Mark complete
              </Button>
              {!props.canEdit && <p className="mt-2 text-xs text-muted">Training is closed, so progress can&apos;t change now.</p>}
            </>
          )}
        </Card>

        {/apps\.apple\.com|play\.google\.com/.test(props.summary) && (
          <Card className="p-5">
            <div className="font-semibold">Get the Cleanse Co app</div>
            <p className="mt-1 text-sm text-muted">Download it on your phone.</p>
            <StoreButtons className="mt-4" />
          </Card>
        )}

        {downloads.length > 0 && (
          <Card>
            <CardHeader title="Downloads" />
            <ul className="divide-y divide-line">
              {downloads.map((a) => (
                <li key={a.id}>
                  <a href={a.url} className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-brand-50/60">
                    <FileText className="size-4 shrink-0 text-brand-600" />
                    <span className="min-w-0 flex-1 truncate font-medium">{a.title}</span>
                    <span className="text-xs text-muted">{a.size}</span>
                    <Download className="size-4 text-muted" />
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </aside>
    </div>
  )
}

/** Text with its web addresses turned into links. */
function Linked({ text }: { text: string }) {
  return (
    <>
      {text.split(/(https?:\/\/[^\s)]+)/g).map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-brand-700 underline underline-offset-2">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  )
}

function Req({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <CheckCircle2 className={cx('mt-0.5 size-4 shrink-0', ok ? 'text-emerald-500' : 'text-slate-300')} />
      <span className={ok ? 'text-ink' : 'text-muted'}>{children}</span>
    </li>
  )
}

function KnowledgeCheck({
  moduleId,
  questions,
  required,
  done,
  lastScore,
  onDone,
}: {
  moduleId: string
  questions: Q[]
  required: boolean
  done: boolean
  lastScore: number | null
  onDone: () => void
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<{ score: number; results: { questionId: string; correct: boolean; correctOptionId: string; explanation: string | null }[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const allAnswered = questions.every((q) => answers[q.id])

  async function submit() {
    setBusy(true)
    const res = await submitKnowledgeCheck(moduleId, answers)
    setBusy(false)
    if (!res.ok) return toast(res.error, 'error')
    setResult({ score: res.score, results: res.results })
    onDone()
  }

  return (
    <Card>
      <CardHeader
        title={<span className="flex items-center gap-2"><Lightbulb className="size-4 text-amber-500" /> Knowledge check</span>}
        description={`${questions.length} quick question${questions.length > 1 ? 's' : ''}${required ? ' · required to complete this module' : ' · optional'}${done && lastScore !== null && !result ? ` · last score ${lastScore}%` : ''}`}
      />
      <div className="space-y-5 p-5 sm:p-6">
        {questions.map((q, qi) => {
          const r = result?.results.find((x) => x.questionId === q.id)
          return (
            <fieldset key={q.id}>
              <legend className="mb-2 font-semibold">
                {qi + 1}. {q.text}
              </legend>
              <div className="space-y-2">
                {q.options.map((o) => {
                  const picked = answers[q.id] === o.id
                  const isCorrect = r && r.correctOptionId === o.id
                  const isWrongPick = r && picked && !r.correct
                  return (
                    <label
                      key={o.id}
                      className={cx(
                        'flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[15px] transition-colors',
                        isCorrect ? 'border-emerald-300 bg-emerald-50' : isWrongPick ? 'border-red-300 bg-red-50' : picked ? 'border-brand-400 bg-brand-50' : 'border-line hover:border-slate-300',
                      )}
                    >
                      <input type="radio" name={q.id} className="size-4" checked={picked} disabled={!!result} onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))} />
                      <span className="flex-1">{o.text}</span>
                      {isCorrect && <CheckCircle2 className="size-4 text-emerald-600" />}
                      {isWrongPick && <XCircle className="size-4 text-red-500" />}
                    </label>
                  )
                })}
              </div>
              {r?.explanation && <p className="mt-2 text-sm text-muted">{r.explanation}</p>}
            </fieldset>
          )
        })}
        {result ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
            <div className="font-semibold">You scored {result.score}%</div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setResult(null)
                setAnswers({})
              }}
            >
              Try again
            </Button>
          </div>
        ) : (
          <Button onClick={submit} disabled={!allAnswered || busy}>
            {busy && <Spinner />} Check my answers
          </Button>
        )}
      </div>
    </Card>
  )
}
