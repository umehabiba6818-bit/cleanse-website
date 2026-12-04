'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  BarChart3,
  CalendarClock,
  ClipboardCheck,
  Columns3,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Mail,
  Menu,
  MessagesSquare,
  Settings,
  Users,
  UserCog,
  X,
  ExternalLink,
} from 'lucide-react'
import { cx, Logo, Badge } from '@/components/ui'
import { UserMenu } from '@/app/portal/portal-nav'
import { relativeTime } from '@/lib/format'
import type { Permission } from '@/lib/auth/permissions'
import { markAllNotificationsRead, markNotificationRead } from './_actions/notifications'

type Notif = { id: string; title: string; body: string | null; link: string | null; read: boolean; at: string }

const NAV: { group: string; items: { href: string; label: string; icon: typeof Bell; perm?: Permission; exact?: boolean }[] }[] = [
  {
    group: 'Hiring',
    items: [
      { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
      { href: '/admin/pipeline', label: 'Pipeline', icon: Columns3 },
      { href: '/admin/candidates', label: 'Candidates', icon: Users },
      { href: '/admin/grading', label: 'Grading', icon: ClipboardCheck },
      { href: '/admin/interviews', label: 'Interviews', icon: CalendarClock },
      { href: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    group: 'Content',
    items: [
      { href: '/admin/training', label: 'Training modules', icon: GraduationCap },
      { href: '/admin/questions', label: 'Quiz questions', icon: HelpCircle },
      { href: '/admin/scenarios', label: 'Roleplay scenarios', icon: MessagesSquare },
      { href: '/admin/emails', label: 'Emails', icon: Mail },
    ],
  },
  {
    group: 'Admin',
    items: [
      { href: '/admin/team', label: 'Team', icon: UserCog, perm: 'team.manage' },
      { href: '/admin/settings', label: 'Settings', icon: Settings, perm: 'settings.manage' },
    ],
  },
]

export function AdminShell({
  admin,
  perms,
  notifications,
  unread,
  children,
}: {
  admin: { name: string; email: string; role: 'owner' | 'reviewer' }
  perms: Record<Permission, boolean>
  notifications: Notif[]
  unread: number
  children: React.ReactNode
}) {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [path])

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo variant="light" href="/admin" />
        <button className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="size-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Admin">
        {NAV.map((g) => {
          const items = g.items.filter((i) => !i.perm || perms[i.perm])
          if (!items.length) return null
          return (
            <div key={g.group}>
              <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-[0.14em] text-white/35 uppercase">{g.group}</div>
              <ul className="space-y-0.5">
                {items.map((it) => {
                  const active = it.exact ? path === it.href : path.startsWith(it.href)
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        aria-current={active ? 'page' : undefined}
                        className={cx(
                          'group flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all',
                          active ? 'bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-[0_6px_18px_-8px_rgb(31_143_229/0.9)]' : 'text-white/65 hover:bg-white/[0.06] hover:text-white',
                        )}
                      >
                        <it.icon className={cx('size-[18px]', active ? 'text-white' : 'text-white/45 group-hover:text-brand-300')} />
                        {it.label}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <Link href="/careers/sales-rep" target="_blank" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-white/50 hover:text-white">
          <ExternalLink className="size-3.5" /> View public job page
        </Link>
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-navy-950 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-navy-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 animate-fade-in bg-navy-950 shadow-2xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-md sm:px-6">
          <button className="-ml-1 rounded-lg p-2 text-muted hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <div className="flex-1" />
          <Badge tone={admin.role === 'owner' ? 'navy' : 'blue'}>{admin.role === 'owner' ? 'Owner' : 'Reviewer'}</Badge>
          <NotificationBell notifications={notifications} unread={unread} />
          <UserMenu name={admin.name} email={admin.email} audience="admin" />
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  )
}

function NotificationBell({ notifications, unread }: { notifications: Notif[]; unread: number }) {
  const [open, setOpen] = useState(false)
  const router = useRouter()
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
        className="relative grid size-10 place-items-center rounded-xl text-muted transition-colors hover:bg-slate-100 hover:text-ink"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] leading-4 font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(380px,calc(100vw-2rem))] animate-fade-in overflow-hidden rounded-xl border border-line bg-white shadow-[var(--shadow-lift)]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="text-sm font-semibold">Notifications</div>
            {unread > 0 && (
              <button
                className="text-xs font-semibold text-brand-700 hover:underline"
                onClick={async () => {
                  await markAllNotificationsRead()
                  router.refresh()
                }}
              >
                Mark all as read
              </button>
            )}
          </div>
          <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
            {notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</li>}
            {notifications.map((n) => (
              <li key={n.id}>
                <button
                  className={cx('flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50', !n.read && 'bg-brand-50/50')}
                  onClick={async () => {
                    setOpen(false)
                    if (!n.read) await markNotificationRead(n.id)
                    if (n.link) router.push(n.link)
                    router.refresh()
                  }}
                >
                  <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-brand-500')} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{n.title}</span>
                    {n.body && <span className="mt-0.5 block text-xs text-muted">{n.body}</span>}
                    <span className="mt-1 block text-[11px] text-muted">{relativeTime(n.at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
