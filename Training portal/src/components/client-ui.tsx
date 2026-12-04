'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Loader2, Star, X } from 'lucide-react'
import { Button, cx } from './ui'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('size-4 animate-spin', className)} aria-hidden />
}

/** Submit button that shows a spinner while its form's server action runs. */
export function SubmitButton({
  children,
  pendingText,
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  name,
  value,
}: {
  children: ReactNode
  pendingText?: string
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark' | 'success'
  size?: 'sm' | 'md' | 'lg'
  className?: string
  disabled?: boolean
  name?: string
  value?: string
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant={variant} size={size} className={className} disabled={pending || disabled} name={name} value={value} aria-busy={pending}>
      {pending && <Spinner />}
      {pending && pendingText ? pendingText : children}
    </Button>
  )
}

/** Accessible modal built on <dialog>. */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className={cx(
        'm-auto w-[calc(100%-2rem)] rounded-2xl border border-line bg-white p-0 text-ink shadow-[var(--shadow-lift)] backdrop:bg-navy-950/55 backdrop:backdrop-blur-[2px] open:animate-fade-up',
        wide ? 'max-w-2xl' : 'max-w-md',
      )}
    >
      {open && (
        <div className="p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">{title}</h2>
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-muted hover:bg-slate-100 hover:text-ink">
              <X className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}

export function StarRating({
  value,
  onChange,
  size = 20,
  readOnly,
  label = 'Rating',
}: {
  value: number | null
  onChange?: (v: number) => void
  size?: number
  readOnly?: boolean
  label?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const shown = hover ?? value ?? 0
  return (
    <div className="inline-flex items-center gap-0.5" role={readOnly ? 'img' : 'radiogroup'} aria-label={`${label}: ${value ?? 0} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={readOnly}
          role={readOnly ? undefined : 'radio'}
          aria-checked={readOnly ? undefined : value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onMouseEnter={() => !readOnly && setHover(n)}
          onMouseLeave={() => setHover(null)}
          onClick={() => onChange?.(n)}
          className={cx('transition-transform', !readOnly && 'hover:scale-110 disabled:cursor-default')}
        >
          <Star
            style={{ width: size, height: size }}
            className={n <= shown ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-slate-300'}
          />
        </button>
      ))}
    </div>
  )
}

/** 1–5 segmented picker used for roleplay scoring. */
export function ScorePicker({ name, value, onChange, label }: { name: string; value: number | null; onChange: (v: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex overflow-hidden rounded-lg border border-line">
      {[1, 2, 3, 4, 5].map((n) => (
        <label
          key={n}
          className={cx(
            'grid h-9 w-10 cursor-pointer place-items-center border-r border-line text-sm font-semibold transition-colors last:border-r-0',
            value === n ? 'bg-brand-600 text-white' : 'bg-white text-ink hover:bg-brand-50',
          )}
        >
          <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
          {n}
        </label>
      ))}
    </div>
  )
}

export function ConfirmButton({
  children,
  title,
  description,
  confirmText = 'Confirm',
  onConfirm,
  variant = 'danger',
  buttonVariant = 'secondary',
  size = 'md',
  className,
}: {
  children: ReactNode
  title: string
  description?: ReactNode
  confirmText?: string
  onConfirm: () => Promise<void> | void
  variant?: 'danger' | 'primary'
  buttonVariant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <Button type="button" variant={buttonVariant} size={size} className={className} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={title} description={description}>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={variant}
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
                setOpen(false)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy && <Spinner />}
            {confirmText}
          </Button>
        </div>
      </Modal>
    </>
  )
}
