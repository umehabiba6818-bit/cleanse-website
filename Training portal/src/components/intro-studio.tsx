'use client'

import { useState, type ReactNode } from 'react'
import { AlertTriangle, Camera, CheckCircle2, ChevronLeft, ChevronRight, Clock, Eye, Mic, RotateCcw, ShieldCheck, Sun, Video, VolumeX } from 'lucide-react'
import { cx } from './ui'
import { Spinner } from './client-ui'
import { clock, useRecorder, type RecordingResult } from './recorder'

/**
 * The application's intro video, recorded in a full "studio": a briefing with the questions, a
 * camera check with a framing guide and a microphone meter, then one question at a time on
 * screen while recording, a review, and the saved take. Video only, recorded on this page: there
 * is no way to pick a file.
 */
export function IntroStudio({
  prompts,
  minSeconds,
  maxSeconds,
  maxBytes,
  initial,
  onChange,
}: {
  prompts: string[]
  minSeconds: number
  maxSeconds: number
  maxBytes: number
  initial?: RecordingResult | null
  onChange: (r: RecordingResult | null) => void
}) {
  const r = useRecorder({ purpose: 'intro', modes: ['video'], maxSeconds, maxBytes, onChange, initial })
  const [q, setQ] = useState(0)
  const n = prompts.length
  // A rough pace for the whole list, rounded down to 5 seconds: 3:00 over 5 questions is "about 35 seconds each".
  const perQuestion = n > 1 ? Math.max(10, Math.floor(maxSeconds / n / 5) * 5) : 0
  const live = r.phase === 'requesting' || r.phase === 'ready' || r.phase === 'countdown' || r.phase === 'recording'
  const remaining = maxSeconds - r.elapsed
  const tooShort = minSeconds > 0 && r.duration > 0 && r.duration < minSeconds - 0.5

  function start() {
    setQ(0)
    r.beginCountdown()
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-navy-950 text-white shadow-[var(--shadow-lift)] ring-1 ring-navy-800">
      {/* Briefing */}
      {r.phase === 'choose' && (
        <div className="hero-bg relative">
          <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative p-5 sm:p-8">
            <ul className="flex flex-wrap gap-2 text-[13px] font-medium text-white/85">
              <Chip icon={<Clock className="size-3.5" />}>Up to {clock(maxSeconds)}</Chip>
              <Chip icon={<Video className="size-3.5" />}>Video only, recorded here</Chip>
              <Chip icon={<RotateCcw className="size-3.5" />}>Re-record as often as you like</Chip>
            </ul>
            <h3 className="mt-5 text-2xl font-bold text-white sm:text-[28px]">
              {n} question{n === 1 ? '' : 's'}, one video
            </h3>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-white/70">
              {n > 1
                ? `The questions appear on screen one at a time while you record. Move to the next one whenever you're ready: about ${perQuestion} seconds each is plenty.`
                : 'The question stays on screen while you record.'}
            </p>
            <ol className="mt-6 space-y-2">
              {prompts.map((p, i) => (
                <li key={i} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-500/20 text-xs font-bold text-brand-200 tabular-nums">{i + 1}</span>
                  <span className="pt-px text-[15px] font-medium text-white">{p}</span>
                </li>
              ))}
            </ol>
            <ul className="mt-6 grid gap-2.5 text-sm text-white/70 sm:grid-cols-3">
              <Tip icon={<Sun className="size-4" />}>Face a window or a lamp</Tip>
              <Tip icon={<VolumeX className="size-4" />}>Find a quiet spot</Tip>
              <Tip icon={<Eye className="size-4" />}>Look at the camera</Tip>
            </ul>
            <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => r.openDevices('video')}
                disabled={!r.supported}
                className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-white px-6 text-[15px] font-semibold text-navy-950 shadow-[0_8px_24px_-8px_rgb(34_195_238/0.6)] transition-[transform,background-color] duration-150 hover:bg-brand-50 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100"
              >
                <Camera className="size-[18px]" /> Turn on your camera
              </button>
              <span className="inline-flex items-center gap-1.5 text-sm text-white/55">
                <ShieldCheck className="size-4 text-brand-300" /> Your video is private to our hiring team
              </span>
            </div>
            {!r.supported && (
              <p className="mt-4 rounded-lg bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
                This browser can&apos;t record. Open this page in Chrome, Safari or Edge on a phone or computer with a camera.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Camera check, countdown and recording. One <video> stays mounted across these phases, so the camera feed is never lost. */}
      {live && (
        <>
          <div className="relative aspect-[3/4] bg-navy-950 sm:aspect-video">
            <video ref={r.previewRef} muted playsInline autoPlay className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />

            {r.phase === 'ready' && <FrameGuide />}

            {r.phase !== 'requesting' && (
              <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-gradient-to-b from-navy-950/70 to-transparent p-3 sm:p-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-navy-950/70 px-3 py-1.5 text-sm font-semibold tabular-nums backdrop-blur">
                  {r.phase === 'recording' ? (
                    <>
                      <span className="size-2.5 animate-pulse-dot rounded-full bg-red-500" /> {clock(r.elapsed)}
                      <span className="font-normal text-white/55">/ {clock(maxSeconds)}</span>
                    </>
                  ) : (
                    <>
                      <span className="size-2.5 rounded-full bg-emerald-400" /> Camera ready
                    </>
                  )}
                </span>
                <span className="flex items-center gap-2">
                  {r.phase === 'recording' && remaining <= 15 && (
                    <span className="rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold tabular-nums">{Math.ceil(remaining)}s left</span>
                  )}
                  <MicMeter level={r.level} />
                </span>
              </div>
            )}

            {/* Teleprompter: one question at a time */}
            {(r.phase === 'ready' || r.phase === 'countdown' || r.phase === 'recording') && n > 0 && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/95 via-navy-950/75 to-transparent px-4 pt-20 pb-4 sm:px-6 sm:pb-5">
                <div className="flex items-end gap-3">
                  <div className="min-w-0 flex-1" aria-live="polite">
                    <div className="text-[11px] font-semibold tracking-[0.14em] text-brand-300 uppercase">
                      Question {q + 1} of {n}
                    </div>
                    <p key={q} className="mt-1 animate-fade-in text-lg leading-snug font-semibold text-white sm:text-2xl">
                      {prompts[q]}
                    </p>
                  </div>
                  {n > 1 && (
                    <div className="flex shrink-0 gap-1.5">
                      <RoundButton label="Previous question" onClick={() => setQ((v) => Math.max(0, v - 1))} disabled={q === 0}>
                        <ChevronLeft className="size-5" />
                      </RoundButton>
                      <RoundButton label="Next question" onClick={() => setQ((v) => Math.min(n - 1, v + 1))} disabled={q === n - 1} strong={r.phase === 'recording'}>
                        <ChevronRight className="size-5" />
                      </RoundButton>
                    </div>
                  )}
                </div>
                {n > 1 && (
                  <div className="mt-3 flex gap-1" aria-hidden>
                    {prompts.map((_, i) => (
                      <span key={i} className={cx('h-1 flex-1 rounded-full transition-colors duration-300', i <= q ? 'bg-white' : 'bg-white/20')} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {r.phase === 'requesting' && (
              <div className="absolute inset-0 grid place-items-center bg-navy-950/85 px-6 text-center">
                <div>
                  <Spinner className="mx-auto size-6 text-brand-300" />
                  <p className="mt-3 font-semibold">Waiting for your camera…</p>
                  <p className="mt-1 text-sm text-white/60">If your browser asks, allow the camera and microphone.</p>
                </div>
              </div>
            )}

            {r.phase === 'countdown' && (
              <div className="absolute inset-0 grid place-items-center bg-navy-950/40">
                <div className="text-center">
                  <span key={r.countdown} className="block animate-fade-up text-8xl font-extrabold tabular-nums drop-shadow-lg">
                    {r.countdown}
                  </span>
                  <span className="mt-1 block text-sm font-medium text-white/80">Recording starts</span>
                </div>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="h-0.5 bg-white/10">
            {r.phase === 'recording' && <div className="h-full bg-red-500 transition-[width] duration-200 ease-linear" style={{ width: `${Math.min(100, (r.elapsed / maxSeconds) * 100)}%` }} />}
          </div>
          <div className="flex items-center justify-between gap-3 bg-navy-900 px-3 py-3 sm:px-5">
            <button
              type="button"
              onClick={r.reset}
              disabled={r.phase === 'recording'}
              className="h-10 rounded-xl px-3 text-sm font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
            >
              Cancel
            </button>
            {r.phase === 'recording' ? (
              <button
                type="button"
                onClick={r.stopRecording}
                className="inline-flex items-center gap-3 rounded-full bg-white/10 py-1.5 pr-5 pl-1.5 font-semibold transition-[transform,background-color] duration-150 hover:bg-white/15 active:scale-[0.97]"
              >
                <span className="grid size-10 place-items-center rounded-full bg-red-500">
                  <span className="size-3.5 rounded-[3px] bg-white" />
                </span>
                Stop recording
              </button>
            ) : (
              <button
                type="button"
                onClick={start}
                disabled={r.phase !== 'ready'}
                className="inline-flex items-center gap-3 rounded-full bg-white/10 py-1.5 pr-5 pl-1.5 font-semibold transition-[transform,background-color,opacity] duration-150 hover:bg-white/15 active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100"
              >
                <span className="grid size-10 place-items-center rounded-full bg-white">
                  <span className="size-4 rounded-full bg-red-500" />
                </span>
                Start recording
              </button>
            )}
            <span className="hidden w-[88px] text-right text-sm text-white/55 tabular-nums sm:block">
              {r.phase === 'recording' ? `${clock(remaining)} left` : `Up to ${clock(maxSeconds)}`}
            </span>
          </div>
        </>
      )}

      {/* Review */}
      {(r.phase === 'review' || r.phase === 'uploading') && r.blobUrl && (
        <div>
          <video src={r.blobUrl} controls playsInline className="aspect-[3/4] w-full bg-black object-contain sm:aspect-video" />
          <div className="bg-navy-900 p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="text-lg font-semibold">Watch your take</div>
              <div className="text-sm text-white/55 tabular-nums">
                {r.duration > 0 && <>Length {clock(r.duration)}</>}
                {r.blob && <> · {(r.blob.size / 1024 / 1024).toFixed(1)} MB</>}
              </div>
            </div>
            {tooShort && (
              <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
                <AlertTriangle className="size-4 shrink-0" /> This recording is shorter than {clock(minSeconds)}. Please record again.
              </p>
            )}
            {r.error && <p className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-200">{r.error}</p>}
            {r.phase === 'uploading' ? (
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-medium">Saving your video…</span>
                  <span className="text-white/60 tabular-nums">{Math.round(r.progress * 100)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Upload progress" aria-valuenow={Math.round(r.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyan-glow transition-[width] duration-300" style={{ width: `${r.progress * 100}%` }} />
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={r.reset}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-5 text-sm font-semibold transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-[0.97]"
                >
                  <RotateCcw className="size-4" /> Record again
                </button>
                <button
                  type="button"
                  onClick={r.accept}
                  disabled={tooShort}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-semibold shadow-[0_8px_24px_-8px_rgb(31_143_229/0.8)] transition-[transform,background-color] duration-150 hover:bg-brand-400 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100"
                >
                  <CheckCircle2 className="size-4" /> Use this recording
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Saved */}
      {r.phase === 'done' && (
        <div className="grid gap-5 p-4 sm:grid-cols-[240px_1fr] sm:items-center sm:p-5">
          {r.blobUrl ? (
            <video src={r.blobUrl} controls playsInline className="aspect-video w-full rounded-xl bg-black object-contain" />
          ) : (
            <div className="grid aspect-video w-full place-items-center rounded-xl bg-white/[0.04] ring-1 ring-white/10">
              <Video className="size-7 text-white/40" />
            </div>
          )}
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="size-3.5" /> Saved
            </div>
            <div className="mt-2 text-lg font-semibold">Video recording saved</div>
            <p className="mt-0.5 text-sm text-white/60">
              {r.duration > 0 ? `${clock(r.duration)} · ` : ''}It goes to our hiring team with your application.
            </p>
            <button
              type="button"
              onClick={r.reset}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-semibold transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-[0.97]"
            >
              <RotateCcw className="size-4" /> Record a new take
            </button>
          </div>
        </div>
      )}

      {/* Camera problem */}
      {r.phase === 'error' && (
        <div className="p-5 sm:p-8">
          <div className="flex gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-500/15 text-red-300">
              <AlertTriangle className="size-5" />
            </span>
            <div>
              <div className="font-semibold">Your camera didn&apos;t start</div>
              <p className="mt-1 text-sm leading-relaxed text-white/70">{r.error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={r.reset}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-navy-950 transition-[transform,background-color] duration-150 hover:bg-brand-50 active:scale-[0.97]"
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}

function Chip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 backdrop-blur">
      <span className="text-brand-300">{icon}</span>
      {children}
    </li>
  )
}

function Tip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-brand-300">{icon}</span>
      {children}
    </li>
  )
}

/** Corner marks where the face should sit, shown while checking the camera. */
function FrameGuide() {
  const corner = 'absolute size-7 border-white/60 sm:size-9'
  return (
    <div className="pointer-events-none absolute inset-x-[18%] top-[16%] bottom-[34%] animate-fade-in sm:inset-x-[33%] sm:top-[14%] sm:bottom-[30%]" aria-hidden>
      <span className={cx(corner, 'top-0 left-0 rounded-tl-2xl border-t-2 border-l-2')} />
      <span className={cx(corner, 'top-0 right-0 rounded-tr-2xl border-t-2 border-r-2')} />
      <span className={cx(corner, 'bottom-0 left-0 rounded-bl-2xl border-b-2 border-l-2')} />
      <span className={cx(corner, 'right-0 bottom-0 rounded-br-2xl border-r-2 border-b-2')} />
    </div>
  )
}

function MicMeter({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-950/70 px-2.5 py-1.5 text-xs font-medium text-white/80 backdrop-blur" title="Microphone level">
      <Mic className="size-3.5" aria-hidden />
      <span className="sr-only">Microphone</span>
      <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
        {[0.08, 0.2, 0.35, 0.5, 0.7].map((t, i) => (
          <span key={i} className={cx('w-[3px] rounded-full', level >= t ? 'bg-emerald-400' : 'bg-white/25')} style={{ height: `${40 + i * 15}%` }} />
        ))}
      </span>
    </span>
  )
}

function RoundButton({ label, onClick, disabled, strong, children }: { label: string; onClick: () => void; disabled?: boolean; strong?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'grid size-10 place-items-center rounded-full transition-[transform,background-color,opacity] duration-150 active:scale-[0.94] disabled:opacity-30 disabled:active:scale-100',
        strong ? 'bg-white text-navy-950 hover:bg-brand-50' : 'bg-white/15 text-white hover:bg-white/25',
      )}
    >
      {children}
    </button>
  )
}
