'use server'

import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { getDb } from '../db'
import { adminNotifications, adminUsers, candidates } from '../db/schema'
import { createSession, destroyAllSessionsFor, destroySession, clientIp } from './session'
import { consumeAuthToken, createAuthToken, peekAuthToken } from './tokens'
import { hashPassword, passwordProblem, safeEqual, verifyPassword } from '../security'
import { rateLimit } from '../ratelimit'
import { queueEmail } from '../email/send'
import { appUrl, builtInSetupKeyOk, setupToken } from '../env'
import { firstName } from '../format'
import { audit } from '../audit'
import { emailSchema } from '../validation'

export type FormState = { error?: string; success?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } | null

function str(fd: FormData, key: string) {
  const v = fd.get(key)
  return typeof v === 'string' ? v.trim() : ''
}

function safeNext(next: string, fallback: string) {
  return next.startsWith('/') && !next.startsWith('//') ? next : fallback
}

async function candidateLoginImpl(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, 'email').toLowerCase()
  const password = (fd.get('password') as string) || ''
  if (!email || !password) return { error: 'Enter your email and password.' }
  const ip = await clientIp()
  if (!(await rateLimit(`login:c:${ip}:${email}`, 10, 900))) return { error: 'Too many attempts. Please wait 15 minutes and try again.' }
  const db = await getDb()
  const [c] = await db.select().from(candidates).where(eq(candidates.email, email))
  const ok = await verifyPassword(password, c?.passwordHash)
  if (!c || !ok) {
    if (c && !c.passwordHash) return { error: "You haven't set a password yet. Use the link in your confirmation email, or click \"Forgot password\"." }
    return { error: "That email and password don't match." }
  }
  await createSession('candidate', c.id)
  await db.update(candidates).set({ lastLoginAt: new Date() }).where(eq(candidates.id, c.id))
  redirect(safeNext(str(fd, 'next'), '/portal'))
}

async function adminLoginImpl(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, 'email').toLowerCase()
  const password = (fd.get('password') as string) || ''
  if (!email || !password) return { error: 'Enter your email and password.' }
  const ip = await clientIp()
  if (!(await rateLimit(`login:a:${ip}:${email}`, 8, 900))) return { error: 'Too many attempts. Please wait 15 minutes and try again.' }
  const db = await getDb()
  const [a] = await db.select().from(adminUsers).where(eq(adminUsers.email, email))
  const ok = await verifyPassword(password, a?.passwordHash)
  if (!a || !ok) return { error: "That email and password don't match." }
  // Only said once the password is right, so it reveals nothing about who has signed up.
  if (!a.isActive && a.requestedAt) return { error: 'Your request to join is waiting for an owner to approve it. Try again once they have.' }
  if (!a.isActive) return { error: "That email and password don't match." }
  await createSession('admin', a.id)
  await db.update(adminUsers).set({ lastLoginAt: new Date() }).where(eq(adminUsers.id, a.id))
  redirect(safeNext(str(fd, 'next'), '/admin'))
}

async function requestPasswordResetImpl(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, 'email').toLowerCase()
  const audience = str(fd, 'audience') === 'admin' ? 'admin' : 'candidate'
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'Enter a valid email address.' }
  const ip = await clientIp()
  const generic = { success: "If there's an account with that email, we've sent a link to reset your password. It expires in 1 hour." }
  if (!(await rateLimit(`reset:${ip}`, 5, 900))) return generic
  const db = await getDb()
  if (audience === 'candidate') {
    const [c] = await db.select().from(candidates).where(eq(candidates.email, email))
    if (c) {
      const token = await createAuthToken('candidate', c.id, 'reset_password', 1)
      await queueEmail({
        templateKey: 'password_reset',
        to: c.email,
        toName: c.fullName,
        candidateId: c.id,
        vars: { first_name: firstName(c.fullName), reset_link: `${appUrl()}/set-password/${token}` },
      })
    }
  } else {
    const [a] = await db.select().from(adminUsers).where(eq(adminUsers.email, email))
    if (a && a.isActive) {
      const token = await createAuthToken('admin', a.id, 'reset_password', 1)
      await queueEmail({
        templateKey: 'password_reset',
        to: a.email,
        toName: a.name,
        vars: { first_name: firstName(a.name), reset_link: `${appUrl()}/set-password/${token}` },
      })
    }
  }
  return generic
}

