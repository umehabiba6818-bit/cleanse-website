'use client'

import { useEffect } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { Button, LinkButton, cx } from './ui'

/**
 * Fallback shown when a page fails to load. It never shows the error's text (production errors
 * from the server carry no details anyway), only a reference code that matches the server log.
 */
export function ErrorView({ error, retry, homeHref, homeLabel, fullPage }: { error: unknown; retry: () => void; homeHref: string; homeLabel: string; fullPage?: boolean }) {
  const digest = error instanceof Error && 'digest' in error && typeof error.digest === 'string' ? error.digest : null
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <div className={cx('grid place-items-center px-5', fullPage ? 'min-h-dvh bg-canvas' : 'py-16')}>
      <div className="card w-full max-w-md p-7 text-center sm:p-8">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <AlertTriangle className="size-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold">This page didn&apos;t load</h1>
        <p className="mt-2 text-sm text-muted">Something went wrong on our side. Try again in a moment. If it keeps happening, contact the Cleanse Co hiring team.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => retry()}>
            <RotateCcw className="size-4" /> Try again
          </Button>
          <LinkButton href={homeHref} variant="secondary">
            {homeLabel}
          </LinkButton>
        </div>
        {digest && <p className="mt-5 text-xs text-muted">Reference: {digest}</p>}
      </div>
    </div>
  )
}
