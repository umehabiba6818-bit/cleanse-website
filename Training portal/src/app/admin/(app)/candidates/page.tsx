import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { listCandidates, parseFilters, templateEnabledMap } from '@/lib/admin-queries'
import { PageHeader } from '@/components/ui'
import { FilterBar } from '../_components/filter-bar'
import { CandidateTable } from './table'

export const metadata = { title: 'Candidates' }

export default async function CandidatesPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireAdminPage('candidates.view')
  const filters = parseFilters(await props.searchParams)
  const [rows, canReject, templates] = await Promise.all([listCandidates(filters), adminCan(admin, 'candidates.bulk_reject'), templateEnabledMap()])
  return (
    <div>
      <PageHeader title="Candidates" description="Everyone who has applied. Click a name to open their full profile." />
      <FilterBar showStage />
      <CandidateTable
        rows={rows.map((r) => ({
          id: r.id,
          name: r.fullName,
          email: r.email,
          phone: r.phone,
          stage: r.stage,
          appliedAt: r.createdAt.toISOString(),
          stageChangedAt: r.stageChangedAt.toISOString(),
          availability: r.availability,
          quizBest: r.quizBest,
          quizPassed: r.quizPassed,
          ungraded: r.ungraded,
          rating: r.rating,
          source: r.source,
        }))}
        canReject={canReject}
        rejectionEmailOn={templates.rejected !== false}
      />
    </div>
  )
}
