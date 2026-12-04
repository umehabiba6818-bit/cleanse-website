import { notFound } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { emailTemplates } from '@/lib/db/schema'
import { TEMPLATE_BY_KEY } from '@/lib/email/templates'
import { PageHeader } from '@/components/ui'
import { TemplateEditor } from './template-editor'

export async function generateMetadata(props: { params: Promise<{ key: string }> }) {
  const { key } = await props.params
  return { title: TEMPLATE_BY_KEY[key]?.name ?? 'Email' }
}

export default async function TemplatePage(props: { params: Promise<{ key: string }> }) {
  const admin = await requireAdminPage('candidates.view')
  const canEdit = await adminCan(admin, 'emails.manage')
  const { key } = await props.params
  const def = TEMPLATE_BY_KEY[key]
  if (!def) notFound()
  const db = await getDb()
  const [row] = await db.select().from(emailTemplates).where(eq(emailTemplates.key, key))
  return (
    <div>
      <PageHeader back={{ href: '/admin/emails', label: 'Emails' }} eyebrow={def.audience === 'candidate' ? 'Email to candidates' : 'Email to your team'} title={def.name} description={`Sent when: ${def.trigger}.`} />
      <TemplateEditor
        templateKey={key}
        initial={{ subject: row?.subject ?? def.subject, body: row?.body ?? def.body, enabled: row?.enabled ?? def.enabledByDefault ?? true }}
        isDefault={!row || (row.subject === def.subject && row.body === def.body)}
        variables={def.variables}
        canEdit={canEdit}
        myEmail={admin.email}
      />
    </div>
  )
}
