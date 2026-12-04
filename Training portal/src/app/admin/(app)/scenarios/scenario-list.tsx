'use client'

import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, FileText, ImageIcon, Mic, Pencil, Plus, Trash2, Video, X } from 'lucide-react'
import { Badge, Button, Card, EmptyState, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { deleteScenario, reorderScenarios, saveScenario } from '../_actions/content'
import { useAction } from '../_components/use-action'
import { UploadButton } from '../_components/upload-button'
import { Toggle } from '../_components/toggle'
import { fmtLength } from '@/lib/format'

type Row = {
  id: string
  title: string
  prompt: string
  responseType: 'record' | 'text'
  maxDurationSec: number
  isActive: boolean
  attachment: { id: string; name: string; kind: string; url: string } | null
  answers: number
}

type Draft = { id: string; title: string; prompt: string; responseType: 'record' | 'text'; maxDurationSec: number; isActive: boolean; attachment: { id: string; name: string } | null }

const blank: Draft = { id: '', title: '', prompt: '', responseType: 'record', maxDurationSec: 120, isActive: true, attachment: null }

export function ScenarioList({ rows: initial, canEdit }: { rows: Row[]; canEdit: boolean }) {
  const [rows, setRows] = useState(initial)
  useEffect(() => setRows(initial), [initial])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [confirm, setConfirm] = useState<Row | null>(null)
  const { exec, pending } = useAction()

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= rows.length) return
    const next = [...rows]
    ;[next[i], next[j]] = [next[j], next[i]]
    setRows(next)
    const ok = await exec(() => reorderScenarios(next.map((r) => r.id)), { success: false })
    if (ok === undefined) setRows(rows)
  }

  return (
    <>
      {rows.length ? (
        <div className="space-y-3">
          {rows.map((r, i) => (
            <Card key={r.id} className={cx('flex gap-4 p-5', !r.isActive && 'bg-slate-50/70')}>
              {canEdit && (
                <div className="flex flex-col">
                  <button onClick={() => move(i, -1)} disabled={i === 0 || pending} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label={`Move ${r.title} up`}>
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button onClick={() => move(i, 1)} disabled={i === rows.length - 1 || pending} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label={`Move ${r.title} down`}>
                    <ArrowDown className="size-3.5" />
                  </button>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{r.title}</h3>
                  {r.responseType === 'record' ? (
                    <Badge tone="blue">
                      <Video className="size-3" /> Recorded · up to {fmtLength(r.maxDurationSec)}
                    </Badge>
                  ) : (
                    <Badge tone="teal">
                      <FileText className="size-3" /> Written
                    </Badge>
                  )}
                  {!r.isActive && <Badge>Hidden</Badge>}
                  <span className="text-xs text-muted">{r.answers} answers</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-slate-700">{r.prompt}</p>
                {r.attachment && (
                  <a href={r.attachment.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
                    {r.attachment.kind === 'audio' ? <Mic className="size-4" /> : <ImageIcon className="size-4" />} {r.attachment.name}
                  </a>
                )}
              </div>
              {canEdit && (
                <div className="flex shrink-0 items-start gap-1">
                  <button
                    onClick={() => setDraft({ id: r.id, title: r.title, prompt: r.prompt, responseType: r.responseType, maxDurationSec: r.maxDurationSec, isActive: r.isActive, attachment: r.attachment })}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-ink"
                    aria-label={`Edit ${r.title}`}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button onClick={() => setConfirm(r)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${r.title}`}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="No scenarios yet">Add the situations you want candidates to respond to.</EmptyState>
      )}
      {canEdit && (
        <Button variant="secondary" className="mt-4" onClick={() => setDraft({ ...blank })}>
          <Plus className="size-4" /> Add scenario
        </Button>
      )}

      <Modal open={!!draft} onClose={() => !pending && setDraft(null)} title={draft?.id ? 'Edit scenario' : 'New scenario'} description={draft?.id ? 'Answers already given keep the wording they were answered with.' : undefined} wide>
        {draft && (
          <form
            className="space-y-5"
            onSubmit={async (e) => {
              e.preventDefault()
              const r = await exec(() =>
                saveScenario(draft.id || null, {
                  title: draft.title,
                  prompt: draft.prompt,
                  responseType: draft.responseType,
                  maxDurationSec: draft.maxDurationSec,
                  attachmentMediaId: draft.attachment?.id ?? null,
                  isActive: draft.isActive,
                }),
              )
              if (r) setDraft(null)
            }}
          >
            <div>
              <label className="label" htmlFor="sc-title">
                Title
              </label>
              <input id="sc-title" className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required maxLength={200} />
            </div>
            <div>
              <label className="label" htmlFor="sc-prompt">
                Scenario
              </label>
              <textarea id="sc-prompt" rows={5} className="input min-h-0 py-2.5 leading-relaxed" value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} required />
              <p className="hint">Describe the situation and what the candidate should do. Line breaks are kept.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className="label">How candidates answer</span>
                <div className="inline-flex w-full rounded-xl border border-line bg-slate-50 p-1">
                  {(['record', 'text'] as const).map((k) => (
                    <button key={k} type="button" onClick={() => setDraft({ ...draft, responseType: k })} className={cx('flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold', draft.responseType === k ? 'bg-white shadow-sm' : 'text-muted')}>
                      {k === 'record' ? 'Record video or voice' : 'Write a reply'}
                    </button>
                  ))}
                </div>
              </div>
              {draft.responseType === 'record' && (
                <div>
                  <label className="label" htmlFor="sc-max">
                    Maximum length
                  </label>
                  <select id="sc-max" className="input" value={draft.maxDurationSec} onChange={(e) => setDraft({ ...draft, maxDurationSec: Number(e.target.value) })}>
                    {[60, 90, 120, 180, 240, 300, 600].map((s) => (
                      <option key={s} value={s}>
                        {s < 120 ? `${s} seconds` : `${s / 60} minutes`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div>
              <span className="label">
                Attachment <span className="ml-1 text-xs font-normal text-muted">Optional: a photo or audio clip candidates review first</span>
              </span>
              {draft.attachment ? (
                <div className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                  <ImageIcon className="size-4 text-brand-600" />
                  <span className="flex-1 truncate">{draft.attachment.name}</span>
                  <button type="button" onClick={() => setDraft({ ...draft, attachment: null })} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Remove attachment">
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <UploadButton purpose="scenario_attachment" accept="image/*,audio/mpeg,audio/mp4,.m4a,.mp3" label="Upload image or audio" size="sm" onUploaded={(r) => setDraft((d) => (d ? { ...d, attachment: { id: r.mediaId, name: r.filename } } : d))} />
              )}
            </div>
            <Toggle checked={draft.isActive} onChange={(v) => setDraft({ ...draft, isActive: v })} label="Active" hint="Active scenarios are required for every candidate who hasn’t submitted their tests yet." />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setDraft(null)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Spinner />} Save scenario
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={`Delete “${confirm?.title}”?`} description={confirm?.answers ? 'Candidates have answered this scenario, so it can only be hidden.' : 'This can’t be undone.'}>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={pending || !!confirm?.answers}
            onClick={async () => {
              const r = await exec(() => deleteScenario(confirm!.id))
              if (r !== undefined) setConfirm(null)
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </>
  )
}
