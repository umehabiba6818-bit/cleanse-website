import 'server-only'
import { getDb } from './db'
import { adminNotifications, adminUsers, auditLog } from './db/schema'
import { and, eq } from 'drizzle-orm'

export async function audit(
  actor: { id: string; name: string } | null,
  action: string,
  entity?: string,
  entityId?: string,
  details?: Record<string, unknown>,
) {
  const db = await getDb()
  await db.insert(auditLog).values({
    adminId: actor?.id ?? null,
    actorLabel: actor?.name ?? 'System',
    action,
    entity,
    entityId,
    details,
  })
}

/** In-app notification for every active admin (shown in the bell menu). */
export async function notifyAdmins(title: string, body: string | null, link: string | null) {
  const db = await getDb()
  const admins = await db.select({ id: adminUsers.id }).from(adminUsers).where(and(eq(adminUsers.isActive, true)))
  if (!admins.length) return
  await db.insert(adminNotifications).values(admins.map((a) => ({ adminId: a.id, title, body, link })))
}
