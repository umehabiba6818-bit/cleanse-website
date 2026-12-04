'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, Circle, Mic, RotateCcw, Square, AlertTriangle, FileAudio, FileVideo } from 'lucide-react'
import { Button, ProgressBar, cx } from './ui'
import { Spinner } from './client-ui'
import { uploadFile, UploadFailed } from '@/lib/upload-client'

export type RecordingResult = {
  mediaId: string
  uploadToken: string | null
  mediaType: 'video' | 'audio'
  durationSec: number
  /** Always 'recorded': answers are recorded on the page, never uploaded from a file. */
  source: 'recorded'
}

export type RecordingMode = 'video' | 'audio'
type Mode = RecordingMode

const VIDEO_TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4']
const AUDIO_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

function pickType(mode: Mode): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  const list = mode === 'video' ? VIDEO_TYPES : AUDIO_TYPES
  return list.find((t) => {
    try {
      return MediaRecorder.isTypeSupported(t)
    } catch {
      return false
    }
  })
}

function extFor(mime: string, mode: Mode) {
  if (mime.includes('webm')) return 'webm'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mp4')) return mode === 'audio' ? 'm4a' : 'mp4'
  return mode === 'audio' ? 'webm' : 'webm'
}

export function clock(s: number) {
  const v = Math.max(0, Math.floor(s))
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`
}

export type RecorderPhase = 'choose' | 'requesting' | 'ready' | 'countdown' | 'recording' | 'review' | 'uploading' | 'done' | 'error'

/**
 * The recording itself, shared by the Recorder below and the intro video studio: camera or
 * microphone access, a 3-2-1 countdown, recording up to maxSeconds, then upload. There is
 * deliberately no way to pick a file from the device: answers must be recorded here.
 */
export function useRecorder({
  purpose,
  modes,
  maxSeconds,
  maxBytes,
  onChange,
  initial,
}: {
  purpose: 'intro' | 'roleplay'
  modes: RecordingMode[]
  maxSeconds: number
  maxBytes: number
  onChange: (r: RecordingResult | null) => void
  initial?: RecordingResult | null
}) {
  const [phase, setPhase] = useState<RecorderPhase>(initial ? 'done' : 'choose')
  const [mode, setMode] = useState<Mode>(initial?.mediaType ?? modes[0] ?? 'video')
  const [error, setError] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [countdown, setCountdown] = useState(3)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [duration, setDuration] = useState(initial?.durationSec ?? 0)
  const [progress, setProgress] = useState(0)
  const [level, setLevel] = useState(0)

  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const startRef = useRef(0)
  const tickRef = useRef<number | null>(null)
  const countdownRef = useRef<number | null>(null)
  const previewRef = useRef<HTMLVideoElement>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const supported = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    audioCtxRef.current?.close().catch(() => {})
    audioCtxRef.current = null
  }, [])

  useEffect(() => {
    return () => {
      stopStream()
      if (tickRef.current) window.clearInterval(tickRef.current)
      if (countdownRef.current) window.clearInterval(countdownRef.current)
      abortRef.current?.abort()
    }
  }, [stopStream])

  useEffect(() => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    setBlobUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [blob])

  function meter(stream: MediaStream) {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new Ctx()
      const src = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 512
      src.connect(analyser)
      audioCtxRef.current = ctx
      const data = new Uint8Array(analyser.frequencyBinCount)
      const loop = () => {
        analyser.getByteTimeDomainData(data)
        let peak = 0
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128))
        setLevel(Math.min(1, peak / 64))
        rafRef.current = requestAnimationFrame(loop)
      }
      loop()
    } catch {
      /* level meter is optional */
    }
  }

  async function openDevices(m: Mode) {
    setError(null)
    setMode(m)
    setPhase('requesting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        m === 'video'
          ? {
              video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
              audio: { echoCancellation: true, noiseSuppression: true },
            }
          : { audio: { echoCancellation: true, noiseSuppression: true } },
      )
      streamRef.current = stream
      meter(stream)
      setPhase('ready')
      requestAnimationFrame(() => {
        if (previewRef.current && m === 'video') {
          previewRef.current.srcObject = stream
          previewRef.current.play().catch(() => {})
        }
      })
    } catch (err) {
      const name = (err as DOMException)?.name
      const devices = m === 'video' ? 'camera and microphone' : 'microphone'
      setError(
        name === 'NotAllowedError'
          ? `We couldn't access your ${devices}. Allow access for this site in your browser settings (often the camera icon in the address bar), then try again.`
          : name === 'NotFoundError'
            ? m === 'video' && modes.includes('audio')
              ? 'No camera was found. Try voice only, or use a phone or computer with a camera.'
              : `No ${m === 'video' ? 'camera' : 'microphone'} was found. Please use a phone or computer with a ${m === 'video' ? 'camera' : 'microphone'}.`
            : name === 'NotReadableError'
              ? `Your ${devices} ${m === 'video' ? 'are' : 'is'} being used by another app. Close it (for example a video call), then try again.`
              : "Recording didn't start on this device. Try another browser, such as Chrome or Safari, or another device.",
      )
      setPhase('error')
    }
  }

  function beginCountdown() {
    setPhase('countdown')
    setCountdown(3)
    let n = 3
    countdownRef.current = window.setInterval(() => {
      n -= 1
      if (n <= 0) {
        if (countdownRef.current) window.clearInterval(countdownRef.current)
        countdownRef.current = null
        startRecording()
      } else setCountdown(n)
    }, 800)
  }

  function startRecording() {
    const stream = streamRef.current
    if (!stream) return
    const type = pickType(mode)
    let rec: MediaRecorder
    try {
      rec = new MediaRecorder(stream, {
        ...(type ? { mimeType: type } : {}),
        videoBitsPerSecond: mode === 'video' ? 1_200_000 : undefined,
        audioBitsPerSecond: 96_000,
      })
    } catch {
      rec = new MediaRecorder(stream)
    }
    chunksRef.current = []
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
    }
    rec.onstop = () => {
      const mime = rec.mimeType || type || (mode === 'video' ? 'video/webm' : 'audio/webm')
      const b = new Blob(chunksRef.current, { type: mime })
      const secs = (performance.now() - startRef.current) / 1000
      setDuration(Math.min(secs, maxSeconds))
      setBlob(b)
      stopStream()
      setPhase('review')
    }
    recorderRef.current = rec
    startRef.current = performance.now()
    setElapsed(0)
    rec.start(1000)
    setPhase('recording')
    tickRef.current = window.setInterval(() => {
      const secs = (performance.now() - startRef.current) / 1000
      setElapsed(secs)
      if (secs >= maxSeconds) stopRecording()
    }, 200)
  }

  function stopRecording() {
    if (tickRef.current) window.clearInterval(tickRef.current)
    tickRef.current = null
    const rec = recorderRef.current
    if (rec && rec.state !== 'inactive') rec.stop()
  }

  function reset() {
    abortRef.current?.abort()
    if (countdownRef.current) window.clearInterval(countdownRef.current)
    countdownRef.current = null
    stopStream()
    setBlob(null)
    setDuration(0)
    setElapsed(0)
    setProgress(0)
    setError(null)
    setPhase('choose')
    onChange(null)
  }

  async function accept() {
    if (!blob) return
    if (blob.size > maxBytes) {
      setError(`This recording is larger than ${Math.round(maxBytes / 1024 / 1024)} MB. Please record a shorter one.`)
      return
    }
    setPhase('uploading')
    setProgress(0)
    setError(null)
    const ext = extFor(blob.type, mode)
    abortRef.current = new AbortController()
    try {
      const res = await uploadFile(blob, {
        purpose,
        filename: `${purpose}-${mode}.${ext}`,
        durationSec: duration || null,
        onProgress: setProgress,
        signal: abortRef.current.signal,
      })
      const result: RecordingResult = { mediaId: res.mediaId, uploadToken: res.uploadToken, mediaType: mode, durationSec: duration, source: 'recorded' }
      setPhase('done')
      onChange(result)
    } catch (err) {
      setError(err instanceof UploadFailed ? err.message : 'Upload failed. Please try again.')
      setPhase('review')
    }
  }

  return { phase, mode, error, elapsed, countdown, blob, blobUrl, duration, progress, level, previewRef, supported, openDevices, beginCountdown, stopRecording, reset, accept }
}

