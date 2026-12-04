import 'server-only'
import { after } from 'next/server'
import { and, asc, eq, inArray, isNotNull, lte } from 'drizzle-orm'
import { getDb } from '../db'
import { adminUsers, emailOutbox, emailTemplates } from '../db/schema'
import { emailConfig, emailConfigured } from '../env'
import { getSetting } from '../settings'
import { TEMPLATE_BY_KEY } from './templates'
import { fillTemplate, toHtml, toText } from './render'

type Vars = Record<string, string | number | null | undefined>

export type QueueEmailInput = {
  templateKey: string
  to: string
  toName?: string | null
  vars: Vars
  candidateId?: string | null
  sendAfter?: Date
  ics?: { content: string; method: 'REQUEST' | 'CANCEL' } | null
  /** Send even if the template is switched off (used for test sends). */
  force?: boolean
}

async function loadTemplate(key: string) {
  const db = await getDb()
  const [row] = await db.select().from(emailTemplates).where(eq(emailTemplates.key, key))
  const def = TEMPLATE_BY_KEY[key]
  if (!def) throw new Error(`Unknown email template: ${key}`)
  return {
    subject: row?.subject ?? def.subject,
    body: row?.body ?? def.body,
    enabled: row?.enabled ?? def.enabledByDefault ?? true,
  }
}

export async function renderTemplate(key: string, vars: Vars) {
  const t = await loadTemplate(key)
  const subject = fillTemplate(t.subject, vars).replace(/\s+/g, ' ').trim()
  const body = fillTemplate(t.body, vars)
  return { subject, text: toText(body), html: toHtml(body, { preheader: subject }), enabled: t.enabled }
}

/** Queues an email. Returns null when the template is switched off. */
export async function queueEmail(input: QueueEmailInput): Promise<string | null> {
  const rendered = await renderTemplate(input.templateKey, input.vars)
  if (!rendered.enabled && !input.force) return null
  const db = await getDb()
  const [row] = await db
    .insert(emailOutbox)
    .values({
      templateKey: input.templateKey,
      toEmail: input.to,
      toName: input.toName ?? null,
      subject: rendered.subject,
      bodyText: rendered.text,
      bodyHtml: rendered.html,
      ics: input.ics?.content ?? null,
      icsMethod: input.ics?.method ?? null,
      candidateId: input.candidateId ?? null,
      sendAfter: input.sendAfter ?? new Date(),
    })
    .returning({ id: emailOutbox.id })
  kickOutbox()
  return row.id
}

/** Admin recipients: active team members who receive notifications, plus any extra addresses in Settings. */
export async function adminRecipients(): Promise<{ email: string; name: string; id?: string }[]> {
  const db = await getDb()
  const admins = await db
    .select()
    .from(adminUsers)
    .where(and(eq(adminUsers.isActive, true), eq(adminUsers.receivesNotifications, true), isNotNull(adminUsers.passwordHash)))
  const list: { email: string; name: string; id?: string }[] = admins.map((a) => ({ email: a.email, name: a.name, id: a.id }))
  const extra = String((await getSetting('extra_admin_notification_emails')) || '')
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))
  for (const e of extra) if (!list.some((l) => l.email === e)) list.push({ email: e, name: '' })
  return list
}

export async function queueAdminEmail(templateKey: string, vars: Vars, opts: { candidateId?: string; ics?: QueueEmailInput['ics'] } = {}) {
  for (const r of await adminRecipients()) {
    await queueEmail({ templateKey, to: r.email, toName: r.name, vars: { ...vars, admin_name: r.name }, candidateId: opts.candidateId, ics: opts.ics })
  }
}

/** Process due emails soon after the current request, or right away outside a request. */
export function kickOutbox() {
  try {
    after(() => processOutbox().catch((e) => console.error('[email] outbox error', e)))
  } catch {
    void processOutbox().catch((e) => console.error('[email] outbox error', e))
  }
}

let processing = false

export async function processOutbox(limit = 25) {
  if (processing) return
  processing = true
  try {
    const db = await getDb()
    const due = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.status, 'queued'), lte(emailOutbox.sendAfter, new Date())))
      .orderBy(asc(emailOutbox.createdAt))
      .limit(limit)
    for (const mail of due) {
      await deliver(mail)
    }
  } finally {
    processing = false
  }
}

type OutboxRow = typeof emailOutbox.$inferSelect