export async function setPasswordWithToken(_prev: FormState, fd: FormData): Promise<FormState> {
  const token = str(fd, 'token')
  const password = (fd.get('password') as string) || ''
  const confirm = (fd.get('confirm') as string) || ''
  const problem = passwordProblem(password)
  if (problem) return { fieldErrors: { password: problem } }
  if (password !== confirm) return { fieldErrors: { confirm: "Passwords don't match." } }
  const peek = await peekAuthToken(token)
  if (!peek) return { error: 'This link has expired or was already used. Request a new one with "Forgot password".' }
  const row = await consumeAuthToken(token)
  if (!row) return { error: 'This link has expired or was already used.' }
  const db = await getDb()
  const hash = await hashPassword(password)
  if (row.subjectType === 'candidate') {
    await db.update(candidates).set({ passwordHash: hash, updatedAt: new Date() }).where(eq(candidates.id, row.subjectId))
    await destroyAllSessionsFor('candidate', row.subjectId)
    await createSession('candidate', row.subjectId)
    redirect('/portal?welcome=1')
  }
  await db.update(adminUsers).set({ passwordHash: hash }).where(eq(adminUsers.id, row.subjectId))
  await destroyAllSessionsFor('admin', row.subjectId)
  await createSession('admin', row.subjectId)
  redirect('/admin')
}

export async function changePassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const audience = str(fd, 'audience') === 'admin' ? 'admin' : 'candidate'
  const current = (fd.get('current') as string) || ''
  const password = (fd.get('password') as string) || ''
  const problem = passwordProblem(password)
  if (problem) return { fieldErrors: { password: problem } }
  const db = await getDb()
  const { currentAdmin, currentCandidate } = await import('./session')
  if (audience === 'candidate') {
    const c = await currentCandidate()
    if (!c) return { error: 'Please sign in again.' }
    if (!(await verifyPassword(current, c.passwordHash))) return { fieldErrors: { current: 'Your current password is incorrect.' } }
    await db.update(candidates).set({ passwordHash: await hashPassword(password) }).where(eq(candidates.id, c.id))
  } else {
    const a = await currentAdmin()
    if (!a) return { error: 'Please sign in again.' }
    if (!(await verifyPassword(current, a.passwordHash))) return { fieldErrors: { current: 'Your current password is incorrect.' } }
    await db.update(adminUsers).set({ passwordHash: await hashPassword(password) }).where(eq(adminUsers.id, a.id))
  }
  return { success: 'Your password has been changed.' }
}

export async function logout(fd: FormData) {
  const audience = fd.get('audience') === 'admin' ? 'admin' : 'candidate'
  await destroySession(audience)
  redirect(audience === 'admin' ? '/admin/login' : '/login')
}

