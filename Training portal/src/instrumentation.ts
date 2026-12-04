/**
 * Runs once when the server starts: applies database migrations, seeds starting content,
 * and starts the background ticker (emails, reminders, video processing, retention).
 * Set DISABLE_INTERNAL_CRON=true when an external scheduler calls /api/cron instead.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { getDb } = await import('./lib/db')
  await getDb()

  if (process.env.DISABLE_INTERNAL_CRON === 'true') return
  const g = globalThis as unknown as { __cleanseTicker?: NodeJS.Timeout }
  if (g.__cleanseTicker) return
  const { tick } = await import('./lib/jobs')
  const run = () => tick().catch((err) => console.error('[jobs] tick failed', err))
  g.__cleanseTicker = setInterval(run, 60_000)
  setTimeout(run, 5_000)
}
