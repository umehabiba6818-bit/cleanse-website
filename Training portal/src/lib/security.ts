import 'server-only'
import crypto from 'node:crypto'
import { appSecret } from './env'
import { withBase } from './base-path'

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url')
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

export function hmac(value: string): string {
  return crypto.createHmac('sha256', appSecret()).update(value).digest('base64url')
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return crypto.timingSafeEqual(ab, bb)
}

/* Passwords: scrypt with a per-password salt. Format: scrypt$N$r$p$salt$hash */
const N = 16384
const R = 8
const P = 1
const KEYLEN = 64

function scrypt(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, KEYLEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    )
  })
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16)
  const key = await scrypt(password, salt, N, R, P)
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$')
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) {
    // Spend comparable time so missing accounts can't be detected by timing.
    await scrypt(password, crypto.randomBytes(16), N, R, P)
    return false
  }
  const [alg, n, r, p, saltB64, hashB64] = stored.split('$')
  if (alg !== 'scrypt') return false
  const key = await scrypt(password, Buffer.from(saltB64, 'base64'), Number(n), Number(r), Number(p))
  const expected = Buffer.from(hashB64, 'base64')
  return key.length === expected.length && crypto.timingSafeEqual(key, expected)
}

export function passwordProblem(password: string): string | null {
  if (password.length < 10) return 'Use at least 10 characters.'
  if (password.length > 200) return 'That password is too long.'
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Use a mix of letters and numbers.'
  return null
}

/** Signed, expiring URL parameters for private files. */
export function signMediaUrl(mediaId: string, ttlSeconds = 2 * 60 * 60, extra = ''): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds
  const sig = hmac(`media:${mediaId}:${exp}:${extra}`)
  const params = new URLSearchParams({ exp: String(exp), sig })
  if (extra) params.set('d', extra)
  return withBase(`/api/media/${mediaId}?${params.toString()}`)
}

export function verifyMediaSignature(mediaId: string, exp: string | null, sig: string | null, extra: string | null) {
  if (!exp || !sig) return false
  const expNum = Number(exp)
  if (!Number.isFinite(expNum) || expNum < Date.now() / 1000) return false
  return safeEqual(hmac(`media:${mediaId}:${expNum}:${extra || ''}`), sig)
}
