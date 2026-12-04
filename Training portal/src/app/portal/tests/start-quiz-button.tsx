'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Play } from 'lucide-react'
import { Button } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { toast } from '@/components/toaster'
import { startQuiz } from '../actions'

export function StartQuizButton({ label, minutes }: { label: string; minutes: number }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <Play className="size-4" /> {label}
      </Button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Ready to start?" description={`The timer starts as soon as you begin and runs for ${minutes} minutes, even if you close the page.`}>
        <ul className="mb-5 list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Questions and answers appear in random order.</li>
          <li>Your answers save as you go.</li>
          <li>When time runs out, your answers are submitted automatically.</li>
        </ul>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
            Not yet
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const res = await startQuiz()
              if (!res.ok) {
                setBusy(false)
                toast(res.error, 'error')
                return
              }
              router.push('/portal/tests/quiz')
            }}
          >
            {busy && <Spinner />} Start now
          </Button>
        </div>
      </Modal>
    </>
  )
}
