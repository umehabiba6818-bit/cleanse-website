'use client'

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { cx } from '@/components/ui'
import { withBase } from '@/lib/base-path'
import s from './cleaner.module.css'

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** True while the element is on screen (or once, with `once`). */
export function useInView<T extends Element>(options: { once?: boolean; rootMargin?: string } = {}) {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  const { once = false, rootMargin = '0px' } = options
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting)
        if (entry.isIntersecting && once) io.disconnect()
      },
      { rootMargin },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [once, rootMargin])
  return [ref, inView] as const
}

/** Fades content up as it scrolls in. Content already on screen at load is never hidden, so nothing flashes. */
export function Reveal({ children, className, delay = 0, as: Tag = 'div' }: { children: ReactNode; className?: string; delay?: number; as?: 'div' | 'li' }) {
  const ref = useRef<HTMLElement>(null)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || prefersReducedMotion()) return
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return
    setHidden(true)
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHidden(false)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -12% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <Tag
      ref={ref as RefObject<never>}
      className={cx(s.reveal, className)}
      data-hidden={hidden || undefined}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </Tag>
  )
}

/** Eases a number toward its target, so totals roll instead of jumping. */
export function useTween(target: number, ms = 320) {
  const [value, setValue] = useState(target)
  const fromRef = useRef(target)
  const valueRef = useRef(target)
  useEffect(() => {
    if (prefersReducedMotion()) {
      valueRef.current = target
      setValue(target)
      return
    }
    fromRef.current = valueRef.current
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      const eased = 1 - Math.pow(1 - t, 3)
      const v = fromRef.current + (target - fromRef.current) * eased
      valueRef.current = v
      setValue(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return value
}

/** A phone frame; its screen keeps the proportions of the app screenshots (600 x 1304). */
export function PhoneFrame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cx('relative w-[240px] sm:w-[270px]', className)}>
      <div className="rounded-[44px] bg-navy-950 p-2.5 shadow-[0_40px_80px_-24px_rgb(5_13_31/0.55)] ring-1 ring-white/15">
        <div className="relative aspect-[600/1304] overflow-hidden rounded-[35px] bg-black">{children}</div>
      </div>
    </div>
  )
}

export function Screenshot({ src, alt }: { src: string; alt: string }) {
  return <img src={withBase(src)} alt={alt} width={600} height={1304} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
}

export function ScreenBadge({ children }: { children: ReactNode }) {
  return (
    <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-navy-900 px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-lg ring-1 ring-white/10">
      {children}
    </span>
  )
}

/** A burst of confetti from the middle of its parent (which needs `relative`). Re-key it to fire again. */
export function Confetti({ count = 26 }: { count?: number }) {
  const [pieces] = useState(() =>
    Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4
      const dist = 90 + Math.random() * 110
      return {
        x: `${Math.cos(angle) * dist}px`,
        y: `${Math.sin(angle) * dist - 40}px`,
        r: `${Math.random() * 540 - 270}deg`,
        color: ['#22c3ee', '#42a8f1', '#ffffff', '#34d399', '#fbbf24'][i % 5],
        delay: Math.random() * 120,
      }
    }),
  )
  if (prefersReducedMotion()) return null
  return (
    <span className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className={s.confetti}
          style={{ background: p.color, animationDelay: `${p.delay}ms`, ['--x' as string]: p.x, ['--y' as string]: p.y, ['--r' as string]: p.r }}
        />
      ))}
    </span>
  )
}
