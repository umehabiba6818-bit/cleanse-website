import { notFound } from 'next/navigation'
import { and, asc, eq } from 'drizzle-orm'
import { requireAdminPage } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { media, moduleAttachments, moduleProgress, modules, questions } from '@/lib/db/schema'
import { mediaUrl, formatBytes } from '@/lib/media'
import { PageHeader } from '@/components/ui'
import { ModuleEditor } from './module-editor'

export async function generateMetadata(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const db = await getDb()
  const [m] = await db.select({ title: modules.title }).from(modules).where(eq(modules.id, id))
  return { title: m ? `Edit: ${m.title}` : 'Module' }
}

export default async function ModuleEdit(props: { params: Promise<{ id: string }> }) {
  await requireAdminPage('content.manage')
  const { id } = await props.params
  const db = await getDb()
  const [m] = await db.select().from(modules).where(eq(modules.id, id))
  if (!m) notFound()
  const [video] = m.videoMediaId ? await db.select().from(media).where(eq(media.id, m.videoMediaId)) : []
  const atts = await db
    .select({ a: moduleAttachments, f: media })
    .from(moduleAttachments)
    .innerJoin(media, eq(media.id, moduleAttachments.mediaId))
    .where(eq(moduleAttachments.moduleId, id))
    .orderBy(asc(moduleAttachments.position))
  const kc = await db.$count(questions, and(eq(questions.moduleId, id), eq(questions.useInKnowledgeCheck, true), eq(questions.isActive, true)))
  const started = await db.$count(moduleProgress, eq(moduleProgress.moduleId, id))
  return (
    <div>
      <PageHeader back={{ href: '/admin/training', label: 'Training modules' }} title={m.title} description="Changes are live for candidates as soon as you save." />
      <ModuleEditor
        module={{
          id: m.id,
          title: m.title,
          objectives: m.objectives,
          summary: m.summary,
          checklist: m.checklist,
          requireKnowledgeCheck: m.requireKnowledgeCheck,
          practiceTask: m.practiceTask,
          isActive: m.isActive,
          videoSource: m.videoSource,
          videoUrl: m.videoUrl,
          durationSec: m.videoDurationSec,
        }}
        video={
          video
            ? {
                src: mediaUrl(video.id, { ttlSeconds: 6 * 3600 }),
                filename: video.originalFilename,
                size: formatBytes(video.sizeBytes),
                processing: video.processing,
                processingError: video.processingError,
              }
            : null
        }
        attachments={atts.map(({ a, f }) => ({ id: a.id, title: a.title, filename: f.originalFilename, size: formatBytes(f.sizeBytes), url: mediaUrl(f.id, { download: true }) }))}
        knowledgeCheckCount={kc}
        startedCount={started}
      />
    </div>
  )
}
