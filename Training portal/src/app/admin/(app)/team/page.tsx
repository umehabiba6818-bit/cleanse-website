import { asc } from 'drizzle-orm'
import { requireAdminPage } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { adminUsers } from '@/lib/db/schema'
import { ROLE_DESCRIPTIONS } from '@/lib/auth/permissions'
import { getSetting } from '@/lib/settings'
import { emailConfigured } from '@/lib/env'
import { relativeTime } from '@/lib/format'
import { PageHeader } from '@/components/ui'
import { TeamList } from './team-list'

export const metadata = { title: 'Team' }

export default async function TeamPage() {
  const admin = await requireAdminPage('team.manage')
  const db = await getDb()
  const rows = await db.select().from(adminUsers).orderBy(asc(adminUsers.createdAt))
  const reviewersCanMove = await getSetting('reviewers_can_move_stages')
  return (
    <div>
      <PageHeader title="Team" description="People who can sign in to the admin area." />
      <TeamList
        me={admin.id}
        emailOn={emailConfigured().ok}
        roles={{ owner: ROLE_DESCRIPTIONS.owner, reviewer: ROLE_DESCRIPTIONS.reviewer + (reviewersCanMove ? ' Can also move candidates (set in Settings).' : '') }}
        requests={rows
          .filter((r) => r.requestedAt && !r.isActive)
          .map((r) => ({ id: r.id, name: r.name, email: r.email, asked: relativeTime(r.requestedAt!) }))}
        rows={rows
          .filter((r) => !(r.requestedAt && !r.isActive))
          .map((r) => ({
            id: r.id,
            name: r.name,
            email: r.email,
            role: r.role,
            isActive: r.isActive,
            invited: !r.passwordHash,
            notifications: r.receivesNotifications,
            lastLogin: r.lastLoginAt ? relativeTime(r.lastLoginAt) : null,
          }))}
      />
    </div>
  )
}