/** First-run: creates the first Owner. Needs the built-in setup link's key, or SETUP_TOKEN from the server's environment. */
async function setupOwnerImpl(_prev: FormState, fd: FormData): Promise<FormState> {
  const expected = setupToken()
  const db = await getDb()
  const count = await db.$count(adminUsers)
  if (count > 0) return { error: 'Setup is already complete. Sign in instead.' }
  const ip = await clientIp()
  if (!(await rateLimit(`setup:${ip}`, 10, 900))) return { error: 'Too many attempts. Please wait and try again.' }
  // Ignore spaces and quote marks picked up when copying the token from a file or a message.
  const given = str(fd, 'setupToken').replace(/[\s`'"“”‘’]/g, '')
  if (!builtInSetupKeyOk(given) && !expected) return { error: 'This setup link isn’t valid. Open the exact link you were given.' }
  if (!builtInSetupKeyOk(given) && !safeEqual(given, (expected ?? '').trim())) return { fieldErrors: { setupToken: "That setup token doesn't match. Copy the SETUP_TOKEN value from the .env.local file and paste it here." } }
  const name = str(fd, 'name')
  const email = str(fd, 'email').toLowerCase()
  const password = (fd.get('password') as string) || ''
  if (name.length < 2) return { fieldErrors: { name: 'Enter your name.' } }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { fieldErrors: { email: 'Enter a valid email.' } }
  const problem = passwordProblem(password)
  if (problem) return { fieldErrors: { password: problem } }
  const [a] = await db
    .insert(adminUsers)
    .values({ name, email, role: 'owner', passwordHash: await hashPassword(password) })
    .returning()
  await audit({ id: a.id, name: a.name }, 'team.owner_created', 'admin', a.id)
  await createSession('admin', a.id)
  redirect('/admin')
}

/**
 * The team sign-up page. It makes an account with no access; an Owner approves it (and picks the role) or declines
 * it on the Team page. Open only once the portal has an Owner, so nobody can sign up ahead of the first-run setup.
 */
async function requestTeamAccessImpl(_prev: FormState, fd: FormData): Promise<FormState> {
  const db = await getDb()
  const owners = await db.select({ id: adminUsers.id }).from(adminUsers).where(and(eq(adminUsers.role, 'owner'), eq(adminUsers.isActive, true)))
  if (!owners.length) return { error: "The hiring portal isn't set up yet." }
  const ip = await clientIp()
  if (!(await rateLimit(`signup:a:${ip}`, 10, 3600))) return { error: 'Too many attempts. Please wait an hour and try again.' }
  const name = str(fd, 'name').slice(0, 120)
  const parsed = emailSchema.safeParse(str(fd, 'email'))
  const password = (fd.get('password') as string) || ''
  const confirm = (fd.get('confirm') as string) || ''
  if (name.length < 2) return { fieldErrors: { name: 'Enter your name.' } }
  if (!parsed.success) return { fieldErrors: { email: 'Enter a valid email.' } }
  const problem = passwordProblem(password)
  if (problem) return { fieldErrors: { password: problem } }
  if (password !== confirm) return { fieldErrors: { confirm: "Passwords don't match." } }
  const sent = { success: 'Request sent. An owner will review it. Once they approve it, sign in with this email and password.' }
  // Same answer when the email already has an account, so the page can't be used to find out who works here.
  const [exists] = await db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.email, parsed.data))
  if (exists) return sent
  const [a] = await db
    .insert(adminUsers)
    .values({ name, email: parsed.data, role: 'reviewer', passwordHash: await hashPassword(password), isActive: false, requestedAt: new Date() })
    .returning()
  await audit(null, 'team.access_requested', 'admin', a.id)
  await db.insert(adminNotifications).values(owners.map((o) => ({ adminId: o.id, title: `${name} asked to join the hiring team`, body: parsed.data, link: '/admin/team' })))
  return sent
}

/*
 * React resets a form after its action runs. On an error, send back the non-secret fields the
 * person typed (never passwords or tokens) so the form can show them again.
 */
function keep(state: FormState, fd: FormData, keys: string[]): FormState {
  if (!state || state.success) return state
  return { ...state, values: Object.fromEntries(keys.map((k) => [k, str(fd, k)])) }
}

export async function candidateLogin(prev: FormState, fd: FormData): Promise<FormState> {
  return keep(await candidateLoginImpl(prev, fd), fd, ['email'])
}

export async function adminLogin(prev: FormState, fd: FormData): Promise<FormState> {
  return keep(await adminLoginImpl(prev, fd), fd, ['email'])
}

export async function requestPasswordReset(prev: FormState, fd: FormData): Promise<FormState> {
  return keep(await requestPasswordResetImpl(prev, fd), fd, ['email'])
}

/** First-run: creates the first Owner. Needs SETUP_TOKEN from the server's environment. */
export async function setupOwner(prev: FormState, fd: FormData): Promise<FormState> {
  return keep(await setupOwnerImpl(prev, fd), fd, ['name', 'email'])
}

export async function requestTeamAccess(prev: FormState, fd: FormData): Promise<FormState> {
  return keep(await requestTeamAccessImpl(prev, fd), fd, ['name', 'email'])
}
