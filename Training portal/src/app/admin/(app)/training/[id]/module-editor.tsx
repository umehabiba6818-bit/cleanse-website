'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { AlertTriangle, ArrowRight, Download, GripVertical, Plus, Trash2, X } from 'lucide-react'
import { Alert, Badge, Button, Card, CardHeader, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { MediaPlayer } from '@/components/media-player'
import { fmtDuration } from '@/lib/format'
import { PRACTICE_TASKS } from '@/lib/practice/tasks'
import { addAttachment, deleteModule, removeAttachment, saveModule, setModuleVideo } from '../../_actions/content'
import { useAction } from '../../_components/use-action'
import { UploadButton } from '../../_components/upload-button'
import { Toggle } from '../../_components/toggle'

type ModuleData = {
  id: string
  title: string
  objectives: string
  summary: string
  checklist: string[]
  requireKnowledgeCheck: boolean
  practiceTask: string | null
  isActive: boolean
  videoSource: 'none' | 'upload' | 'youtube' | 'vimeo'
  videoUrl: string | null
  durationSec: number | null
}

export function ModuleEditor({
  module: m,
  video,
  attachments,
  knowledgeCheckCount,
  startedCount,
}: {
  module: ModuleData
  video: { src: string; filename: string; size: string; processing: string; processingError: string | null } | null
  attachments: { id: string; title: string; filename: string; size: string; url: string }[]
  knowledgeCheckCount: number
  startedCount: number
}) {
  const { exec, pending } = useAction()
  const router = useRouter()
  const [form, setForm] = useState({
    title: m.title,
    objectives: m.objectives,
    summary: m.summary,
    checklist: m.checklist.length ? m.checklist : [],
    requireKnowledgeCheck: m.requireKnowledgeCheck,
    practiceTask: m.practiceTask ?? '',
    isActive: m.isActive,
  })
  const [newItem, setNewItem] = useState('')
  const dirty = JSON.stringify(form) !== JSON.stringify({ title: m.title, objectives: m.objectives, summary: m.summary, checklist: m.checklist, requireKnowledgeCheck: m.requireKnowledgeCheck, practiceTask: m.practiceTask ?? '', isActive: m.isActive })

  const [videoMode, setVideoMode] = useState<'upload' | 'youtube' | 'vimeo'>(m.videoSource === 'youtube' || m.videoSource === 'vimeo' ? m.videoSource : 'upload')
  const [url, setUrl] = useState(m.videoUrl ?? '')
  const [attTitle, setAttTitle] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        <Card>
          <CardHeader title="Content" description="What candidates read alongside the video." />
          <form
            className="space-y-5 p-5 sm:p-6"
            onSubmit={async (e) => {
              e.preventDefault()
              const checklist = newItem.trim() ? [...form.checklist, newItem.trim()] : form.checklist
              const r = await exec(() => saveModule(m.id, { ...form, practiceTask: form.practiceTask || null, checklist }))
              if (r) setNewItem('')
            }}
          >
            <div>
              <label className="label" htmlFor="m-title">
                Title
              </label>
              <input id="m-title" className="input" value={form.title} onChange={(e) => set('title', e.target.value)} required maxLength={200} />
            </div>
            <div>
              <label className="label" htmlFor="m-obj">
                Learning objectives
              </label>
              <textarea id="m-obj" rows={3} className="input min-h-0 py-2.5" value={form.objectives} onChange={(e) => set('objectives', e.target.value)} />
              <p className="hint">Shown at the top of the module.</p>
            </div>
            <div>
              <label className="label" htmlFor="m-sum">
                Written summary
              </label>
              <textarea id="m-sum" rows={10} className="input min-h-0 py-2.5 leading-relaxed" value={form.summary} onChange={(e) => set('summary', e.target.value)} placeholder="The key points from the video, in your words. Line breaks are kept." />
              {!form.summary.trim() && <p className="hint text-amber-700">Candidates see “The written summary for this module hasn’t been added yet.”</p>}
            </div>
            <div>
              <div className="label">Checklist</div>
              <p className="hint !mt-0 mb-2">Short items candidates can tick off as they learn. Their ticks are saved on their device.</p>
              <ul className="space-y-2">
                {form.checklist.map((item, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <GripVertical className="size-4 shrink-0 text-slate-300" aria-hidden />
                    <input
                      className="input h-10"
                      value={item}
                      onChange={(e) =>
                        set(
                          'checklist',
                          form.checklist.map((x, j) => (j === i ? e.target.value : x)),
                        )
                      }
                      aria-label={`Checklist item ${i + 1}`}
                    />
                    <button type="button" onClick={() => set('checklist', form.checklist.filter((_, j) => j !== i))} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600" aria-label={`Remove item ${i + 1}`}>
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
                <li className="flex items-center gap-2">
                  <Plus className="size-4 shrink-0 text-slate-300" aria-hidden />
                  <input
                    className="input h-10"
                    value={newItem}
                    onChange={(e) => setNewItem(e.target.value)}
                    placeholder="Add an item and press Enter"
                    aria-label="New checklist item"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        if (newItem.trim()) {
                          set('checklist', [...form.checklist, newItem.trim()])
                          setNewItem('')
                        }
                      }
                    }}
                  />
                </li>
              </ul>
            </div>
            <div className="space-y-3 rounded-xl bg-slate-50 p-4">
              <Toggle
                checked={form.isActive}
                onChange={(v) => set('isActive', v)}
                label="Visible to candidates"
                hint={form.isActive ? 'Part of the training sequence.' : 'Hidden: skipped in the sequence and not counted toward completion.'}
              />
              <Toggle
                checked={form.requireKnowledgeCheck}
                onChange={(v) => set('requireKnowledgeCheck', v)}
                label="Require the module quiz"
                hint={knowledgeCheckCount ? 'Candidates must pass this module’s quiz before the next module opens.' : 'Add quiz questions for this module first.'}
                disabled={!knowledgeCheckCount && !form.requireKnowledgeCheck}
              />
              <div>
                <label htmlFor="m-practice" className="text-sm font-medium">
                  Practice task
                </label>
                <select id="m-practice" className="input mt-1.5" value={form.practiceTask} onChange={(e) => set('practiceTask', e.target.value)}>
                  <option value="">None</option>
                  {Object.entries(PRACTICE_TASKS).map(([k, t]) => (
                    <option key={k} value={k}>
                      {t.title} (practice Cleanse Co app)
                    </option>
                  ))}
                </select>
                <p className="hint">After the quiz, candidates do this task in a practice copy of the app. Passing it opens the next module.</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3">
              {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
              <Button type="submit" disabled={pending}>
                {pending && <Spinner />} Save content
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Video" description={m.durationSec ? `Length ${fmtDuration(m.durationSec)}` : undefined} />
          <div className="space-y-4 p-5">
            {m.videoSource === 'upload' && video && (
              <>
                {video.processing === 'failed' && (
                  <Alert tone="warning" title="Conversion failed">
                    {video.processingError || 'The original file is used. It may not play in every browser.'}
                  </Alert>
                )}
                <MediaPlayer src={video.src} kind="video" processing={video.processing === 'queued' || video.processing === 'running'} compact />
                <p className="truncate text-xs text-muted">
                  {video.filename} · {video.size}
                </p>
              </>
            )}
            {(m.videoSource === 'youtube' || m.videoSource === 'vimeo') && m.videoUrl && (
              <p className="text-sm">
                <Badge tone="blue">{m.videoSource === 'youtube' ? 'YouTube' : 'Vimeo'}</Badge>{' '}
                <a href={m.videoUrl} target="_blank" rel="noreferrer" className="break-all text-brand-700 hover:underline">
                  {m.videoUrl}
                </a>
              </p>
            )}
            {m.videoSource === 'none' && (
              <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> No video yet. Candidates read the summary{form.requireKnowledgeCheck && knowledgeCheckCount ? ' and take the quiz' : ' and mark the module complete'}.
              </p>
            )}

            <div className="inline-flex w-full rounded-xl border border-line bg-slate-50 p-1">
              {(['upload', 'youtube', 'vimeo'] as const).map((k) => (
                <button key={k} type="button" onClick={() => setVideoMode(k)} className={cx('flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors', videoMode === k ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink')}>
                  {k === 'upload' ? 'Upload file' : k === 'youtube' ? 'YouTube' : 'Vimeo'}
                </button>
              ))}
            </div>
            {videoMode === 'upload' ? (
              <div>
                <UploadButton
                  purpose="module_video"
                  accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm"
                  label={m.videoSource === 'upload' ? 'Replace video' : 'Upload video'}
                  onUploaded={async (r) => {
                    await exec(() => setModuleVideo(m.id, { source: 'upload', mediaId: r.mediaId, durationSec: r.durationSec }))
                  }}
                />
                <p className="hint">MP4, MOV or WEBM. Stored privately; only signed-in candidates in training can watch it.</p>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  await exec(() => setModuleVideo(m.id, { source: videoMode, url }))
                }}
              >
                <label className="label" htmlFor="v-url">
                  {videoMode === 'youtube' ? 'YouTube' : 'Vimeo'} link
                </label>
                <input id="v-url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={videoMode === 'youtube' ? 'https://www.youtube.com/watch?v=…' : 'https://vimeo.com/…'} />
                <p className="hint">Use an unlisted video. Watch time is tracked through the player.</p>
                <Button type="submit" size="sm" className="mt-3" disabled={pending || !url.trim()}>
                  Use this video
                </Button>
              </form>
            )}
            {m.videoSource !== 'none' && (
              <button type="button" className="text-xs font-semibold text-red-600 hover:underline" onClick={() => exec(() => setModuleVideo(m.id, { source: 'none' }))}>
                Remove video
              </button>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="More videos and downloads" description="Videos (.mp4, .mov) play one after another under the main video, in the order you add them. Other files are downloads." />
          <div className="space-y-3 p-5">
            {attachments.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {attachments.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
                    <a href={a.url} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold hover:text-brand-700">{a.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {a.filename} · {a.size}
                      </span>
                    </a>
                    <a href={a.url} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink" aria-label={`Download ${a.title}`}>
                      <Download className="size-4" />
                    </a>
                    <button type="button" onClick={() => exec(() => removeAttachment(a.id))} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Remove ${a.title}`}>
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No files yet.</p>
            )}
            <div>
              <label className="label" htmlFor="att-title">
                Title for the next video or file <span className="ml-1 text-xs font-normal text-muted">Optional</span>
              </label>
              <input id="att-title" className="input mb-2" value={attTitle} onChange={(e) => setAttTitle(e.target.value)} placeholder="e.g. How to assign a cleaner" />
              <UploadButton
                purpose="module_attachment"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.mp3,.m4a,.mp4,.mov,.m4v,.webm"
                label="Upload a file"
                size="sm"
                onUploaded={async (r) => {
                  const ok = await exec(() => addAttachment(m.id, r.mediaId, attTitle || r.filename))
                  if (ok !== undefined) setAttTitle('')
                }}
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Module quiz" />
          <div className="p-5 text-sm">
            <p className="text-muted">{knowledgeCheckCount ? `This module has ${knowledgeCheckCount} quiz questions. Each try asks some of them, and a new try asks different ones.` : 'No quiz questions for this module yet.'}</p>
            <Link href={`/admin/questions?module=${m.id}`} className="mt-2 inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
              Manage questions <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </Card>

        <Card className="border-red-100">
          <div className="p-5">
            <div className="text-sm font-semibold">Delete this module</div>
            <p className="mt-1 text-sm text-muted">{startedCount ? `${startedCount} candidates have progress here, so it can only be hidden.` : 'Removes the module, its video and files.'}</p>
            <Button variant="secondary" size="sm" className="mt-3 text-red-600" disabled={startedCount > 0} onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" /> Delete module
            </Button>
          </div>
        </Card>
      </div>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Delete “${m.title}”?`} description="This can’t be undone.">
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={pending}
            onClick={async () => {
              const r = await exec(() => deleteModule(m.id), { refresh: false })
              if (r !== undefined) router.replace('/admin/training')
            }}
          >
            {pending && <Spinner />} Delete
          </Button>
        </div>
      </Modal>
    </div>
  )
}
