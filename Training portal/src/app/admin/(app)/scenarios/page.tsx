import { asc, count, eq } from 'drizzle-orm'
import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { media, roleplayResponses, scenarios } from '@/lib/db/schema'
import { mediaUrl } from '@/lib/media'
import { PageHeader } from '@/components/ui'
import { ScenarioList } from './scenario-list'

export const metadata = { title: 'Roleplay scenarios' }

export default async function ScenariosPage() {
  const admin = await requireAdminPage('candidates.view')
  const canEdit = await adminCan(admin, 'content.manage')
  const db = await getDb()
  const [rows, answers] = await Promise.all([
    db.select({ s: scenarios, f: media }).from(scenarios).leftJoin(media, eq(media.id, scenarios.attachmentMediaId)).orderBy(asc(scenarios.position), asc(scenarios.createdAt)),
    db.select({ id: roleplayResponses.scenarioId, n: count() }).from(roleplayResponses).groupBy(roleplayResponses.scenarioId),
  ])
  const answered = new Map(answers.map((a) => [a.id, Number(a.n)]))
  return (
    <div>
      <PageHeader
        title="Roleplay scenarios"
        description="After training, candidates answer every active scenario: by recording themselves (video or voice) or in writing. Reviewers then score each answer."
      />
      <ScenarioList
        canEdit={canEdit}
        rows={rows.map(({ s, f }) => ({
          id: s.id,
          title: s.title,
          prompt: s.prompt,
          responseType: s.responseType,
          maxDurationSec: s.maxDurationSec,
          isActive: s.isActive,
          attachment: f ? { id: f.id, name: f.originalFilename, kind: f.kind, url: mediaUrl(f.id) } : null,
          answers: answered.get(s.id) ?? 0,
        }))}
      />
    </div>
  )
}
