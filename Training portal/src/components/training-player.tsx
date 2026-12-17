'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Eye } from 'lucide-react'
import { ProgressBar } from './ui'

import type { VideoSource as Source } from '@/lib/video-url'
import { withBase } from '@/lib/base-path'

declare global {
  interface Window {
    YT?: {
      Player: new (el: HTMLElement, opts: object) => { getCurrentTime(): number; getDuration(): number; getPlayerState(): number; seekTo(s: number, a: boolean): void; destroy(): void }
      PlayerState: { PLAYING: number }
    }
    onYouTubeIframeAPIReady?: () => void
    Vimeo?: { Player: new (el: HTMLElement | HTMLIFrameElement) => VimeoPlayer }
  }
}
type VimeoPlayer = {
  on(ev: string, cb: (d: { seconds: number; duration: number }) => void): void
  getDuration(): Promise<number>
  setCurrentTime(s: number): Promise<number>
  destroy(): Promise<void>
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve()
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('script failed'))
    document.head.appendChild(s)
  })
}

/**
 * Training video with watch tracking. It records which seconds were actually played (not just the
 * furthest point), reports them to the server every few seconds, and resumes where the candidate left off.
 */
export function TrainingPlayer({
  moduleId,
  source,
  initialPercent,
  initialPosition,
  threshold,
  onProgress,
  doneText = 'You can mark this module complete',
  seekRef,
}: {
  moduleId: string
  source: Source
  initialPercent: number
  initialPosition: number
  threshold: number
  onProgress: (percent: number) => void
  /** Shown next to the progress bar once enough was watched. */
  doneText?: string
  /** Filled with a function that jumps to a second of the video and plays it. */
  seekRef?: RefObject<((sec: number) => void) | null>
}) {
  const [percent, setPercent] = useState(initialPercent)
  const [resumed, setResumed] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pending = useRef<[number, number][]>([])
  const seg = useRef<[number, number] | null>(null)
  const lastT = useRef<number | null>(null)
  const duration = useRef(0)
  const position = useRef(initialPosition)
  const videoRef = useRef<HTMLVideoElement>(null)
  const ytRef = useRef<HTMLDivElement>(null)
  const vimeoRef = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const jump = useRef<((sec: number) => void) | null>(null)

  useEffect(() => {
    if (!seekRef) return
    seekRef.current = (sec) => {
      box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const v = videoRef.current
      if (v) {
        v.currentTime = sec
        void v.play().catch(() => {})
      } else jump.current?.(sec)
    }
    return () => {
      seekRef.current = null
    }
  }, [seekRef])

  const flush = useCallback(
    async (beacon = false) => {
      if (seg.current && seg.current[1] > seg.current[0]) {
        pending.current.push([...seg.current] as [number, number])
        seg.current = [seg.current[1], seg.current[1]]
      }
      const ranges = pending.current.splice(0)
      if (!ranges.length || !duration.current) return
      const body = JSON.stringify({ moduleId, ranges, position: position.current, duration: duration.current })
      if (beacon && navigator.sendBeacon) {
        navigator.sendBeacon(withBase('/api/training/progress'), new Blob([body], { type: 'application/json' }))
        return
      }
      try {
        const res = await fetch(withBase('/api/training/progress'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
        const data = await res.json()
        if (res.ok) {
          setPercent(data.percent)
          onProgress(data.percent)
        } else {
          pending.current.unshift(...ranges)
        }
      } catch {
        pending.current.unshift(...ranges)
      }
    },
    [moduleId, onProgress],
  )

  // Called with the current time whenever the player reports it while playing.
  const tick = useCallback((t: number) => {
    position.current = t
    const prev = lastT.current
    if (prev !== null && t >= prev && t - prev < 2.5) {
      if (!seg.current) seg.current = [prev, t]
      else seg.current[1] = t
    } else {
      // Jumped (seek): close the current segment, start a new one.
      if (seg.current && seg.current[1] > seg.current[0]) pending.current.push([...seg.current] as [number, number])
      seg.current = [t, t]
    }
    lastT.current = t
  }, [])

  const breakSegment = useCallback(() => {
    if (seg.current && seg.current[1] > seg.current[0]) pending.current.push([...seg.current] as [number, number])
    seg.current = null
    lastT.current = null
  }, [])

  // Periodic flush and flush on leave.
  useEffect(() => {
    const id = window.setInterval(() => void flush(), 8000)
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush(true)
    }
    const onLeave = () => void flush(true)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onLeave)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onLeave)
      void flush(true)
    }
  }, [flush])

  // YouTube
  useEffect(() => {
    if (source.type !== 'youtube' || !ytRef.current) return
    let player: InstanceType<NonNullable<Window['YT']>['Player']> | null = null
    let poll: number | null = null
    const create = () => {
      player = new window.YT!.Player(ytRef.current!, {
        videoId: source.videoId,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onReady: () => {
            duration.current = player!.getDuration()
            jump.current = (sec) => player?.seekTo(sec, true)
            if (initialPosition > 5 && initialPosition < duration.current - 5) {
              player!.seekTo(initialPosition, true)
              setResumed(initialPosition)
            }
          },
          onStateChange: (e: { data: number }) => {
            if (e.data === window.YT!.PlayerState.PLAYING) {
              duration.current = player!.getDuration()
              if (poll === null) poll = window.setInterval(() => tick(player!.getCurrentTime()), 500)
            } else {
              if (poll !== null) window.clearInterval(poll)
              poll = null
              breakSegment()
              void flush()
            }
          },
        },
      })
    }
    if (window.YT?.Player) create()
    else {
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        prev?.()
        create()
      }
      loadScript('https://www.youtube.com/iframe_api').catch(() => setError('The video player could not load. Check your connection.'))
    }
    return () => {
      if (poll !== null) window.clearInterval(poll)
      player?.destroy()
    }
  }, [source, initialPosition, tick, breakSegment, flush])

  // Vimeo
  useEffect(() => {
    if (source.type !== 'vimeo' || !vimeoRef.current) return
    let player: VimeoPlayer | null = null
    loadScript('https://player.vimeo.com/api/player.js')
      .then(() => {
        player = new window.Vimeo!.Player(vimeoRef.current!)
        jump.current = (sec) => void player?.setCurrentTime(sec)
        player.getDuration().then((d) => {
          duration.current = d
          if (initialPosition > 5 && initialPosition < d - 5) {
            void player!.setCurrentTime(initialPosition)
            setResumed(initialPosition)
          }
        })
        player.on('timeupdate', (d) => {
          duration.current = d.duration
          tick(d.seconds)
        })
        player.on('pause', () => {
          breakSegment()
          void flush()
        })
        player.on('ended', () => {
          breakSegment()
          void flush()
        })
        player.on('seeked', () => breakSegment())
      })
      .catch(() => setError('The video player could not load. Check your connection.'))
    return () => {
      void player?.destroy()
    }
  }, [source, initialPosition, tick, breakSegment, flush])

  const need = Math.max(0, threshold - percent)

  return (
    <div ref={box}>
      <div className="overflow-hidden rounded-2xl bg-navy-950 shadow-[var(--shadow-lift)]">
        {source.type === 'upload' && (
          <video
            ref={videoRef}
            src={source.src}
            controls
            playsInline
            preload="metadata"
            controlsList="nodownload noplaybackrate"
            disablePictureInPicture
            onContextMenu={(e) => e.preventDefault()}
            className="aspect-video w-full"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget
              duration.current = v.duration
              if (initialPosition > 5 && initialPosition < v.duration - 5) {
                v.currentTime = initialPosition
                setResumed(initialPosition)
              }
            }}
            onTimeUpdate={(e) => {
              if (!e.currentTarget.paused) tick(e.currentTarget.currentTime)
            }}
            onPause={() => {
              breakSegment()
              void flush()
            }}
            onEnded={() => {
              breakSegment()
              void flush()
            }}
            onSeeking={() => breakSegment()}
            onError={() => setError("This video can't play right now. Please refresh the page; if it keeps happening, contact the hiring team.")}
          />
        )}
        {source.type === 'youtube' && (
          <div className="aspect-video w-full">
            <div ref={ytRef} className="h-full w-full" />
          </div>
        )}
        {source.type === 'vimeo' && (
          <iframe
            ref={vimeoRef}
            src={source.url}
            className="aspect-video w-full"
            allow="autoplay; fullscreen; picture-in-picture"
            title="Training video"
          />
        )}
      </div>
      {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div className="flex items-center gap-2 font-semibold">
          <Eye className="size-4 text-brand-600" /> Watched {Math.round(percent)}%
        </div>
        <ProgressBar value={percent} className="max-w-xs flex-1" tone={percent >= threshold ? 'green' : 'brand'} label="Watch progress" />
        <span className="text-muted">{need > 0 ? `${threshold}% needed to complete` : doneText}</span>
        {resumed !== null && <span className="text-muted">· Resumed where you left off</span>}
      </div>
    </div>
  )
}
