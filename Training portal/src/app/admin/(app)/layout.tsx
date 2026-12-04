import type { Metadata } from 'next'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { requireAdminPage, adminPermissions } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { adminNotifications } from '@/lib/db/schema'
import { AdminShell } from './admin-shell'

export const metadata: Metadata = { title: { default: 'Admin', template: '%s · Cleanse Co Hiring' }, robots: { index: false } }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage()
  const perms = await adminPermissions(admin)
  const db = await getDb()
  const notes = await db
    .select()
    .from(adminNotifications)
    .where(eq(adminNotifications.adminId, admin.id))
    .orderBy(desc(adminNotifications.createdAt))
    .limit(20)
  const unread = await db.$count(adminNotifications, and(eq(adminNotifications.adminId, admin.id), isNull(adminNotifications.readAt)))
  return (
    <AdminShell
      admin={{ name: admin.name, email: admin.email, role: admin.role }}
      perms={perms}
      notifications={notes.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, read: !!n.readAt, at: n.createdAt.toISOString() }))}
      unread={unread}
    >
      {children}
    </AdminShell>
  )
}
