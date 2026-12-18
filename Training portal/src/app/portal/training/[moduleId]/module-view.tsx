'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, ClipboardCheck, Download, FileText, ListChecks, Clapperboard, Smartphone } from 'lucide-react'
import { TrainingPlayer } from '@/components/training-player'
import { StoreButtons } from '@/app/cleaner/store-buttons'
import { Button, Card, CardHeader, cx } from '@/components/ui'
import { Spinner } from '@/components/client-ui'
import { toast } from '@/components/toaster'
import type { VideoSource } from '@/lib/video-url'
import { completeModule } from '../../actions'
import { ModuleQuiz, type QuizInfo } from './module-quiz'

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
  /** Null when the module has no quiz (or was finished before it had one). */
  quiz: QuizInfo | null
  quizRequired: boolean
  quizPassed: boolean
  /** A task in the practice app, after the quiz. Null when the module has none. */
  practice: { href: string; title: string; description: string; passed: boolean; tries: number } | null
  attachments: { id: string; title: string; url: string; playUrl?: string; size: string; kind: string }[]
  nextModule: { id: string; title: string } | null
}) {
  const router = useRouter()
  const [percent, setPercent] = useState(props.initialPercent)
  const [completed, setCompleted] = useState(props.completed)
  const [quizPassed, setQuizPassed] = useState(props.quizPassed)
  const seek = useRef<((sec: number) => void) | null>(null)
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
  const quizFirst = props.quizRequired && !quizPassed
  const practiceFirst = !!props.practice && !props.practice.passed
  const practiceOpen = !!props.practice && videoOk && !quizFirst
  const canComplete = props.canEdit && !completed && videoOk && !quizFirst && !practiceFirst

  function finished(allComplete: boolean) {
    setCompleted(true)
    toast(allComplete ? 'Training complete! Your tests are unlocked.' : 'Module complete. The next one is unlocked.')
    router.refresh()
  }

  async function markComplete() {
    setBusy(true)
    const res = await completeModule(props.moduleId)
    setBusy(false)
    if (!res.ok) {
      toast(res.error, 'error')
      return
    }
    finished(res.allComplete)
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
              doneText={completed ? 'Module complete' : quizFirst ? 'Now take the quiz' : practiceFirst ? 'Now do the practice task' : 'You can mark this module complete'}
              seekRef={seek}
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
              <p className="mt-1 max-w-sm text-sm text-muted">Cleanse Co hasn&apos;t added the video for this module yet. Read the notes below, then {quizFirst ? 'take the quiz' : practiceFirst ? 'do the practice task' : 'mark it complete'}.</p>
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

        {props.quiz && (
          <ModuleQuiz
            moduleId={props.moduleId}
            info={props.quiz}
            required={props.quizRequired}
            videoOk={videoOk}
            threshold={props.threshold}
            canEdit={props.canEdit}
            passed={quizPassed}
            practiceHref={practiceFirst && !completed ? props.practice!.href : null}
            onPassed={(r) => {
              setQuizPassed(true)
              if (r.completed) finished(r.allComplete)
              else toast('Quiz passed. Now do the practice task.')
            }}
            onSeek={props.source ? (sec) => seek.current?.(sec) : null}
            nextModule={props.nextModule}
          />
        )}

        {props.practice && (
          <div id="practice" className="scroll-mt-32">
            <Card>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <Smartphone className="size-4 text-brand-600" /> Practice task: {props.practice.title}
                  </span>
                }
                description={props.practice.description}
              />
              <div className="p-5 sm:p-6">
                {props.practice.passed ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3.5 text-emerald-900">
                    <div className="font-semibold">You passed the practice task</div>
                    <a href={props.practice.href} className="text-sm font-semibold text-emerald-800 underline underline-offset-2">
                      Practice again
                    </a>
                  </div>
                ) : practiceOpen ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted">
                      {props.practice.tries ? `${props.practice.tries} ${props.practice.tries === 1 ? 'try' : 'tries'} so far. Fix what was wrong and try again.` : 'Everything in it is made up. Take your time.'}
                    </p>
                    <a
                      href={props.practice.href}
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700"
                    >
                      {props.practice.tries ? 'Continue the task' : 'Start the practice task'} <ArrowRight className="size-4" />
                    </a>
                  </div>
                ) : (
                  <p className="rounded-xl bg-canvas px-4 py-3 text-sm text-muted">{videoOk ? 'Pass the quiz first. Then the practice task opens.' : 'Watch the video and pass the quiz first. Then the practice task opens.'}</p>
                )}
              </div>
            </Card>
          </div>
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
                {!props.source && <Req ok>Read the module notes</Req>}
                {props.quizRequired && props.quiz && (
                  <Req ok={quizPassed}>
                    Pass the quiz ({props.quiz.needed} of {props.quiz.count} right)
                  </Req>
                )}
                {props.practice && <Req ok={props.practice.passed}>Pass the practice task</Req>}
              </ul>
              {quizFirst ? (
                <a
                  href="#quiz"
                  aria-disabled={!videoOk}
                  className={cx(
                    'mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-colors',
                    videoOk ? 'bg-brand-600 text-white hover:bg-brand-700' : 'pointer-events-none bg-slate-100 text-slate-400',
                  )}
                >
                  <ClipboardCheck className="size-4" /> Go to the quiz
                </a>
              ) : practiceFirst ? (
                <a
                  href={props.practice!.href}
                  aria-disabled={!practiceOpen}
                  className={cx(
                    'mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-colors',
                    practiceOpen ? 'bg-brand-600 text-white hover:bg-brand-700' : 'pointer-events-none bg-slate-100 text-slate-400',
                  )}
                >
                  <Smartphone className="size-4" /> Go to the practice task
                </a>
              ) : (
                <Button className="mt-4 w-full" size="lg" onClick={markComplete} disabled={!canComplete || busy}>
                  {busy ? <Spinner /> : <CheckCircle2 className="size-4" />} Mark complete
                </Button>
              )}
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
