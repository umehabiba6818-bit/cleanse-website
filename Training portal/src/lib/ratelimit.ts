import 'server-only'
import { sql } from 'drizzle-orm'
import { getDb } from './db'
import { rateLimits } from './db/schema'

/**
 * Fixed-window rate limiter stored in the database, so it works across server instances.
 * Returns true if the action is allowed.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const db = await getDb()
  const now = new Date()
  const windowStartCutoff = sql`${new Date(now.getTime() - windowSeconds * 1000).toISOString()}::timestamptz`
  const nowSql = sql`${now.toISOString()}::timestamptz`
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, windowStart: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.windowStart} < ${windowStartCutoff} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        windowStart: sql`CASE WHEN ${rateLimits.windowStart} < ${windowStartCutoff} THEN ${nowSql} ELSE ${rateLimits.windowStart} END`,
      },
    })
    .returning()
  return row.count <= limit
}
