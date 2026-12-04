'use client'

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowDown, RotateCcw, Sparkles } from 'lucide-react'
import { cx } from '@/components/ui'
import { withBase } from '@/lib/base-path'
import { prefersReducedMotion } from './shared'
import s from './cleaner.module.css'

/*
 * The hero's surprise: the cleaner's photo sits behind fogged-up glass, and the visitor wipes it clean with the
 * mouse (or a finger). The fog is a canvas: a blurred, frosted copy of the photo with condensation and drips,
 * erased under a squeegee-shaped brush. A coarse grid tracks how much is clean; past CLEAN_AT the rest of the
 * fog fades, a glint crosses the glass, sparkles pop and the time is shown. A button cleans it for anyone who
 * can't or won't wipe (keyboard users included).
 */

const PHOTO = '/cleaner/hero-bg.webp'
const FOCUS_X = 0.66 // where the cleaner stands in the photo, as an object-position
const CLEAN_AT = 0.58
const COLS = 18
const ROWS = 22

const SQUEEGEE_SVG = (size: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><g transform="rotate(-14 32 32)"><rect x="16" y="6" width="10" height="48" rx="5" fill="#0a1730" stroke="#ffffff" stroke-width="2.5"/><rect x="25" y="27" width="28" height="7" rx="3.5" fill="#22c3ee" stroke="#ffffff" stroke-width="2.5"/></g></svg>`
const CURSOR = `url("data:image/svg+xml,${encodeURIComponent(SQUEEGEE_SVG(40))}") 14 20, crosshair`

const SPARKLES: [number, number, number, number][] = [
  // left %, top %, size px, delay ms: uneven on purpose, so the burst reads as a glitter, not a grid
  [20, 22, 26, 0],
  [74, 16, 18, 90],
  [58, 44, 30, 40],
  [28, 60, 16, 170],
  [84, 56, 22, 120],
  [46, 12, 14, 230],
  [14, 82, 20, 270],
]

type Phase = 'loading' | 'fogged' | 'wiping' | 'clean'

export function HeroWindow() {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const gridRef = useRef(new Uint8Array(COLS * ROWS))
  const wipedRef = useRef(0)
  const lastRef = useRef<{ x: number; y: number } | null>(null)
  const startRef = useRef(0)
  const phaseRef = useRef<Phase>('loading')
  const sweepRef = useRef<number | null>(null)
  const autoRef = useRef(false)
  const [phase, setPhaseState] = useState<Phase>('loading')
  const [clean, setClean] = useState(0) // 0-100: how clean, as shown to the visitor
  const [secs, setSecs] = useState(0)
  const [touch, setTouch] = useState(false)
  const [glyph, setGlyph] = useState<{ x: number; y: number } | null>(null)
  const [round, setRound] = useState(0)

  const setPhase = (p: Phase) => {
    phaseRef.current = p
    setPhaseState(p)
  }

  const drawFog = useCallback(() => {
    const canvas = canvasRef.current
    const box = boxRef.current
    const img = imgRef.current
    if (!canvas || !box || !img) return
    const { width: W, height: H } = box.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // The photo, placed exactly like the <img> below it (object-fit: cover), then blurred and lifted.
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight)
    const dw = img.naturalWidth * scale
    const dh = img.naturalHeight * scale
    const dx = (W - dw) * FOCUS_X
    const dy = (H - dh) * 0.5
    ctx.clearRect(0, 0, W, H)
    ctx.filter = 'blur(16px) grayscale(1) brightness(1.3)'
    ctx.drawImage(img, dx - 24, dy - 24, dw + 48, dh + 48)
    ctx.filter = 'none'

    // Frost, denser at the top like a steamed-up window.
    ctx.fillStyle = 'rgba(232, 242, 255, 0.32)'
    ctx.fillRect(0, 0, W, H)
    const haze = ctx.createLinearGradient(0, 0, 0, H)
    haze.addColorStop(0, 'rgba(255, 255, 255, 0.24)')
    haze.addColorStop(1, 'rgba(255, 255, 255, 0.03)')
    ctx.fillStyle = haze
    ctx.fillRect(0, 0, W, H)

    // Condensation: lots of tiny beads, a few big ones.
    const beads = Math.round((W * H) / 1300)
    for (let i = 0; i < beads; i++) {
      const big = Math.random() < 0.08
      const r = big ? 1.8 + Math.random() * 2.8 : 0.4 + Math.random() * 1.3
      const x = Math.random() * W
      const y = Math.random() * H
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(255, 255, 255, ${big ? 0.45 : 0.1 + Math.random() * 0.25})`
      ctx.fill()
    }

    // Drips clear a thin trail through the fog, with a bead at the end.
    for (let i = 0; i < 6; i++) {
      const x = 12 + Math.random() * (W - 24)
      const y = Math.random() * H * 0.45
      const len = 50 + Math.random() * 130
      const wobble = Math.random() * 6 - 3
      ctx.save()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)'
      ctx.lineWidth = 2.2
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + wobble, y + len / 2, x + wobble / 2, y + len)
      ctx.stroke()
      ctx.restore()
      ctx.beginPath()
      ctx.arc(x + wobble / 2, y + len + 1.5, 2.6, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'
      ctx.fill()
    }

    gridRef.current.fill(0)
    wipedRef.current = 0
    lastRef.current = null
    setClean(0)
  }, [])

  const stamp = useCallback((x: number, y: number) => {
    const canvas = canvasRef.current
    const box = boxRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx || !box) return
    const { width: W, height: H } = box.getBoundingClientRect()
    const r = Math.max(30, Math.min(52, W * 0.1))
    // A tall soft ellipse: the squeegee blade is upright and moves sideways.
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.translate(x, y)
    ctx.scale(0.75, 1.4)
    const g = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r)
    g.addColorStop(0, 'rgba(0, 0, 0, 1)')
    g.addColorStop(0.65, 'rgba(0, 0, 0, 0.9)')
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    const grid = gridRef.current
    const rx = r * 0.75 * 0.8
    const ry = r * 1.4 * 0.8
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const i = row * COLS + col
        if (grid[i]) continue
        const ex = (((col + 0.5) / COLS) * W - x) / rx
        const ey = (((row + 0.5) / ROWS) * H - y) / ry
        if (ex * ex + ey * ey <= 1) {
          grid[i] = 1
          wipedRef.current++
        }
      }
    }
  }, [])

  const wipeTo = useCallback(
    (x: number, y: number, byUser: boolean) => {
      if (phaseRef.current === 'loading' || phaseRef.current === 'clean') return
      const last = lastRef.current
      if (last) {
        const steps = Math.max(1, Math.ceil(Math.hypot(x - last.x, y - last.y) / 9))
        for (let i = 1; i <= steps; i++) stamp(last.x + ((x - last.x) * i) / steps, last.y + ((y - last.y) * i) / steps)
      } else stamp(x, y)
      lastRef.current = { x, y }

      if (byUser && phaseRef.current === 'fogged') {
        startRef.current = performance.now()
        setPhase('wiping')
      }
      const done = wipedRef.current / (COLS * ROWS)
      setClean(Math.min(100, Math.round((done / CLEAN_AT) * 100)))
      if (done >= CLEAN_AT && phaseRef.current === 'wiping') {
        setSecs((performance.now() - startRef.current) / 1000)
        setPhase('clean')
      }
    },
    [stamp],
  )

  /** Moves the squeegee along a path of [x, y] fractions of the window, wiping as it goes. */
  const sweep = useCallback(
    (path: [number, number][], ms: number, byUser: boolean) => {
      const box = boxRef.current
      if (!box) return
      if (sweepRef.current) cancelAnimationFrame(sweepRef.current)
      const { width: W, height: H } = box.getBoundingClientRect()
      const pts = path.map(([fx, fy]) => ({ x: fx * W, y: fy * H }))
      const lengths = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y))
      const total = lengths.reduce((a, b) => a + b, 0)
      lastRef.current = null
      const start = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / ms)
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        let d = eased * total
        let seg = 0
        while (seg < lengths.length - 1 && d > lengths[seg]) d -= lengths[seg++]
        const a = pts[seg]
        const b = pts[seg + 1]
        const k = lengths[seg] ? d / lengths[seg] : 1
        const x = a.x + (b.x - a.x) * k
        const y = a.y + (b.y - a.y) * k
        setGlyph({ x, y })
        wipeTo(x, y, byUser)
        if (t < 1 && phaseRef.current !== 'clean') sweepRef.current = requestAnimationFrame(tick)
        else {
          sweepRef.current = null
          lastRef.current = null
          setGlyph(null)
        }
      }
      sweepRef.current = requestAnimationFrame(tick)
    },
    [wipeTo],
  )

  // Load the photo, then fog the glass. Redraw if the window changes size before it's clean.
  useEffect(() => {
    setTouch(!window.matchMedia('(hover: hover)').matches)
    let cancelled = false
    const img = new Image()
    img.decoding = 'async'
    img.src = withBase(PHOTO)
    img.onload = () => {
      if (cancelled) return
      imgRef.current = img
      drawFog()
      setPhase('fogged')
    }
    const box = boxRef.current
    let lastWidth = box?.getBoundingClientRect().width ?? 0
    const ro = new ResizeObserver(() => {
      const width = box?.getBoundingClientRect().width ?? 0
      if (Math.abs(width - lastWidth) < 2) return
      lastWidth = width
      if (imgRef.current && phaseRef.current !== 'clean') {
        drawFog()
        if (phaseRef.current === 'wiping') setPhase('fogged')
      }
    })
    if (box) ro.observe(box)
    return () => {
      cancelled = true
      ro.disconnect()
      if (sweepRef.current) cancelAnimationFrame(sweepRef.current)
    }
  }, [drawFog])

  // Show how it works once: a quick squeegee pass, if the visitor hasn't started.
  useEffect(() => {
    if (phase !== 'fogged' || prefersReducedMotion()) return
    const t = window.setTimeout(() => {
      if (phaseRef.current === 'fogged') sweep([[0.08, 0.3], [0.62, 0.34]], 1100, false)
    }, 1300)
    return () => window.clearTimeout(t)
  }, [phase, round, sweep])

  function cleanForMe() {
    autoRef.current = true
    startRef.current = performance.now()
    setPhase('wiping')
    if (prefersReducedMotion()) {
      setClean(100)
      setPhase('clean')
      return
    }
    const rows = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9]
    const path = rows.flatMap((y, i) => (i % 2 ? [[0.95, y], [0.05, y]] : [[0.05, y], [0.95, y]])) as [number, number][]
    sweep(path, 1700, true)
  }

  function fogAgain() {
    autoRef.current = false
    drawFog()
    setPhase('fogged')
    setRound((r) => r + 1)
  }

  const onPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' && e.buttons === 0) return
    if (sweepRef.current) {
      cancelAnimationFrame(sweepRef.current)
      sweepRef.current = null
      setGlyph(null)
      lastRef.current = null
    }
    const r = e.currentTarget.getBoundingClientRect()
    wipeTo(e.clientX - r.left, e.clientY - r.top, true)
  }

  const isClean = phase === 'clean'

  return (
    <div
      ref={boxRef}
      onPointerMove={onPointer}
      onPointerDown={(e) => {
        lastRef.current = null
        onPointer(e)
      }}
      onPointerLeave={() => (lastRef.current = null)}
      onPointerUp={() => (lastRef.current = null)}
      className="relative aspect-[4/5] w-full touch-pan-y overflow-hidden rounded-[28px] bg-gradient-to-br from-brand-400 via-brand-700 to-navy-900 shadow-[var(--shadow-glow)] ring-1 ring-white/15 select-none"
      style={{ cursor: !isClean && !touch && phase !== 'loading' ? CURSOR : undefined }}
    >
      <img
        src={withBase(PHOTO)}
        alt="A Cleanse cleaner smiling and holding up the Cleanse app on her phone"
        width={1408}
        height={768}
        fetchPriority="high"
        draggable={false}
        className={cx('absolute inset-0 h-full w-full object-cover opacity-90 mix-blend-luminosity transition-[filter] duration-500', phase === 'loading' && s.photoWaiting)}
        style={{ objectPosition: `${FOCUS_X * 100}% 50%` }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-navy-950/60 to-transparent" aria-hidden />
      <canvas ref={canvasRef} className={cx('pointer-events-none absolute inset-0 h-full w-full mix-blend-luminosity', s.fog, isClean && s.fogGone)} aria-hidden />
      {/* Glass: a thin rim and a soft reflection */}
      <div
        className="pointer-events-none absolute inset-0 rounded-[28px] bg-[linear-gradient(115deg,transparent_28%,rgb(255_255_255/0.07)_42%,transparent_54%)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14),inset_0_40px_60px_-40px_rgb(255_255_255/0.3)]"
        aria-hidden
      />

      {glyph && (
        <span className={s.squeegee} style={{ transform: `translate(${glyph.x}px, ${glyph.y}px)` }} aria-hidden dangerouslySetInnerHTML={{ __html: SQUEEGEE_SVG(64) }} />
      )}

      {/* Progress */}
      {phase === 'wiping' && (
        <div className="pointer-events-none absolute top-4 left-4 rounded-full bg-navy-950/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur" aria-live="polite">
          <span className="tabular-nums">{clean}%</span> clean
          <span className="mt-1 block h-1 w-24 overflow-hidden rounded-full bg-white/20">
            <span className="block h-full rounded-full bg-cyan-glow transition-[width] duration-150" style={{ width: `${clean}%` }} />
          </span>
        </div>
      )}

      {/* The invitation */}
      {(phase === 'fogged' || (phase === 'wiping' && clean < 12 && !autoRef.current)) && (
        <div className="absolute inset-x-0 bottom-5 flex flex-col items-center gap-2 px-4 text-center">
          <span className={cx('pointer-events-none inline-flex items-center gap-2 rounded-full bg-navy-950/75 px-4 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur', s.hintFloat)}>
            <span className={cx('inline-block', s.hintHand)} aria-hidden dangerouslySetInnerHTML={{ __html: SQUEEGEE_SVG(20) }} />
            {touch ? 'Swipe across the glass to clean it' : 'Move your cursor to wipe the glass'}
          </span>
          <button
            type="button"
            onClick={cleanForMe}
            className="rounded-full px-3 py-1 text-xs font-semibold text-white/80 underline decoration-white/40 underline-offset-4 transition-colors hover:text-white"
          >
            Or clean it for me
          </button>
        </div>
      )}

      {/* Spotless */}
      {isClean && (
        <div key={round}>
          {!prefersReducedMotion() && (
            <>
              <span className={s.sheen} aria-hidden />
              {SPARKLES.map(([left, top, size, delay], i) => (
                <svg
                  key={i}
                  viewBox="0 0 24 24"
                  className={s.sparkle}
                  style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDelay: `${delay + 200}ms` }}
                  aria-hidden
                >
                  <path fill="currentColor" d="M12 0c.7 6.3 5 10.9 12 12-7 1.1-11.3 5.7-12 12-.7-6.3-5-10.9-12-12C7 10.9 11.3 6.3 12 0Z" />
                </svg>
              ))}
            </>
          )}
          <div className={cx('absolute inset-x-3 bottom-3 rounded-2xl bg-navy-950/80 p-4 text-white shadow-xl ring-1 ring-white/10 backdrop-blur-md sm:inset-x-4 sm:bottom-4', s.popIn)} style={{ animationDelay: '450ms' }} role="status">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <Sparkles className="size-4" aria-hidden /> {autoRef.current ? 'Spotless.' : `Spotless in ${secs.toFixed(1)} seconds.`}
            </div>
            <p className="mt-1 text-[15px] leading-snug text-white/90">Now imagine getting paid $20–$30/hr for it.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a
                href="#how"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-semibold text-navy-950 transition-[transform,background-color] duration-150 hover:bg-brand-50 active:scale-[0.97]"
              >
                See how to start <ArrowDown className="size-4" aria-hidden />
              </a>
              <button
                type="button"
                onClick={fogAgain}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="size-3.5" aria-hidden /> Fog it up again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
