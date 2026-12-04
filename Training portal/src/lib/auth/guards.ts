import 'server-only'
import { redirect } from 'next/navigation'
import { can, type Permission } from './permissions'
import { currentAdmin, currentCandidate } from './session'
import { getSetting } from '../settings'

/** For pages: redirect to the candidate login when not signed in. */
export async function requireCandidatePage() {
  const c = await currentCandidate()
  if (!c) redirect('/login')
  return c
}

/** For pages: redirect to the admin login, or show the no-access page. */
export async function requireAdminPage(permission?: Permission) {
  const a = await currentAdmin()
  if (!a) redirect('/admin/login')
  if (permission && !(await adminCan(a, permission))) redirect('/admin/no-access')
  return a
}

export class AuthError extends Error {
  constructor(message = 'You need to sign in again.') {
    super(message)
  }
}

/** For actions and route handlers: throw instead of redirecting. */
export async function requireCandidate() {
  const c = await currentCandidate()
  if (!c) throw new AuthError()
  return c
}

export async function requireAdmin(permission?: Permission) {
  const a = await currentAdmin()
  if (!a) throw new AuthError()
  if (permission && !(await adminCan(a, permission))) {
    throw new AuthError("Your role doesn't allow this action.")
  }
  return a
}

export async function adminCan(admin: { role: 'owner' | 'reviewer' }, permission: Permission) {
  if (admin.role === 'owner') return true
  const reviewersCanMove = await getSetting('reviewers_can_move_stages')
  return can(admin, permission, { reviewersCanMove })
}

export async function adminPermissions(admin: { role: 'owner' | 'reviewer' }) {
  const all: Permission[] = [
    'candidates.view',
    'candidates.move',
    'candidates.bulk_reject',
    'candidates.delete',
    'candidates.edit_deadline',
    'notes.write',
    'ratings.write',
    'scores.write',
    'interviews.notes',
    'interviews.manage',
    'availability.manage',
    'content.manage',
    'emails.manage',
    'settings.manage',
    'team.manage',
  ]
  const reviewersCanMove = await getSetting('reviewers_can_move_stages')
  return Object.fromEntries(all.map((p) => [p, can(admin, p, { reviewersCanMove })])) as Record<Permission, boolean>
}
