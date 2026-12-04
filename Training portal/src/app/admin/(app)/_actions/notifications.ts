'use server'

import { and, eq, isNull } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { adminNotifications } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth/guards'

export async function markNotificationRead(id: string) {
  const a = await requireAdmin()
  const db = await getDb()
  await db
    .update(adminNotifications)
    .set({ readAt: new Date() })
    .where(and(eq(adminNotifications.id, id), eq(adminNotifications.adminId, a.id)))
}

export async function markAllNotificationsRead() {
  const a = await requireAdmin()
  const db = await getDb()
  await db
    .update(adminNotifications)
    .set({ readAt: new Date() })
    .where(and(eq(adminNotifications.adminId, a.id), isNull(adminNotifications.readAt)))
}
