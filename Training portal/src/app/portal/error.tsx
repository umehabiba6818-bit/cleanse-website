'use client'

import { ErrorView } from '@/components/error-view'

/** Renders inside the candidate portal layout, so the navigation stays usable. */
export default function PortalError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} homeHref="/portal" homeLabel="Back to your portal" />
}
