'use client'

import { ErrorView } from '@/components/error-view'

/** Renders inside the admin shell, so the navigation stays usable. */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} homeHref="/admin" homeLabel="Back to the dashboard" />
}
