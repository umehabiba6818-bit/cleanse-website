'use client'

import { useEffect, useRef, useState } from 'react'
import { RotateCcw, Send } from 'lucide-react'
import { Button, Card, CardHeader, cx } from '@/components/ui'
import { Spinner } from '@/components/client-ui'
import { previewTemplate, resetTemplate, saveTemplate, sendTestEmail } from '../../_actions/emails'
import { useAction } from '../../_components/use-action'
import { Toggle } from '../../_components/toggle'

export function TemplateEditor({
  templateKey,
  initial,
  isDefault,
  variables,
  canEdit,
  myEmail,
}: {
  templateKey: string
  initial: { subject: string; body: string; enabled: boolean }
  isDefault: boolean
  variables: string[]
  canEdit: boolean
  myEmail: string
}) {
  const [subject, setSubject] = useState(initial.subject)
  const [body, setBody] = useState(initial.body)
  const [enabled, setEnabled] = useState(initial.enabled)
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  const { exec, pending } = useAction()
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const dirty = subject !== initial.subject || body !== initial.body || enabled !== initial.enabled

  useEffect(() => {
    const t = setTimeout(async () => {
      const r = await previewTemplate(templateKey, subject, body)
      if (r.ok) setPreview(r.data)
    }, 350)
    return () => clearTimeout(t)
  }, [subject, body, templateKey])

  function insert(v: string) {
    const el = bodyRef.current
    const token = `{{${v}}}`
    if (!el) return setBody((b) => b + token)
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = body.slice(0, start) + token + body.slice(end)
    setBody(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + token.length, start + token.length)
    })
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader title="Message" />
        <div className="space-y-5 p-5 sm:p-6">
          <Toggle checked={enabled} onChange={setEnabled} disabled={!canEdit} label="Send this email" hint={enabled ? 'Sent automatically when it’s triggered.' : 'Switched off: never sent automatically.'} />
          <div>
            <label className="label" htmlFor="t-subject">
              Subject
            </label>
            <input id="t-subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} readOnly={!canEdit} maxLength={300} />
          </div>
          <div>
            <label className="label" htmlFor="t-body">
              Body
            </label>
            <textarea id="t-body" ref={bodyRef} rows={16} className="input min-h-0 py-2.5 font-mono text-[13px] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} readOnly={!canEdit} />
            <p className="hint">
              Plain text. A line like <code className="rounded bg-slate-100 px-1">[Button text](link)</code> on its own becomes a button.
            </p>
          </div>
          <div>
            <div className="mb-2 text-xs font-semibold text-muted">Insert a value</div>
            <div className="flex flex-wrap gap-1.5">
              {variables.map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => insert(v)}
                  className={cx('rounded-lg border border-line bg-white px-2 py-1 font-mono text-xs transition-colors', canEdit && 'hover:border-brand-300 hover:bg-brand-50')}
                >
                  {`{{${v}}}`}
                </button>
              ))}
            </div>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
              <Button disabled={pending || !dirty} onClick={() => exec(() => saveTemplate(templateKey, { subject, body, enabled }))}>
                {pending && <Spinner />} Save
              </Button>
              <Button variant="secondary" disabled={pending} onClick={() => exec(() => sendTestEmail(templateKey))} title={`Sends to ${myEmail} with sample values`}>
                <Send className="size-4" /> Send me a test
              </Button>
              {!isDefault && (
                <Button
                  variant="ghost"
                  disabled={pending}
                  className="ml-auto"
                  onClick={async () => {
                    const r = await exec(() => resetTemplate(templateKey))
                    if (r) {
                      setSubject(r.subject)
                      setBody(r.body)
                      setEnabled(r.enabled)
                    }
                  }}
                >
                  <RotateCcw className="size-4" /> Reset to default
                </Button>
              )}
              {dirty && <span className="w-full text-xs text-amber-700">Unsaved changes</span>}
            </div>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden xl:sticky xl:top-24 xl:self-start">
        <CardHeader title="Preview" description="With sample values." />
        {preview ? (
          <>
            <div className="border-b border-line bg-slate-50 px-5 py-3 text-sm">
              <span className="text-muted">Subject: </span>
              <span className="font-semibold">{preview.subject}</span>
            </div>
            <iframe title="Email preview" srcDoc={preview.html} sandbox="" className="h-[640px] w-full bg-white" />
          </>
        ) : (
          <div className="grid h-60 place-items-center text-sm text-muted"><Spinner /></div>
        )}
      </Card>
    </div>
  )
}
