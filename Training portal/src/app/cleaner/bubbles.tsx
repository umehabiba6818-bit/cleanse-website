'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { cx } from '@/components/ui'
import { prefersReducedMotion } from './shared'
import s from './cleaner.module.css'

type Bubble = { id: number; left: number; size: number; d: number; w: number; delay: number; sway: number; top: number; popped: boolean }

let nextId = 1
function makeBubble(fromBottom: boolean): Bubble {
  const d = 11 + Math.random() * 9
  return {
    id: nextId++,
    left: 2 + Math.random() * 94,
    size: 26 + Math.random() * 58,
    d,
    w: 2.4 + Math.random() * 2,
    // Negative delays put the first bubbles mid-flight, so the section never starts empty.
    delay: fromBottom ? 0 : -Math.random() * d,
    sway: 10 + Math.random() * 22,
    top: 8 + Math.random() * 78,
    popped: false,
  }
}

const COUNT = 14

/** Soap bubbles drifting up behind the closing call to action. Tap or click one to pop it. Decoration only, so hidden from screen readers. */
export function Bubbles() {
  const ref = useRef<HTMLDivElement>(null)
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [count, setCount] = useState(0)

  // Bubbles are made after mount: random positions would not match between the server and the browser.
  useEffect(() => {
    setBubbles(Array.from({ length: COUNT }, () => makeBubble(false)))
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => el.style.setProperty('--rise', `${el.offsetHeight + 240}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  function pop(id: number) {
    setBubbles((bs) => bs.map((b) => (b.id === id ? { ...b, popped: true } : b)))
    setCount((n) => n + 1)
    // A new bubble takes its place once the pop has played.
    window.setTimeout(() => setBubbles((bs) => bs.map((b) => (b.id === id ? makeBubble(true) : b))), prefersReducedMotion() ? 900 : 520)
  }

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {bubbles.map((b) => (
        <span
          key={b.id}
          className={s.bubbleRider}
          data-popped={b.popped || undefined}
          style={
            {
              left: `${b.left}%`,
              '--d': `${b.d}s`,
              '--w': `${b.w}s`,
              '--delay': `${b.delay}s`,
              '--sway': b.sway,
              '--still-top': `${b.top}%`,
            } as CSSProperties
          }
        >
          <span className={s.wobble}>
            <span
              className={cx(s.bubble, b.popped && s.popped)}
              style={{ width: b.size, height: b.size }}
              onPointerDown={() => !b.popped && pop(b.id)}
            />
            {b.popped && <Burst />}
          </span>
        </span>
      ))}
      {count > 0 && (
        <span key={count} className={cx('absolute top-5 right-5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/80 ring-1 ring-white/15 backdrop-blur', s.bump)}>
          {count === 1 ? '1 bubble popped' : `${count} bubbles popped`}
          {count >= 10 && <span className="text-cyan-glow"> · spotless</span>}
        </span>
      )}
    </div>
  )
}

function Burst() {
  const [drops] = useState(() =>
    Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.5
      const r = 34 + Math.random() * 26
      return { x: `${Math.cos(a) * r}px`, y: `${Math.sin(a) * r}px` }
    }),
  )
  return (
    <>
      <span className={s.burst} />
      {drops.map((d, i) => (
        <span key={i} className={s.droplet} style={{ '--x': d.x, '--y': d.y } as CSSProperties} />
      ))}
    </>
  )
}
