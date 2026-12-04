import 'server-only'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { getDb } from '../db'
import { authTokens } from '../db/schema'
import { randomToken, sha256 } from '../security'

type Purpose = 'set_password' | 'reset_password' | 'admin_invite'

export async function createAuthToken(
  subjectType: 'candidate' | 'admin',
  subjectId: string,
  purpose: Purpose,
  ttlHours: number,
): Promise<string> {
  const db = await getDb()
  const token = randomToken(32)
  await db.insert(authTokens).values({
    tokenHash: sha256(token),
    subjectType,
    subjectId,
    purpose,
    expiresAt: new Date(Date.now() + ttlHours * 3600_000),
  })
  return token
}

/** Looks a token up without using it (to render the form). */
export async function peekAuthToken(token: string) {
  if (!token || token.length > 200) return null
  const db = await getDb()
  const [row] = await db
    .select()
    .from(authTokens)
    .where(and(eq(authTokens.tokenHash, sha256(token)), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
  return row ?? null
}

/** Marks a token used. Returns the token row if it was valid and unused. */
export async function consumeAuthToken(token: string) {
  const row = await peekAuthToken(token)
  if (!row) return null
  const db = await getDb()
  const updated = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(authTokens.id, row.id), isNull(authTokens.usedAt)))
    .returning()
  if (updated.length === 0) return null
  // Invalidate any other outstanding password tokens for the same person.
  await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(eq(authTokens.subjectType, row.subjectType), eq(authTokens.subjectId, row.subjectId), isNull(authTokens.usedAt)),
    )
  return row
}
