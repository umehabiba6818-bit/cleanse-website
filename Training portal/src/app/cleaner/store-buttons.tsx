'use client'

import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { cx } from '@/components/ui'

const APP_STORE = 'https://apps.apple.com/ca/app/cleanse-co/id6759755289'
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.magiccleanco.services'

/** The two app store buttons. With a mouse they lean a little toward the pointer. */
export function StoreButtons({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <div className={cx('flex flex-wrap gap-3', className)}>
      <StoreButton href={APP_STORE} light={light} label="Download the Cleanse app on the App Store (opens in a new tab)" kicker="Download on the" store="App Store">
        <svg viewBox="0 0 24 24" className="size-7 fill-current" aria-hidden>
          <path d="M16.37 12.63c.02 2.15 1.88 2.87 1.9 2.88-.02.05-.3 1.03-.98 2.04-.59.87-1.2 1.74-2.16 1.76-.94.02-1.24-.57-2.31-.57-1.06 0-1.4.55-2.28.59-.92.04-1.63-.94-2.22-1.8-1.2-1.75-2.12-4.95-.89-7.11.61-1.08 1.7-1.77 2.9-1.79.9-.02 1.74.63 2.3.63.55 0 1.58-.78 2.67-.67.46.02 1.75.19 2.58 1.42-.07.04-1.54.9-1.51 2.62M14.63 5.84c.49-.6.82-1.43.73-2.26-.71.03-1.57.47-2.08 1.06-.46.53-.86 1.38-.75 2.19.79.06 1.61-.4 2.1-.99" />
        </svg>
      </StoreButton>
      <StoreButton href={GOOGLE_PLAY} light={light} label="Get the Cleanse app on Google Play (opens in a new tab)" kicker="Get it on" store="Google Play">
        <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden>
          <path d="M3.3 2.5a1.7 1.7 0 0 0-.3 1v17a1.7 1.7 0 0 0 .3 1L12 12 3.3 2.5zm1.1-.7 9 9 2.7-2.7L5.5 2a1.6 1.6 0 0 0-1.1-.2zm12.8 7.3L14 12l3.2 2.9 3.7-2.1c.9-.5.9-1.2 0-1.7l-3.7-2zm-1.1 6.7-2.7-2.7-9 9a1.6 1.6 0 0 0 1.1-.2l10.6-6.1z" />
        </svg>
      </StoreButton>
    </div>
  )
}

function StoreButton({ href, light, label, kicker, store, children }: { href: string; light: boolean; label: string; kicker: string; store: string; children: ReactNode }) {
  const ref = useRef<HTMLAnchorElement>(null)

  function lean(e: ReactPointerEvent<HTMLAnchorElement>) {
    const el = ref.current
    if (!el || e.pointerType !== 'mouse') return
    const r = el.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width - 0.5) * 8
    const y = ((e.clientY - r.top) / r.height - 0.5) * 6
    el.style.transform = `translate(${x.toFixed(1)}px, ${(y - 2).toFixed(1)}px)`
  }
  function settle() {
    if (ref.current) ref.current.style.transform = ''
  }

  return (
    <a
      ref={ref}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      onPointerMove={lean}
      onPointerLeave={settle}
      className={cx(
        'group inline-flex h-14 items-center rounded-xl transition-[transform,background-color] duration-200 ease-out',
        light ? 'bg-white text-navy-950 hover:bg-brand-50' : 'bg-black text-white ring-1 ring-white/25 hover:bg-navy-900',
      )}
    >
      <span className="flex h-full items-center gap-3 px-5 transition-transform duration-150 group-active:scale-[0.96]">
        {children}
        <span className="text-left leading-tight">
          <span className={cx('block text-[11px] font-medium', light ? 'text-navy-950/60' : 'text-white/70')}>{kicker}</span>
          <span className="block text-[17px] font-bold">{store}</span>
        </span>
      </span>
    </a>
  )
}
