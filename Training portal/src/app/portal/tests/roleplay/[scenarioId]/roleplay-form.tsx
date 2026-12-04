'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Send } from 'lucide-react'
import { Button, Card, CardHeader } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { Recorder, type RecordingResult } from '@/components/recorder'
import { toast } from '@/components/toaster'
import { fmtLength } from '@/lib/format'
import { submitRoleplay } from '../../../actions'

const MAX_TEXT = 3000

export function RoleplayForm({
  scenarioId,
  responseType,
  maxSeconds,
  maxBytes,
  prompt,
}: {
  scenarioId: string
  responseType: 'record' | 'text'
  maxSeconds: number
  maxBytes: number
  prompt: string
}) {
  const router = useRouter()
  const draftKey = `cleanse-roleplay-${scenarioId}`
  const [text, setText] = useState('')
  const [rec, setRec] = useState<RecordingResult | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (responseType === 'text') setText(localStorage.getItem(draftKey) || '')
  }, [draftKey, responseType])

  const ready = responseType === 'text' ? text.trim().length >= 5 : !!rec

  async function submit() {
    setBusy(true)
    const res = await submitRoleplay(
      scenarioId,
      responseType === 'text'
        ? { text }
        : { recording: { mediaId: rec!.mediaId, mediaType: rec!.mediaType, durationSec: rec!.durationSec, source: rec!.source } },
    )
    setBusy(false)
    setConfirm(false)
    if (!res.ok) return toast(res.error, 'error')
    localStorage.removeItem(draftKey)
    toast('Answer submitted.')
    router.push('/portal/tests')
    router.refresh()
  }

  return (
    <Card>
      <CardHeader
        title="Your answer"
        description={
          responseType === 'text'
            ? 'Write your reply exactly as you would send it.'
            : `Record a video or voice reply, up to ${fmtLength(maxSeconds)}. Respond as if you were talking to them.`
        }
      />
      <div className="p-5 sm:p-6">
        {responseType === 'text' ? (
          <div>
            <label htmlFor="reply" className="sr-only">
              Your reply
            </label>
            <textarea
              id="reply"
              className="input min-h-48 leading-relaxed"
              maxLength={MAX_TEXT}
              value={text}
              placeholder="Type your reply…"
              onChange={(e) => {
                setText(e.target.value)
                localStorage.setItem(draftKey, e.target.value)
              }}
            />
            <div className="mt-1.5 flex justify-between text-xs text-muted">
              <span>Your draft is saved on this device.</span>
              <span className="tabular-nums">
                {text.length.toLocaleString()} / {MAX_TEXT.toLocaleString()}
              </span>
            </div>
          </div>
        ) : (
          <Recorder purpose="roleplay" minSeconds={0} maxSeconds={maxSeconds} maxBytes={maxBytes} prompts={[prompt]} promptTitle="Respond to" onChange={setRec} />
        )}
        <div className="mt-5 flex justify-end">
          <Button size="lg" disabled={!ready || busy} onClick={() => setConfirm(true)}>
            <Send className="size-4" /> Submit answer
          </Button>
        </div>
      </div>
      <Modal open={confirm} onClose={() => !busy && setConfirm(false)} title="Submit this answer?" description="You can't change it after submitting.">
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(false)} disabled={busy}>
            Keep editing
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy && <Spinner />} Submit
          </Button>
        </div>
      </Modal>
    </Card>
  )
}
