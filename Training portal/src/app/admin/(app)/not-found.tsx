import { SearchX } from 'lucide-react'
import { EmptyState, LinkButton } from '@/components/ui'

/** Renders inside the admin shell, e.g. for a candidate that was deleted. */
export default function AdminNotFound() {
  return (
    <EmptyState icon={<SearchX className="size-6" />} title="We couldn't find that" className="my-10" action={<LinkButton href="/admin">Back to the dashboard</LinkButton>}>
      It may have been deleted, or the link may be out of date.
    </EmptyState>
  )
}
