import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { listCandidates, parseFilters, templateEnabledMap } from '@/lib/admin-queries'
import { getSetting } from '@/lib/settings'
import { PageHeader } from '@/components/ui'
import { FilterBar } from '../_components/filter-bar'
import { PipelineBoard } from './board'

export const metadata = { title: 'Pipeline' }

export default async function PipelinePage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireAdminPage('candidates.view')
  const filters = parseFilters(await props.searchParams)
  delete filters.stage
  const [cards, canMove, enabledTemplates, delay] = await Promise.all([
    listCandidates(filters),
    adminCan(admin, 'candidates.move'),
    templateEnabledMap(),
    getSetting('rejection_email_delay_hours'),
  ])
  return (
    <div>
      <PageHeader
        title="Pipeline"
        description={canMove ? 'Drag a candidate to another stage. You’ll confirm before anything is saved or emailed.' : 'You can view the pipeline. Ask an owner if you need to move candidates.'}
      />
      <FilterBar />
      <PipelineBoard
        cards={cards.map((c) => ({
          id: c.id,
          name: c.fullName,
          stage: c.stage,
          appliedAt: c.createdAt.toISOString(),
          stageChangedAt: c.stageChangedAt.toISOString(),
          availability: c.availability,
          quizBest: c.quizBest,
          quizPassed: c.quizPassed,
          modulesDone: c.modulesDone,
          ungraded: c.ungraded,
          interviewAt: c.interviewAt?.toISOString() ?? null,
          rating: c.rating,
        }))}
        canMove={canMove}
        enabledTemplates={enabledTemplates}
        rejectionDelayHours={Number(delay) || 0}
      />
    </div>
  )
}
