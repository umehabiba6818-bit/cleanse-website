import Link from 'next/link'
import { Logo, LinkButton, cx } from './ui'

export function PublicHeader({ dark = false, showApply = true }: { dark?: boolean; showApply?: boolean }) {
  return (
    <header className={cx('relative z-20', dark ? 'text-white' : 'border-b border-line bg-white')}>
      <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Logo variant={dark ? 'light' : 'dark'} href="/" />
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/login"
            className={cx(
              'inline-flex h-11 items-center rounded-xl px-3 text-sm font-semibold whitespace-nowrap transition-colors',
              dark ? 'text-white/80 hover:bg-white/10 hover:text-white' : 'text-muted hover:bg-slate-100 hover:text-ink',
            )}
          >
            Candidate login
          </Link>
          {/* on phones the footer carries Team login: the header has no room for both */}
          <Link
            href="/admin/login"
            className={cx(
              'hidden h-11 items-center rounded-xl px-3 text-sm font-semibold whitespace-nowrap transition-colors sm:inline-flex',
              dark ? 'text-white/80 hover:bg-white/10 hover:text-white' : 'text-muted hover:bg-slate-100 hover:text-ink',
            )}
          >
            Team login
          </Link>
          {showApply && (
            <span className="hidden sm:block">
              <LinkButton href="/sales-rep/apply" size="md" className="h-11">
                Apply now
              </LinkButton>
            </span>
          )}
        </nav>
      </div>
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="border-t border-white/10 bg-navy-950 text-white/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-3">
          <Logo variant="light" compact href="/" />
          <div className="text-sm leading-relaxed">
            <div className="font-semibold text-white">Cleanse Co</div>
            <div>Greater Toronto Area</div>
          </div>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link href="/cleaner" className="hover:text-white">
            Join as a cleaner
          </Link>
          <Link href="/sales-rep" className="hover:text-white">
            Sales rep role
          </Link>
          <Link href="/privacy" className="hover:text-white">
            Privacy notice
          </Link>
          <Link href="/login" className="hover:text-white">
            Candidate login
          </Link>
          <Link href="/admin/login" className="hover:text-white">
            Team login
          </Link>
        </nav>
      </div>
    </footer>
  )
}

/** Centered card layout used by login, password and confirmation pages. */
export function AuthShell({ children, title, subtitle, wide }: { children: React.ReactNode; title: string; subtitle?: React.ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <PublicHeader showApply={false} />
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">
        <div className={cx('w-full animate-fade-up', wide ? 'max-w-xl' : 'max-w-md')}>
          <div className="card p-6 sm:p-8">
            <h1 className="text-2xl font-bold">{title}</h1>
            {subtitle && <p className="mt-1.5 text-[15px] text-muted">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </main>
    </div>
  )
}
