import 'server-only'
import { AuthError } from './auth/guards'
import { BookingError } from './interviews'
import { QuizError } from './quiz'

/** A message that is safe to show to the person who triggered the action. */
export class UserError extends Error {}

import type { ActionResult } from './action-types'
export type { ActionResult }

/**
 * Runs a server action body and turns known errors into a message for the UI.
 * Unknown errors are logged and replaced with a generic message, so internals never leak.
 */
export async function run<T>(fn: () => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn()
    return { ok: true, data, message }
  } catch (err) {
    if (err instanceof UserError || err instanceof AuthError || err instanceof BookingError || err instanceof QuizError) {
      return { ok: false, error: err.message }
    }
    // Let Next.js redirects and notFound() through.
    if (err && typeof err === 'object' && 'digest' in err && String((err as { digest: unknown }).digest).startsWith('NEXT_')) throw err
    console.error('[action]', err)
    return { ok: false, error: 'Something went wrong. Please try again.' }
  }
}

export function str(v: unknown, max = 5000): string {
  return String(v ?? '')
    .trim()
    .slice(0, max)
}
