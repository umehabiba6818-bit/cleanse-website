'use client'

import { ErrorView } from '@/components/error-view'

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} homeHref="/careers/sales-rep" homeLabel="Go to the job page" fullPage />
}
