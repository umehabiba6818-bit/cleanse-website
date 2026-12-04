'use client'

import { useState } from 'react'
import { Copy, KeyRound } from 'lucide-react'
import { Button } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { toast } from '@/components/toaster'
import { firstName } from '@/lib/format'
import { sendLoginLink } from '../../_actions/candidates'
import { useAction } from '../../_components/use-action'

export type LoginLinkTarget = { id: string; name: string; hasPassword: boolean }

/**
 * Gets a candidate a link to set (or reset) their portal password. With email connected it is
 * emailed to them; without it, the owner is shown the link to send on themselves.
 */
export function useLoginLink(c: LoginLinkTarget, emailOn: boolean) {
  const { exec, pending } = useAction()
  const [link, setLink] = useState<string | null>(null)
  const first = firstName(c.name)
  const label = emailOn
    ? c.hasPassword
      ? 'Email a password reset link'
      : 'Email a set-password link'
    : c.hasPassword
      ? 'Get a password reset link'
      : 'Get a set-password link'

  async function trigger() {
    const r = await exec(() => sendLoginLink(c.id), { success: false })
    if (!r) return
    if (r.link) setLink(r.link)
    else toast(`Password link queued for ${first}`)
  }

  const modal = (
    <Modal
      open={!!link}
      onClose={() => setLink(null)}
      title={c.hasPassword ? 'Share this password reset link' : 'Share this set-password link'}
      description={`Email isn’t connected, so ${first} can’t receive it. Send it to them yourself. It works once and expires in ${c.hasPassword ? '24 hours' : '7 days'}.`}
    >
      <div className="flex gap-2">
        <input readOnly value={link ?? ''} className="input font-mono text-xs" onFocus={(e) => e.target.select()} aria-label="Password link" />
        <Button
          variant="secondary"
          aria-label="Copy link"
          onClick={async () => {
            await navigator.clipboard.writeText(link ?? '')
            toast('Link copied')
          }}
        >
          <Copy className="size-4" />
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted">Testing with your own application? Open the link in a private window to see the candidate portal while you stay signed in here.</p>
    </Modal>
  )

  return { label, trigger, pending, modal }
}

export function LoginLinkButton({ candidate, emailOn }: { candidate: LoginLinkTarget; emailOn: boolean }) {
  const { label, trigger, pending, modal } = useLoginLink(candidate, emailOn)
  return (
    <>
      <Button variant="secondary" size="sm" onClick={trigger} disabled={pending} className="mt-2.5">
        {pending ? <Spinner /> : <KeyRound className="size-4" />} {label}
      </Button>
      {modal}
    </>
  )
}
