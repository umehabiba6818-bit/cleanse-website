import Link from 'next/link'
import { asc, count, eq, isNotNull } from 'drizzle-orm'
import { BarChart3, GraduationCap } from 'lucide-react'
import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { media, moduleAttachments, moduleProgress, modules, questions } from '@/lib/db/schema'
import { getSettings } from '@/lib/settings'
import { EmptyState, LinkButton, PageHeader } from '@/components/ui'
import { ModuleList, type ModuleRowView } from './module-list'

export const metadata = { title: 'Training modules' }

export default async function TrainingAdmin() {
  const admin = await requireAdminPage('candidates.view')
  const canEdit = await adminCan(admin, 'content.manage')
  const db = await getDb()
  const s = await getSettings()
  const [mods, att, kc, done, files] = await Promise.all([
    db.select().from(modules).orderBy(asc(modules.position), asc(modules.createdAt)),
    db.select({ id: moduleAttachments.moduleId, n: count() }).from(moduleAttachments).groupBy(moduleAttachments.moduleId),
    db.select({ id: questions.moduleId, n: count() }).from(questions).where(eq(questions.useInKnowledgeCheck, true)).groupBy(questions.moduleId),
    db.select({ id: moduleProgress.moduleId, n: count() }).from(moduleProgress).where(isNotNull(moduleProgress.completedAt)).groupBy(moduleProgress.moduleId),
    db.select({ id: media.id, processing: media.processing, status: media.status }).from(media).where(eq(media.purpose, 'module_video')),
  ])
  const n = (rows: { id: string | null; n: number }[], id: string) => Number(rows.find((r) => r.id === id)?.n ?? 0)
  const fileState = new Map(files.map((f) => [f.id, f]))
  const rows: ModuleRowView[] = mods.map((m) => {
    const f = m.videoMediaId ? fileState.get(m.videoMediaId) : null
    return {
      id: m.id,
      title: m.title,
      isActive: m.isActive,
      video:
        m.videoSource === 'upload' && f
          ? f.processing === 'queued' || f.processing === 'running'
            ? 'processing'
            : 'upload'
          : m.videoSource === 'youtube' && m.videoUrl
            ? 'youtube'
            : m.videoSource === 'vimeo' && m.videoUrl
              ? 'vimeo'
              : 'none',
      durationSec: m.videoDurationSec,
      hasSummary: !!m.summary.trim(),
      checklist: m.checklist.length,
      attachments: n(att, m.id),
      knowledgeCheck: n(kc, m.id),
      completions: n(done, m.id),
    }
  })
  return (
    <div>
      <PageHeader
        title="Training modules"
        description={`Candidates take active modules in this order. Each unlocks when the one before is complete; a video counts as watched at ${s.watch_threshold_percent}%.`}
        actions={
          <LinkButton href="/admin/training/progress" variant="secondary">
            <BarChart3 className="size-4" /> Candidate progress
          </LinkButton>
        }
      />
      {rows.length ? (
        <ModuleList rows={rows} canEdit={canEdit} />
      ) : (
        <EmptyState icon={<GraduationCap className="size-6" />} title="No modules yet" />
      )}
      {!canEdit && (
        <p className="mt-4 text-sm text-muted">
          You can view modules. Only owners can change training content.{' '}
          <Link href="/admin/training/progress" className="font-semibold text-brand-700 hover:underline">
            See candidate progress
          </Link>
        </p>
      )}
    </div>
  )
}