/** The recorder used for roleplay answers: video or voice, `modes` sets what's offered. */
export function Recorder({
  purpose,
  modes = ['video', 'audio'],
  minSeconds,
  maxSeconds,
  maxBytes,
  prompts,
  promptTitle = 'Talk about',
  onChange,
  initial,
}: {
  purpose: 'intro' | 'roleplay'
  modes?: RecordingMode[]
  minSeconds: number
  maxSeconds: number
  maxBytes: number
  prompts: string[]
  promptTitle?: string
  onChange: (r: RecordingResult | null) => void
  initial?: RecordingResult | null
}) {
  const { phase, mode, error, elapsed, countdown, blob, blobUrl, duration, progress, level, previewRef, supported, openDevices, beginCountdown, stopRecording, reset, accept } =
    useRecorder({ purpose, modes, maxSeconds, maxBytes, onChange, initial })
  const videoOnly = modes.length === 1 && modes[0] === 'video'

  const tooShort = minSeconds > 0 && duration > 0 && duration < minSeconds - 0.5
  const remaining = maxSeconds - elapsed
  const live = phase === 'ready' || phase === 'countdown' || phase === 'recording'

  return (
    <div className="@container overflow-hidden rounded-2xl border border-line bg-white">
      {/* Choose */}
      {phase === 'choose' && (
        <div className="p-5 sm:p-6">
          <p className="mb-4 text-sm text-muted">
            {videoOnly ? 'You’ll record with your camera and microphone, right here on this page.' : 'Choose how you’d like to record, right here on this page.'}{' '}
            {minSeconds > 0 ? `Aim for ${clock(minSeconds)} to ${clock(maxSeconds)}.` : `Up to ${clock(maxSeconds)}.`}
          </p>
          <div className={cx('grid gap-3', modes.length > 1 && 'sm:grid-cols-2')}>
            {modes.includes('video') && (
              <ModeCard
                icon={<Camera className="size-5" />}
                title={videoOnly ? 'Turn on your camera' : 'Video'}
                text={videoOnly ? 'You’ll see yourself before you start' : 'Camera and microphone'}
                onClick={() => openDevices('video')}
                disabled={!supported}
              />
            )}
            {modes.includes('audio') && (
              <ModeCard icon={<Mic className="size-5" />} title="Voice only" text="Microphone only" onClick={() => openDevices('audio')} disabled={!supported} />
            )}
          </div>
          {!supported && (
            <p className="mt-3 text-sm text-amber-700">
              This browser can&apos;t record. Open this page in Chrome, Safari or Edge on a phone or computer{videoOnly ? ' with a camera' : ''}.
            </p>
          )}
          {/* The intro questions can be read before the camera turns on (a roleplay's prompt is already on its page). */}
          {purpose === 'intro' && prompts.length > 0 && (
            <div className="mt-5 rounded-xl bg-slate-50 p-4">
              <div className="eyebrow mb-2">{promptTitle}</div>
              <ol className="space-y-2">
                {prompts.map((p, i) => (
                  <li key={i} className="flex gap-2.5 text-sm leading-snug">
                    <span className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">{i + 1}</span>
                    <span>{p}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* Live: preview, countdown, recording */}
      {(live || phase === 'requesting') && (
        <div className="grid @3xl:grid-cols-[minmax(0,1fr)_280px]">
          <div className="relative aspect-video bg-navy-950">
            {mode === 'video' ? (
              <video ref={previewRef} muted playsInline autoPlay className="h-full w-full -scale-x-100 object-cover" />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-4 text-white">
                <div className="flex h-16 items-end gap-1">
                  {Array.from({ length: 24 }).map((_, i) => (
                    <span
                      key={i}
                      className="w-1.5 rounded-full bg-gradient-to-t from-brand-500 to-cyan-glow transition-[height] duration-75"
                      style={{ height: `${8 + level * 56 * (0.4 + 0.6 * Math.abs(Math.sin(i * 1.7 + elapsed * 3)))}px` }}
                    />
                  ))}
                </div>
                <span className="text-sm text-white/70">Voice only</span>
              </div>
            )}
            {phase === 'requesting' && (
              <div className="absolute inset-0 grid place-items-center bg-navy-950/80 text-white">
                <div className="flex items-center gap-2 text-sm">
                  <Spinner /> Waiting for permission…
                </div>
              </div>
            )}
            {phase === 'countdown' && (
              <div className="absolute inset-0 grid place-items-center bg-navy-950/40">
                <span key={countdown} className="animate-fade-up text-7xl font-bold text-white drop-shadow">
                  {countdown}
                </span>
              </div>
            )}
            {(phase === 'recording' || phase === 'ready') && (
              <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-navy-950/75 px-3 py-1.5 text-sm font-semibold text-white tabular-nums backdrop-blur">
                {phase === 'recording' ? (
                  <>
                    <span className="size-2.5 animate-pulse-dot rounded-full bg-red-500" /> {clock(elapsed)} <span className="font-normal text-white/60">/ {clock(maxSeconds)}</span>
                  </>
                ) : (
                  <>
                    <span className="size-2.5 rounded-full bg-emerald-400" /> Ready
                  </>
                )}
              </div>
            )}
            {phase === 'recording' && remaining <= 15 && (
              <div className="absolute top-3 right-3 rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-white">{Math.ceil(remaining)}s left</div>
            )}
            {phase === 'recording' && (
              <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                <div className="h-full bg-red-500 transition-[width] duration-200" style={{ width: `${(elapsed / maxSeconds) * 100}%` }} />
              </div>
            )}
          </div>
          <div className="border-t border-line bg-slate-50/70 p-4 @3xl:border-t-0 @3xl:border-l">
            <div className="eyebrow mb-2">{promptTitle}</div>
            <ol className="space-y-2">
              {prompts.map((p, i) => (
                <li key={i} className="flex gap-2.5 text-sm leading-snug">
                  <span className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">{i + 1}</span>
                  <span>{p}</span>
                </li>
              ))}
            </ol>
            {minSeconds > 0 && phase === 'recording' && elapsed < minSeconds && (
              <p className="mt-3 text-xs text-muted">Keep going: at least {clock(minSeconds)} is needed.</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 @3xl:col-span-2">
            <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={phase === 'recording'}>
              Cancel
            </Button>
            {phase === 'ready' && (
              <Button type="button" onClick={beginCountdown}>
                <Circle className="size-4 fill-current text-red-300" /> Start recording
              </Button>
            )}
            {phase === 'recording' && (
              <Button type="button" variant="danger" onClick={stopRecording}>
                <Square className="size-3.5 fill-current" /> Stop
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Review */}
      {(phase === 'review' || phase === 'uploading') && blobUrl && (
        <div className="p-4 sm:p-5">
          <div className="overflow-hidden rounded-xl bg-navy-950">
            {mode === 'video' ? (
              <video src={blobUrl} controls playsInline className="aspect-video w-full" />
            ) : (
              <div className="p-5">
                <audio src={blobUrl} controls className="w-full" />
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5">
              {mode === 'video' ? <FileVideo className="size-4" /> : <FileAudio className="size-4" />}
              {mode === 'video' ? 'Video recording' : 'Voice recording'}
            </span>
            {duration > 0 && <span className="tabular-nums">Length {clock(duration)}</span>}
            {blob && <span>{(blob.size / 1024 / 1024).toFixed(1)} MB</span>}
          </div>
          {tooShort && (
            <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <AlertTriangle className="size-4 shrink-0" /> This recording is shorter than {clock(minSeconds)}. Please record again.
            </p>
          )}
          {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {phase === 'uploading' ? (
            <div className="mt-4">
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="font-medium">Uploading…</span>
                <span className="text-muted tabular-nums">{Math.round(progress * 100)}%</span>
              </div>
              <ProgressBar value={progress * 100} label="Upload progress" />
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" onClick={reset}>
                <RotateCcw className="size-4" /> Record again
              </Button>
              <Button type="button" onClick={accept} disabled={tooShort}>
                <CheckCircle2 className="size-4" /> Use this recording
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Done */}
      {phase === 'done' && (
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="size-6" />
          </div>
          <div className="flex-1">
            <div className="font-semibold">{mode === 'video' ? 'Video' : 'Voice'} recording saved</div>
            <div className="text-sm text-muted">
              {duration > 0 ? `${clock(duration)} · ` : ''}
              Recorded in your browser
            </div>
            {blobUrl && (mode === 'video' ? <video src={blobUrl} controls playsInline className="mt-3 aspect-video w-full max-w-sm rounded-lg bg-navy-950" /> : <audio src={blobUrl} controls className="mt-3 w-full max-w-sm" />)}
          </div>
          <Button type="button" variant="secondary" onClick={reset}>
            <RotateCcw className="size-4" /> Replace
          </Button>
        </div>
      )}

      {/* Error */}
      {phase === 'error' && (
        <div className="p-5">
          <p className={cx('flex gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700')}>
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={reset}>
              Try again
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function ModeCard({ icon, title, text, onClick, disabled }: { icon: React.ReactNode; title: string; text: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="group flex items-center gap-3 rounded-xl border border-line bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-[var(--shadow-card)] disabled:opacity-50 disabled:hover:translate-y-0"
    >
      <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_6px_16px_-6px_rgb(20_116_196/0.8)] transition-transform group-hover:scale-105">
        {icon}
      </span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
    </button>
  )
}