async function deliver(mail: OutboxRow) {
  const db = await getDb()
  const cfg = emailConfig()
  const configured = emailConfigured()
  if (!configured.ok) {
    await db
      .update(emailOutbox)
      .set({ status: 'not_configured', provider: 'none', error: `Not sent: ${configured.reason}. Configure an email provider, then resend from Admin → Emails.` })
      .where(eq(emailOutbox.id, mail.id))
    return
  }
  try {
    const id = await sendWithProvider(mail)
    await db
      .update(emailOutbox)
      .set({ status: 'sent', provider: cfg.provider, providerMessageId: id, sentAt: new Date(), error: null, attempts: mail.attempts + 1 })
      .where(eq(emailOutbox.id, mail.id))
  } catch (err) {
    const attempts = mail.attempts + 1
    const message = err instanceof Error ? err.message : String(err)
    await db
      .update(emailOutbox)
      .set({
        status: attempts >= 5 ? 'failed' : 'queued',
        attempts,
        error: message.slice(0, 1000),
        provider: cfg.provider,
        sendAfter: new Date(Date.now() + attempts * 5 * 60_000),
      })
      .where(eq(emailOutbox.id, mail.id))
  }
}

async function sendWithProvider(mail: OutboxRow): Promise<string | null> {
  const cfg = emailConfig()
  const to = mail.toName ? `${mail.toName.replace(/[<>"]/g, '')} <${mail.toEmail}>` : mail.toEmail
  const icsB64 = mail.ics ? Buffer.from(mail.ics).toString('base64') : null
  const icsType = `text/calendar; charset=utf-8; method=${mail.icsMethod || 'REQUEST'}`

  if (cfg.provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: cfg.from,
        to: [to],
        subject: mail.subject,
        html: mail.bodyHtml,
        text: mail.bodyText,
        reply_to: cfg.replyTo,
        attachments: icsB64 ? [{ filename: 'invite.ics', content: icsB64, content_type: icsType }] : undefined,
      }),
    })
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string }
    if (!res.ok) throw new Error(`Resend ${res.status}: ${data.message || 'request failed'}`)
    return data.id ?? null
  }

  if (cfg.provider === 'postmark') {
    const res = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        'X-Postmark-Server-Token': cfg.postmarkToken!,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        From: cfg.from,
        To: to,
        Subject: mail.subject,
        HtmlBody: mail.bodyHtml,
        TextBody: mail.bodyText,
        ReplyTo: cfg.replyTo,
        MessageStream: 'outbound',
        Attachments: icsB64 ? [{ Name: 'invite.ics', Content: icsB64, ContentType: icsType }] : undefined,
      }),
    })
    const data = (await res.json().catch(() => ({}))) as { MessageID?: string; Message?: string }
    if (!res.ok) throw new Error(`Postmark ${res.status}: ${data.Message || 'request failed'}`)
    return data.MessageID ?? null
  }

  if (cfg.provider === 'smtp') {
    const nodemailer = await import('nodemailer')
    const transport = nodemailer.createTransport(cfg.smtpUrl!)
    const info = await transport.sendMail({
      from: cfg.from,
      to,
      subject: mail.subject,
      html: mail.bodyHtml,
      text: mail.bodyText,
      replyTo: cfg.replyTo,
      icalEvent: mail.ics ? { method: (mail.icsMethod || 'REQUEST').toLowerCase(), content: mail.ics, filename: 'invite.ics' } : undefined,
    })
    return info.messageId ?? null
  }

  throw new Error('No email provider configured')
}

/** Cancels queued emails (e.g. a delayed rejection when the candidate is moved back). */
export async function cancelQueuedEmails(candidateId: string, templateKeys: string[]) {
  const db = await getDb()
  await db
    .update(emailOutbox)
    .set({ status: 'cancelled' })
    .where(and(eq(emailOutbox.candidateId, candidateId), eq(emailOutbox.status, 'queued'), inArray(emailOutbox.templateKey, templateKeys)))
}

/** Re-queues emails that were not sent (e.g. after configuring a provider). */
export async function requeueEmails(ids: string[]) {
  if (!ids.length) return
  const db = await getDb()
  await db
    .update(emailOutbox)
    .set({ status: 'queued', sendAfter: new Date(), attempts: 0, error: null })
    .where(and(inArray(emailOutbox.id, ids), inArray(emailOutbox.status, ['not_configured', 'failed', 'cancelled'])))
  kickOutbox()
}
