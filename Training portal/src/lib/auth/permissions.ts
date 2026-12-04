/**
 * Roles from the requirements document:
 *   Owner    — everything.
 *   Reviewer — can view, score and comment, but can't delete or change settings.
 *
 * Moving candidates between stages isn't listed for reviewers, so it is owner-only by default.
 * Owners can allow it with the "Reviewers can move candidates" setting.
 */

export type Permission =
  | 'candidates.view'
  | 'candidates.move'
  | 'candidates.bulk_reject'
  | 'candidates.delete'
  | 'candidates.edit_deadline'
  | 'notes.write'
  | 'ratings.write'
  | 'scores.write'
  | 'interviews.notes'
  | 'interviews.manage'
  | 'availability.manage'
  | 'content.manage'
  | 'emails.manage'
  | 'settings.manage'
  | 'team.manage'

const REVIEWER: Permission[] = [
  'candidates.view',
  'notes.write',
  'ratings.write',
  'scores.write',
  'interviews.notes',
]

const REVIEWER_IF_MOVE_ALLOWED: Permission[] = ['candidates.move', 'candidates.bulk_reject', 'interviews.manage']

export function can(
  admin: { role: 'owner' | 'reviewer' } | null | undefined,
  permission: Permission,
  opts: { reviewersCanMove?: boolean } = {},
): boolean {
  if (!admin) return false
  if (admin.role === 'owner') return true
  if (REVIEWER.includes(permission)) return true
  if (opts.reviewersCanMove && REVIEWER_IF_MOVE_ALLOWED.includes(permission)) return true
  return false
}

export const ROLE_LABELS = {
  owner: 'Owner',
  reviewer: 'Reviewer',
} as const

export const ROLE_DESCRIPTIONS = {
  owner: 'Everything, including settings, content, team and deleting candidates.',
  reviewer: "Can view candidates, score roleplays, rate stages and add notes. Can't delete or change settings.",
} as const
