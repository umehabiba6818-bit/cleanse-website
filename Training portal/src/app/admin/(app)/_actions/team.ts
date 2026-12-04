'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, isNotNull, ne } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { adminUsers } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth/guards'
import { run, str, UserError } from '@/lib/action'
import { audit } from '@/lib/audit'
import { createAuthToken } from '@/lib/auth/tokens'
import { destroyAllSessionsFor } from '@/lib/auth/session'
import { queueEmail } from '@/lib/email/send'
import { emailSchema } from '@/lib/validation'
import { appUrl, emailConfigured } from '@/lib/env'
import { firstName } from '@/lib/format'
import { ROLE_LABELS } from '@/lib/auth/permissions'

function refresh() {
  revalidatePath('/admin/team')
}

async function sendInvite(target: { id: string; name: string; email: string; role: 'owner' | 'reviewer' }, invitedBy: string) {
  const token = await createAuthToken('admin', target.id, 'admin_invite', 24 * 7)
  const link = `${appUrl()}/set-password/${token}`
  await queueEmail({
    templateKey: 'admin_invite',
    to: target.email,
    toName: target.name,
    vars: { first_name: firstName(target.name), invited_by: invitedBy, role: ROLE_LABELS[target.role], invite_link: link },
  })
  // Without an email provider the invite can't be delivered; the owner gets the link to pass on.
  return emailConfigured().ok ? null : link
}

export async function inviteAdmin(input: { name: string; email: string; role: string }) {
  return run(async () => {
    const a = await requireAdmin('team.manage')
    const name = str(input.name, 120)
    if (!name) throw new UserError('Enter their name.')
    const parsed = emailSchema.safeParse(input.email)
    if (!parsed.success) throw new UserError('Enter a valid email address.')
    const role = input.role === 'owner' ? 'owner' : 'reviewer'
    const db = await getDb()
    const [exists] = await db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.email, parsed.data))
    if (exists) throw new UserError('That email already has an account.')
    const [row] = await db.insert(adminUsers).values({ name, email: parsed.data, role }).returning()
    const link = await sendInvite(row, a.name)
    await audit({ id: a.id, name: a.name }, 'team.invited', 'admin', row.id, { role })
    refresh()
    return { link }
  })
}

export async function resendInvite(adminId: string) {
  return run(async () => {
    const a = await requireAdmin('team.manage')
    const db = await getDb()
    const [row] = await db.select().from(adminUsers).where(eq(adminUsers.id, adminId))
    if (!row) throw new UserError('Team member not found.')
    if (row.passwordHash) throw new UserError('They have already set a password. They can use “Forgot password” if needed.')
    const link = await sendInvite(row, a.name)
    refresh()
    return { link }
  })
}

async function ownersLeft(excludingId: string) {
  const db = await getDb()
  return db.$count(adminUsers, and(eq(adminUsers.role, 'owner'), eq(adminUsers.isActive, true), ne(adminUsers.id, excludingId)))
}

export async function changeRole(adminId: string, role: string) {
  return run(async () => {
    const a = await requireAdmin('team.manage')
    const next = role === 'owner' ? 'owner' : 'reviewer'
    if (adminId === a.id && next !== 'owner') throw new UserError('You can’t change your own role. Ask another owner.')
    if (next === 'reviewer' && (await ownersLeft(adminId)) === 0) throw new UserError('There must always be at least one owner.')
    const db = await getDb()
    await db.update(adminUsers).set({ role: next }).where(eq(adminUsers.id, adminId))
    await audit({ id: a.id, name: a.name }, 'team.role_changed', 'admin', adminId, { role: next })
    refresh()
    return null
  }, 'Role updated')
}

export async function setAdminActive(adminId: string, active: boolean) {
  return run(async () => {
    const a = await requireAdmin('team.manage')
    if (adminId === a.id) throw new UserError('You can’t deactivate your own account.')
    const db = await getDb()
    const [row] = await db.select().from(adminUsers).where(eq(adminUsers.id, adminId))
    if (!row) throw new UserError('Team member not found.')
    if (!active && row.role === 'owner' && (await ownersLeft(adminId)) === 0) throw new UserError('There must always be at least one active owner.')
    await db.update(adminUsers).set({ isActive: active }).where(eq(adminUsers.id, adminId))
    if (!active) await destroyAllSessionsFor('admin', adminId)
    await audit({ id: a.id, name: a.name }, active ? 'team.reactivated' : 'team.deactivated', 'admin', adminId)
    refresh()
    return null
  }, active ? 'Access restored' : 'Access removed and signed out')
}

/** Lets in someone who signed up on the team sign-up page, with the role the owner picks. */
export async function approveAccessRequest(adminId: string, role: string) {
  return run(async () => {
    const a = await requireAdmin('team.manage')
    const next = role === 'owner' ? 'owner' : 'reviewer'
    const db = await getDb()
    const [row] = await db.select().from(adminUsers).where(eq(adminUsers.id, adminId))
    if (!row || !row.requestedAt) throw new UserError('That request is no longer waiting.')
    await db.update(adminUsers).set({ isActive: true, role: next, requestedAt: null }).where(eq(adminUsers.id, adminId))
    await audit({ id: a.id, name: a.name }, 'team.access_approved', 'admin', adminId, { role: next })
    refresh()
    return null
  }, 'Approved. They can sign in now')
}

/** Turns down a sign-up request and deletes the account it made. */
export async function declineAccessRequest(adminId: string) {
  return run(async () => {
    const a = await requireAdmin('team.manage')
    const db = await getDb()
    const [row] = await db.select().from(adminUsers).where(eq(adminUsers.id, adminId))
    if (!row || !row.requestedAt || row.isActive) throw new UserError('That request is no longer waiting.')
    await db.delete(adminUsers).where(and(eq(adminUsers.id, adminId), isNotNull(adminUsers.requestedAt), eq(adminUsers.isActive, false)))
    await audit({ id: a.id, name: a.name }, 'team.access_declined', 'admin', adminId, { name: row.name, email: row.email })
    refresh()
    return null
  }, 'Request declined')
}

export async function setReceivesNotifications(adminId: string, on: boolean) {
  return run(async () => {
    const a = await requireAdmin()
    // Anyone may change their own; owners may change anyone's.
    if (adminId !== a.id) await requireAdmin('team.manage')
    const db = await getDb()
    await db.update(adminUsers).set({ receivesNotifications: on }).where(eq(adminUsers.id, adminId))
    refresh()
    revalidatePath('/admin/account')
    return null
  }, on ? 'Email notifications on' : 'Email notifications off')
}

export async function updateMyName(name: string) {
  return run(async () => {
    const a = await requireAdmin()
    const n = str(name, 120)
    if (!n) throw new UserError('Enter your name.')
    const db = await getDb()
    await db.update(adminUsers).set({ name: n }).where(eq(adminUsers.id, a.id))
    revalidatePath('/admin', 'layout')
    return null
  }, 'Name updated')
}
