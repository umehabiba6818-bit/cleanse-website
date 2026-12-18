'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, EyeOff, FileText, Film, HelpCircle, ListChecks, Loader2, Paperclip, Plus, PlayCircle } from 'lucide-react'
import { Badge, Button, Card, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { useRouter } from 'next/navigation'
import { fmtDuration } from '@/lib/format'
import { reorderModules, saveModule } from '../_actions/content'
import { useAction } from '../_components/use-action'

export type ModuleRowView = {
  id: string
  title: string
  isActive: boolean
  video: 'upload' | 'processing' | 'youtube' | 'vimeo' | 'none'
  durationSec: number | null
  hasSummary: boolean
  checklist: number
  attachments: number
  knowledgeCheck: number
  completions: number
}

export function ModuleList({ rows: initial, canEdit }: { rows: ModuleRowView[]; canEdit: boolean }) {
  const [rows, setRows] = useState(initial)
  useEffect(() => setRows(initial), [initial])
  const { exec, pending } = useAction()
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const router = useRouter()

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= rows.length) return
    const next = [...rows]
    ;[next[i], next[j]] = [next[j], next[i]]
    setRows(next)
    const ok = await exec(() => reorderModules(next.map((r) => r.id)), { success: false })
    if (ok === undefined) setRows(rows)
  }

  let activeIndex = 0
  return (
    <>
      <Card>
        <ol className="divide-y divide-line">
          {rows.map((m, i) => {
            const num = m.isActive ? ++activeIndex : null
            return (
              <li key={m.id} className={cx('flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5', !m.isActive && 'bg-slate-50/70')}>
                {canEdit && (
                  <div className="flex flex-col">
                    <button onClick={() => move(i, -1)} disabled={i === 0 || pending} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-ink disabled:opacity-30" aria-label={`Move ${m.title} up`}>
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button onClick={() => move(i, 1)} disabled={i === rows.length - 1 || pending} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-ink disabled:opacity-30" aria-label={`Move ${m.title} down`}>
                      <ArrowDown className="size-3.5" />
                    </button>
                  </div>
                )}
                <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold', m.isActive ? 'bg-brand-50 text-brand-700' : 'bg-slate-200 text-slate-500')}>{num ?? <EyeOff className="size-4" />}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/training/${m.id}`} className="font-semibold hover:text-brand-700 hover:underline">
                    {m.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <VideoBadge v={m.video} duration={m.durationSec} />
                    <span className={cx('inline-flex items-center gap-1', !m.hasSummary && 'text-amber-700')}>
                      <FileText className="size-3.5" /> {m.hasSummary ? 'Summary' : 'No summary'}
                    </span>
                    {m.checklist > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <ListChecks className="size-3.5" /> {m.checklist} checklist items
                      </span>
                    )}
                    {m.attachments > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="size-3.5" /> {m.attachments} files
                      </span>
                    )}
                    {m.knowledgeCheck > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <HelpCircle className="size-3.5" /> {m.knowledgeCheck} quiz questions
                      </span>
                    )}
                  </div>
                </div>
                {!m.isActive && <Badge>Hidden</Badge>}
                <span className="text-xs text-muted">{m.completions} completed</span>
                {canEdit && (
                  <Link href={`/admin/training/${m.id}`} className="text-sm font-semibold text-brand-700 hover:underline">
                    Edit
                  </Link>
                )}
              </li>
            )
          })}
        </ol>
      </Card>
      {canEdit && (
        <Button variant="secondary" className="mt-4" onClick={() => setAdding(true)}>
          <Plus className="size-4" /> Add module
        </Button>
      )}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add a module" description="It’s added at the end and starts hidden, so candidates won’t see it until you’re ready.">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const r = await exec(() => saveModule(null, { title, objectives: '', summary: '', checklist: [], requireKnowledgeCheck: false, practiceTask: null, isActive: false }), { success: false, refresh: false })
            if (r) router.push(`/admin/training/${r.id}`)
          }}
        >
          <label className="label" htmlFor="new-title">
            Title
          </label>
          <input id="new-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus />
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !title.trim()}>
              {pending && <Spinner />} Create and edit
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}

function VideoBadge({ v, duration }: { v: ModuleRowView['video']; duration: number | null }) {
  if (v === 'none')
    return (
      <span className="inline-flex items-center gap-1 font-medium text-amber-700">
        <Film className="size-3.5" /> No video yet
      </span>
    )
  if (v === 'processing')
    return (
      <span className="inline-flex items-center gap-1 text-brand-700">
        <Loader2 className="size-3.5 animate-spin" /> Processing video
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1 text-emerald-700">
      {v === 'youtube' ? <PlayCircle className="size-3.5" /> : <Film className="size-3.5" />}
      {v === 'upload' ? 'Video' : v === 'youtube' ? 'YouTube' : 'Vimeo'}
      {duration ? ` · ${fmtDuration(duration)}` : ''}
    </span>
  )
}
