import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

/**
 * Central access to environment configuration. Nothing secret is hardcoded:
 * every credential comes from the environment (see .env.example).
 */

export const isProd = process.env.NODE_ENV === 'production'

// Runtime data folder (database, uploads). Not part of the build output.
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), 'data'))

export function appUrl(): string {
  const raw = process.env.APP_URL || 'http://localhost:3000'
  return raw.replace(/\/+$/, '')
}

export function isHttps(): boolean {
  return appUrl().startsWith('https://')
}

let cachedSecret: string | null = null

/**
 * Secret used to sign file links and tokens. Required in production.
 * In development a random secret is generated once and stored in the data folder.
 */
export function appSecret(): string {
  if (cachedSecret) return cachedSecret
  const fromEnv = process.env.APP_SECRET
  if (fromEnv && fromEnv.length >= 32) {
    cachedSecret = fromEnv
    return fromEnv
  }
  if (isProd) {
    throw new Error('APP_SECRET must be set (at least 32 characters) in production.')
  }
  const file = path.join(DATA_DIR, '.dev-secret')
  try {
    cachedSecret = fs.readFileSync(file, 'utf8').trim()
  } catch {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    cachedSecret = crypto.randomBytes(48).toString('hex')
    fs.writeFileSync(file, cachedSecret, { mode: 0o600 })
  }
  return cachedSecret!
}

export const BUSINESS_TIMEZONE = process.env.BUSINESS_TIMEZONE || 'America/Toronto'

export type EmailProvider = 'resend' | 'postmark' | 'smtp' | 'none'
export function emailConfig() {
  const provider = (process.env.EMAIL_PROVIDER || 'none').toLowerCase() as EmailProvider
  return {
    provider,
    from: process.env.EMAIL_FROM || 'Cleanse Co Careers <careers@example.com>',
    replyTo: process.env.EMAIL_REPLY_TO || undefined,
    resendKey: process.env.RESEND_API_KEY,
    postmarkToken: process.env.POSTMARK_SERVER_TOKEN,
    smtpUrl: process.env.SMTP_URL,
  }
}

export function emailConfigured(): { ok: boolean; reason?: string } {
  const c = emailConfig()
  if (c.provider === 'resend') return c.resendKey ? { ok: true } : { ok: false, reason: 'RESEND_API_KEY is missing' }
  if (c.provider === 'postmark')
    return c.postmarkToken ? { ok: true } : { ok: false, reason: 'POSTMARK_SERVER_TOKEN is missing' }
  if (c.provider === 'smtp') return c.smtpUrl ? { ok: true } : { ok: false, reason: 'SMTP_URL is missing' }
  return { ok: false, reason: 'EMAIL_PROVIDER is not set' }
}

export function storageConfig() {
  const driver = (process.env.STORAGE_DRIVER || 'local').toLowerCase() as 'local' | 's3' | 'replit'
  return {
    driver,
    // Replit App Storage: the bucket ID shown in Tools → App Storage. Found automatically on Replit when left empty.
    replitBucket: process.env.REPLIT_BUCKET_ID || process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID || '',
    localDir: path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || path.join(DATA_DIR, 'uploads')),
    s3: {
      bucket: process.env.S3_BUCKET || '',
      region: process.env.S3_REGION || 'auto',
      endpoint: process.env.S3_ENDPOINT || undefined,
      accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    },
  }
}

export function zoomConfig() {
  return {
    accountId: process.env.ZOOM_ACCOUNT_ID || '',
    clientId: process.env.ZOOM_CLIENT_ID || '',
    clientSecret: process.env.ZOOM_CLIENT_SECRET || '',
    userId: process.env.ZOOM_USER_ID || 'me',
  }
}

export function googleCalendarConfig() {
  return {
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
    privateKey: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    impersonate: process.env.GOOGLE_CALENDAR_IMPERSONATE || '',
    calendarId: process.env.GOOGLE_CALENDAR_ID || 'primary',
  }
}

export function transcriptionConfig() {
  const provider = (process.env.TRANSCRIPTION_PROVIDER || 'none').toLowerCase() as 'openai' | 'deepgram' | 'none'
  return {
    provider,
    openaiKey: process.env.OPENAI_API_KEY || '',
    openaiBaseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    openaiModel: process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1',
    deepgramKey: process.env.DEEPGRAM_API_KEY || '',
  }
}

export function cronSecret(): string | undefined {
  return process.env.CRON_SECRET || undefined
}

export function setupToken(): string | undefined {
  return process.env.SETUP_TOKEN || undefined
}

/**
 * Built-in first-run key, so the first Owner can be created without setting SETUP_TOKEN on the host.
 * Only its SHA-256 is here; the key itself was given to the owner privately, inside the setup link
 * (/careers/admin/setup?key=...). It does nothing once an Owner exists: the setup page closes for good.
 */
const BUILT_IN_SETUP_KEY_SHA256 = '5d0a537d6ff0e50496a7c528e3ac6109f045e93634b3ba18973e3927632e3e2f'

export function builtInSetupKeyOk(key: string | undefined): boolean {
  if (!key || key.length > 200) return false
  const h = crypto.createHash('sha256').update(key).digest()
  return crypto.timingSafeEqual(h, Buffer.from(BUILT_IN_SETUP_KEY_SHA256, 'hex'))
}
