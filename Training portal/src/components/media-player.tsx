'use client'

import { useRef, useState } from 'react'
import { Gauge } from 'lucide-react'
import { cx } from './ui'

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]

/** Plays a private recording through its signed link, with playback speed controls. */
export function MediaPlayer({
  src,
  kind,
  processing,
  className,
  compact,
}: {
  src: string
  kind: 'video' | 'audio'
  processing?: boolean
  className?: string
  compact?: boolean
}) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null)
  const [speed, setSpeed] = useState(1)
  const [failed, setFailed] = useState(false)
  const setRate = (s: number) => {
    setSpeed(s)
    if (ref.current) ref.current.playbackRate = s
  }
  return (
    <div className={cx('overflow-hidden rounded-xl border border-line bg-white', className)}>
      <div className="bg-navy-950">
        {kind === 'video' ? (
          <video
            ref={ref}
            src={src}
            controls
            playsInline
            preload="metadata"
            controlsList="nodownload"
            onError={() => setFailed(true)}
            className={cx('w-full', compact ? 'max-h-64' : 'aspect-video')}
          />
        ) : (
          <div className="p-4">
            <audio ref={ref} src={src} controls preload="metadata" controlsList="nodownload" onError={() => setFailed(true)} className="w-full" />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Gauge className="size-3.5" /> Speed
        </div>
        <div className="flex gap-1" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setRate(s)}
              aria-pressed={speed === s}
              className={cx(
                'h-7 rounded-md px-2 text-xs font-semibold tabular-nums transition-colors',
                speed === s ? 'bg-brand-600 text-white' : 'text-muted hover:bg-slate-100 hover:text-ink',
              )}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
      {(failed || processing) && (
        <div className="border-t border-line bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {failed
            ? "This recording can't play in this browser yet. It's being converted to a format every device can play. Try again in a minute."
            : 'Optimizing for all devices. Playback works now; quality may improve shortly.'}
        </div>
      )}
    </div>
  )
}
