'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, XCircle, Info, X } from 'lucide-react'

type Toast = { id: number; kind: 'success' | 'error' | 'info'; message: string }

const EVENT = 'cleanse:toast'

/** Show a toast from any client component. */
export function toast(message: string, kind: Toast['kind'] = 'success') {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, kind } }))
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([])
  useEffect(() => {
    let n = 0
    const onToast = (e: Event) => {
      const { message, kind } = (e as CustomEvent).detail as Omit<Toast, 'id'>
      const id = ++n
      setToasts((t) => [...t.slice(-3), { id, message, kind }])
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 4000)
    }
    window.addEventListener(EVENT, onToast)
    return () => window.removeEventListener(EVENT, onToast)
  }, [])
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6">
      {toasts.map((t) => {
        const Icon = t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? XCircle : Info
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-xl border border-white/10 bg-navy-900 px-4 py-3 text-sm text-white shadow-[var(--shadow-lift)]"
          >
            <Icon className={`mt-0.5 size-4 shrink-0 ${t.kind === 'success' ? 'text-emerald-400' : t.kind === 'error' ? 'text-red-400' : 'text-brand-300'}`} />
            <div className="flex-1 leading-snug">{t.message}</div>
            <button aria-label="Dismiss" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-white/50 hover:text-white">
              <X className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
