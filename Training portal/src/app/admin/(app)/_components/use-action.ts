'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from '@/components/toaster'
import type { ActionResult } from '@/lib/action-types'

/**
 * Runs a server action that returns an ActionResult, shows a toast, and refreshes the page data.
 * Returns the data on success, or undefined on failure.
 */
export function useAction() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  async function exec<T>(fn: () => Promise<ActionResult<T>>, opts: { success?: string | false; refresh?: boolean } = {}): Promise<T | undefined> {
    setPending(true)
    try {
      const res = await fn()
      if (!res.ok) {
        toast(res.error, 'error')
        return undefined
      }
      const msg = opts.success === false ? null : (opts.success ?? res.message)
      if (msg) toast(msg, 'success')
      if (opts.refresh !== false) router.refresh()
      return res.data
    } catch {
      toast('Something went wrong. Please try again.', 'error')
      return undefined
    } finally {
      setPending(false)
    }
  }
  return { exec, pending }
}
