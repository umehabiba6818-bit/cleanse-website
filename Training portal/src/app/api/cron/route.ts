import { tick } from '@/lib/jobs'
import { cronSecret } from '@/lib/env'
import { safeEqual } from '@/lib/security'

/**
 * Runs background work (emails, reminders, video processing, retention).
 * The server also runs this every minute on its own; this endpoint is for hosts
 * without a long-running process (e.g. Vercel Cron). Requires CRON_SECRET.
 */
async function handle(req: Request) {
  const secret = cronSecret()
  if (!secret) return Response.json({ error: 'CRON_SECRET is not configured.' }, { status: 503 })
  const auth = req.headers.get('authorization') || ''
  const given = auth.startsWith('Bearer ') ? auth.slice(7) : new URL(req.url).searchParams.get('secret') || ''
  if (!given || !safeEqual(given, secret)) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  await tick()
  return Response.json({ ok: true, at: new Date().toISOString() })
}

export const GET = handle
export const POST = handle
