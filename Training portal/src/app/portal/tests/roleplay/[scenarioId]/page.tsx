import { notFound, redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { MessageSquareQuote } from 'lucide-react'
import { requireCandidatePage } from '@/lib/auth/guards'
import { portalSections, visibleStage } from '@/lib/portal'
import { getDb } from '@/lib/db'
import { recordings, roleplayResponses, scenarios } from '@/lib/db/schema'
import { getMedia, mediaUrl } from '@/lib/media'
import { getSetting } from '@/lib/settings'
import { fmtDateTime } from '@/lib/format'
import { Card, CardHeader, PageHeader } from '@/components/ui'
import { MediaPlayer } from '@/components/media-player'
import { RoleplayForm } from './roleplay-form'

export default async function RoleplayPage(props: { params: Promise<{ scenarioId: string }> }) {
  const { scenarioId } = await props.params
  const c = await requireCandidatePage()
  const stage = await visibleStage(c)
  if (!portalSections(c, stage).tests) redirect('/portal')
  const db = await getDb()
  const [sc] = await db.select().from(scenarios).where(eq(scenarios.id, scenarioId))
  if (!sc) notFound()
  const [resp] = await db
    .select()
    .from(roleplayResponses)
    .where(and(eq(roleplayResponses.candidateId, c.id), eq(roleplayResponses.scenarioId, sc.id)))
  if (!resp && (!sc.isActive || stage !== 'training')) redirect('/portal/tests')
  const attachment = await getMedia(sc.attachmentMediaId)
  const rec = resp?.recordingId ? (await db.select().from(recordings).where(eq(recordings.id, resp.recordingId)))[0] : null
  const recMedia = rec ? await getMedia(rec.mediaId) : null
  const maxMb = Number(await getSetting('recording_max_mb'))

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={{ href: '/portal/tests', label: 'All tests' }} eyebrow="Roleplay scenario" title={sc.title} />
      <Card className="mb-6 overflow-hidden">
        <div className="flex gap-4 bg-gradient-to-br from-navy-900 to-navy-800 p-5 text-white sm:p-6">
          <MessageSquareQuote className="mt-0.5 size-6 shrink-0 text-brand-300" />
          <div>
            <div className="text-xs font-semibold tracking-wider text-brand-200 uppercase">The situation</div>
            <p className="mt-1.5 text-lg leading-relaxed">{resp?.scenarioPrompt ?? sc.prompt}</p>
          </div>
        </div>
        {attachment && (
          <div className="border-t border-line p-5">
            {attachment.kind === 'image' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl(attachment.id)} alt="Photo sent by the customer" className="max-h-96 rounded-xl border border-line" />
            ) : (
              <audio src={mediaUrl(attachment.id)} controls className="w-full" />
            )}
          </div>
        )}
      </Card>

      {resp ? (
        <Card>
          <CardHeader title="Your answer" description={`Submitted ${fmtDateTime(resp.submittedAt)}`} />
          <div className="p-5 sm:p-6">
            {resp.textResponse && <p className="rounded-xl bg-canvas p-4 leading-relaxed whitespace-pre-wrap">{resp.textResponse}</p>}
            {rec && recMedia && <MediaPlayer src={mediaUrl(recMedia.id)} kind={rec.mediaType} />}
          </div>
        </Card>
      ) : (
        <RoleplayForm
          scenarioId={sc.id}
          responseType={sc.responseType}
          maxSeconds={sc.maxDurationSec}
          maxBytes={maxMb * 1024 * 1024}
          prompt={sc.prompt}
        />
      )}
    </div>
  )
}
