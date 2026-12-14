import { notFound, redirect } from 'next/navigation'
import { and, asc, eq } from 'drizzle-orm'
import { requireCandidatePage } from '@/lib/auth/guards'
import { portalSections, visibleStage } from '@/lib/portal'
import { trainingState } from '@/lib/training'
import { getDb } from '@/lib/db'
import { media, moduleAttachments, questions } from '@/lib/db/schema'
import { getSetting } from '@/lib/settings'
import { mediaUrl, formatBytes } from '@/lib/media'
import { parseVideoUrl, type VideoSource } from '@/lib/video-url'
import { PageHeader } from '@/components/ui'
import { ModuleView } from './module-view'

export default async function ModulePage(props: { params: Promise<{ moduleId: string }> }) {
  const { moduleId } = await props.params
  const c = await requireCandidatePage()
  const stage = await visibleStage(c)
  if (!portalSections(c, stage).training) redirect('/portal')
  const t = await trainingState(c.id)
  const ms = t.modules.find((m) => m.module.id === moduleId)
  if (!ms) notFound()
  if (!ms.unlocked) redirect('/portal/training')
  const m = ms.module
  const db = await getDb()

  let source: VideoSource | null = null
  let processing = false
  if (m.videoSource === 'upload' && m.videoMediaId) {
    const [v] = await db.select().from(media).where(eq(media.id, m.videoMediaId))
    if (v && v.status === 'ready') {
      source = { type: 'upload', src: mediaUrl(v.id, { ttlSeconds: 6 * 3600 }) }
      processing = v.processing === 'queued' || v.processing === 'running'
    }
  } else if ((m.videoSource === 'youtube' || m.videoSource === 'vimeo') && m.videoUrl) {
    source = parseVideoUrl(m.videoSource, m.videoUrl)
  }

  const atts = await db
    .select({ a: moduleAttachments, m: media })
    .from(moduleAttachments)
    .innerJoin(media, eq(media.id, moduleAttachments.mediaId))
    .where(eq(moduleAttachments.moduleId, m.id))
    .orderBy(asc(moduleAttachments.position), asc(moduleAttachments.createdAt))

  const checkQs = ms.knowledgeCheckCount
    ? (
        await db
          .select()
          .from(questions)
          .where(and(eq(questions.moduleId, m.id), eq(questions.useInKnowledgeCheck, true), eq(questions.isActive, true)))
          .orderBy(asc(questions.createdAt))
      )
        .slice(0, 3)
        .map((q) => ({ id: q.id, text: q.text, options: q.options }))
    : []

  const threshold = Number(await getSetting('watch_threshold_percent'))
  const next = t.modules.find((x) => x.index === ms.index + 1)

  return (
    <div>
      <PageHeader back={{ href: '/portal/training', label: 'All modules' }} eyebrow={`Module ${ms.index + 1} of ${t.total}`} title={m.title} />
      <ModuleView
        moduleId={m.id}
        objectives={m.objectives}
        summary={m.summary}
        checklist={m.checklist}
        source={source}
        processing={processing}
        threshold={threshold}
        initialPercent={ms.progress?.watchPercent ?? 0}
        initialPosition={ms.progress?.lastPosition ?? 0}
        completed={ms.completed}
        canEdit={stage === 'training'}
        requireCheck={m.requireKnowledgeCheck && checkQs.length > 0}
        checkDone={!!ms.progress?.knowledgeCheckAt}
        checkScore={ms.progress?.knowledgeCheckScore ?? null}
        checkQuestions={checkQs}
        attachments={atts.map(({ a, m: f }) => ({
          id: a.id,
          title: a.title,
          url: mediaUrl(f.id, { download: true }),
          // Video files play in the page, under the main video.
          playUrl: f.kind === 'video' ? mediaUrl(f.id, { ttlSeconds: 6 * 3600 }) : undefined,
          size: formatBytes(f.sizeBytes),
          kind: f.kind,
        }))}
        nextModule={next ? { id: next.module.id, title: next.module.title } : null}
      />
    </div>
  )
}
