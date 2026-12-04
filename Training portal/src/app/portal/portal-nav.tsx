'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, LogOut, UserRound } from 'lucide-react'
import { Avatar, cx } from '@/components/ui'
import { logout } from '@/lib/auth/actions'

export function PortalNav({ items }: { items: { href: string; label: string; exact?: boolean }[] }) {
  const path = usePathname()
  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label="Portal">
      {items.map((it) => {
        const active = it.exact ? path === it.href : path.startsWith(it.href)
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? 'page' : undefined}
            className={cx(
              'relative flex h-11 items-center px-3 text-sm font-semibold whitespace-nowrap transition-colors',
              active ? 'text-brand-700' : 'text-muted hover:text-ink',
            )}
          >
            {it.label}
            <span className={cx('absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-all', active ? 'bg-brand-600' : 'bg-transparent')} />
          </Link>
        )
      })}
    </nav>
  )
}

export function UserMenu({ name, email, audience = 'candidate' }: { name: string; email: string; audience?: 'candidate' | 'admin' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-10 items-center gap-2 rounded-xl px-1.5 transition-colors hover:bg-slate-100 sm:pr-2.5"
      >
        <Avatar name={name} size={30} />
        <span className="hidden max-w-[160px] truncate text-sm font-semibold sm:block">{name}</span>
        <ChevronDown className="hidden size-4 text-muted sm:block" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-60 animate-fade-in overflow-hidden rounded-xl border border-line bg-white shadow-[var(--shadow-lift)]">
          <div className="border-b border-line px-4 py-3">
            <div className="truncate text-sm font-semibold">{name}</div>
            <div className="truncate text-xs text-muted">{email}</div>
          </div>
          <Link
            role="menuitem"
            href={audience === 'admin' ? '/admin/account' : '/portal/account'}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50"
          >
            <UserRound className="size-4 text-muted" /> Account
          </Link>
          <form action={logout}>
            <input type="hidden" name="audience" value={audience} />
            <button role="menuitem" className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-slate-50">
              <LogOut className="size-4 text-muted" /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
