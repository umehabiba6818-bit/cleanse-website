'use server'

import { revalidatePath } from 'next/cache'
import { eq, inArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { emailOutbox, emailTemplates } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth/guards'
import { run, str, UserError } from '@/lib/action'
import { audit } from '@/lib/audit'
import { TEMPLATE_BY_KEY } from '@/lib/email/templates'
import { fillTemplate, toHtml } from '@/lib/email/render'
import { queueEmail, requeueEmails } from '@/lib/email/send'
import { sampleVars } from '@/lib/email/samples'

export async function saveTemplate(key: string, input: { subject: string; body: string; enabled: boolean }) {
  return run(async () => {
    const a = await requireAdmin('emails.manage')
    const def = TEMPLATE_BY_KEY[key]
    if (!def) throw new UserError('Unknown template.')
    const subject = str(input.subject, 300)
    const body = str(input.body, 20000)
    if (!subject) throw new UserError('The subject can’t be empty.')
    if (!body) throw new UserError('The message can’t be empty.')
    const db = await getDb()
    await db
      .insert(emailTemplates)
      .values({ key, subject, body, enabled: !!input.enabled, updatedByAdminId: a.id })
      .onConflictDoUpdate({ target: emailTemplates.key, set: { subject, body, enabled: !!input.enabled, updatedByAdminId: a.id, updatedAt: new Date() } })
    await audit({ id: a.id, name: a.name }, 'email_template.updated', 'email_template', key)
    revalidatePath('/admin/emails', 'layout')
    return null
  }, 'Template saved')
}

export async function resetTemplate(key: string) {
  return run(async () => {
    const a = await requireAdmin('emails.manage')
    const def = TEMPLATE_BY_KEY[key]
    if (!def) throw new UserError('Unknown template.')
    const db = await getDb()
    await db
      .update(emailTemplates)
      .set({ subject: def.subject, body: def.body, enabled: def.enabledByDefault ?? true, updatedByAdminId: a.id, updatedAt: new Date() })
      .where(eq(emailTemplates.key, key))
    await audit({ id: a.id, name: a.name }, 'email_template.reset', 'email_template', key)
    revalidatePath('/admin/emails', 'layout')
    return { subject: def.subject, body: def.body, enabled: def.enabledByDefault ?? true }
  }, 'Template reset to the default')
}

/** Renders a draft with sample values, for the live preview. */
export async function previewTemplate(key: string, subject: string, body: string) {
  return run(async () => {
    await requireAdmin('candidates.view')
    const vars = sampleVars(key)
    return { subject: fillTemplate(str(subject, 300), vars), html: toHtml(fillTemplate(str(body, 20000), vars), { preheader: '' }) }
  })
}

export async function sendTestEmail(key: string) {
  return run(async () => {
    const a = await requireAdmin('emails.manage')
    if (!TEMPLATE_BY_KEY[key]) throw new UserError('Unknown template.')
    // Sent even when the template is switched off, so it can be checked before enabling.
    await queueEmail({ templateKey: key, to: a.email, toName: a.name, vars: sampleVars(key), force: true })
    revalidatePath('/admin/emails', 'layout')
    return null
  }, 'Test email queued. Check the Outbox tab for its status.')
}

export async function resendEmails(ids: string[]) {
  return run(async () => {
    const a = await requireAdmin('emails.manage')
    const db = await getDb()
    const rows = await db.select({ id: emailOutbox.id }).from(emailOutbox).where(inArray(emailOutbox.id, ids.slice(0, 500)))
    await requeueEmails(rows.map((r) => r.id))
    await audit({ id: a.id, name: a.name }, 'email.requeued', 'email', undefined, { count: rows.length })
    revalidatePath('/admin/emails', 'layout')
    return { count: rows.length }
  }, 'Queued again')
}
