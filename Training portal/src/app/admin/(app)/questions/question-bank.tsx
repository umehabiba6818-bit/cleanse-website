'use client'

import { useMemo, useState } from 'react'
import { CheckCircle2, HelpCircle, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import { Badge, Button, Card, EmptyState, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import type { QuestionOption } from '@/lib/db/schema'
import { deleteQuestion, importQuestions, saveQuestion, type QuestionInput } from '../_actions/content'
import { useAction } from '../_components/use-action'

type Q = QuestionInput & { id: string; explanation: string }

/** 64 <-> "1:04" */
const toClock = (sec: number | null | undefined) => (sec === null || sec === undefined ? '' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`)
const fromClock = (text: string) => {
  const m = /^\s*(\d{1,3}):([0-5]?\d)\s*$/.exec(text)
  return m ? +m[1] * 60 + +m[2] : null
}

const rid = () => Math.random().toString(36).slice(2, 10)

const blank = (moduleId: string): Q => ({
  id: '',
  kind: 'multiple_choice',
  text: '',
  options: [
    { id: rid(), text: '' },
    { id: rid(), text: '' },
    { id: rid(), text: '' },
    { id: rid(), text: '' },
  ],
  correctOptionId: '',
  explanation: '',
  videoAtSec: null,
  moduleId: moduleId || null,
  useInQuiz: true,
  useInKnowledgeCheck: !!moduleId,
  isActive: true,
})

export function QuestionBank({ questions, modules, canEdit, initialModule }: { questions: Q[]; modules: { id: string; title: string }[]; canEdit: boolean; initialModule: string }) {
  const [q, setQ] = useState('')
  const [mod, setMod] = useState(initialModule)
  const [use, setUse] = useState<'' | 'quiz' | 'check' | 'hidden'>('')
  const [editing, setEditing] = useState<Q | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Q | null>(null)
  const [file, setFile] = useState<{ name: string; json: string; count: number } | null>(null)
  const [importing, setImporting] = useState(false)
  const [requireQuiz, setRequireQuiz] = useState(true)
  const { exec, pending } = useAction()
  const modName = new Map(modules.map((m, i) => [m.id, `${i + 1}. ${m.title}`]))

  const list = useMemo(
    () =>
      questions.filter(
        (x) =>
          (!q || x.text.toLowerCase().includes(q.toLowerCase())) &&
          (!mod || x.moduleId === mod) &&
          (!use || (use === 'quiz' && x.useInQuiz && x.isActive) || (use === 'check' && x.useInKnowledgeCheck && x.isActive) || (use === 'hidden' && !x.isActive)),
      ),
    [questions, q, mod, use],
  )

  async function save(addAnother: boolean) {
    if (!editing) return
    const { id, ...input } = editing
    const r = await exec(() => saveQuestion(id || null, input))
    if (r) setEditing(addAnother ? { ...blank(editing.moduleId ?? ''), useInQuiz: editing.useInQuiz, useInKnowledgeCheck: editing.useInKnowledgeCheck } : null)
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <span className="sr-only">Search questions</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions" className="input h-10 pl-9" type="search" />
        </label>
        <select value={mod} onChange={(e) => setMod(e.target.value)} className="input h-10 w-auto text-sm" aria-label="Module">
          <option value="">Module: all</option>
          {modules.map((m, i) => (
            <option key={m.id} value={m.id}>
              {i + 1}. {m.title}
            </option>
          ))}
        </select>
        <select value={use} onChange={(e) => setUse(e.target.value as typeof use)} className="input h-10 w-auto text-sm" aria-label="Used in">
          <option value="">Used in: all</option>
          <option value="check">Module quizzes</option>
          <option value="quiz">Final quiz</option>
          <option value="hidden">Switched off</option>
        </select>
        <span className="text-sm text-muted">{list.length} shown</span>
        {canEdit && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setImporting(true)}>
              <Upload className="size-4" /> Add from a file
            </Button>
            <Button onClick={() => setEditing(blank(mod))}>
              <Plus className="size-4" /> Add question
            </Button>
          </div>
        )}
      </div>

      {list.length ? (
        <Card>
          <ul className="divide-y divide-line">
            {list.map((x) => (
              <li key={x.id} className={cx('group flex gap-4 px-5 py-4 sm:px-6', !x.isActive && 'bg-slate-50/70')}>
                <div className="min-w-0 flex-1">
                  <p className={cx('font-medium', !x.isActive && 'text-muted')}>{x.text}</p>
                  <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                    {x.options.map((o) => (
                      <li key={o.id} className={cx('flex items-center gap-1.5 text-sm', o.id === x.correctOptionId ? 'font-semibold text-emerald-700' : 'text-muted')}>
                        {o.id === x.correctOptionId ? <CheckCircle2 className="size-3.5 shrink-0" /> : <span className="size-3.5 shrink-0 rounded-full border border-slate-300" />}
                        {o.text}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {x.useInQuiz && <Badge tone="blue">Final quiz</Badge>}
                    {x.useInKnowledgeCheck && <Badge tone="teal">Module quiz</Badge>}
                    {x.moduleId && <Badge>{modName.get(x.moduleId) ?? 'Module'}</Badge>}
                    {!!x.videoAtSec && <Badge>Video {toClock(x.videoAtSec)}</Badge>}
                    {!x.isActive && <Badge tone="neutral">Off</Badge>}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-start gap-1">
                    <button onClick={() => setEditing({ ...x })} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-ink" aria-label="Edit question">
                      <Pencil className="size-4" />
                    </button>
                    <button onClick={() => setConfirmDelete(x)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete question">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState icon={<HelpCircle className="size-6" />} title={questions.length ? 'No questions match' : 'No questions yet'} action={canEdit && !questions.length && <Button onClick={() => setEditing(blank(mod))}>Add the first question</Button>}>
          {questions.length ? 'Try a different filter.' : 'Write questions based on your training content. Each one can be used in its module’s quiz, the final quiz, or both.'}
        </EmptyState>
      )}

      <Modal open={!!editing} onClose={() => !pending && setEditing(null)} title={editing?.id ? 'Edit question' : 'New question'} wide>
        {editing && <QuestionForm value={editing} onChange={setEditing} modules={modules} />}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setEditing(null)} disabled={pending}>
            Cancel
          </Button>
          {!editing?.id && (
            <Button variant="secondary" onClick={() => save(true)} disabled={pending}>
              Save and add another
            </Button>
          )}
          <Button onClick={() => save(false)} disabled={pending}>
            {pending && <Spinner />} Save question
          </Button>
        </div>
      </Modal>

      <Modal open={importing} onClose={() => !pending && setImporting(false)} title="Add questions from a file" description="Use a question file (.json). Questions that are already here are skipped.">
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-4 text-sm hover:border-brand-300 hover:bg-brand-50/40">
          <Upload className="size-5 shrink-0 text-brand-600" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{file?.name ?? 'Choose the file'}</span>
            {file && <span className="text-muted">{file.count ? `${file.count} questions` : 'No questions found in this file'}</span>}
          </span>
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const json = await f.text()
              let count = 0
              try {
                count = JSON.parse(json.replace(/^\uFEFF/, '')).questions?.length ?? 0
              } catch {
                /* shown as 0 questions */
              }
              setFile({ name: f.name, json, count })
            }}
          />
        </label>
        <label className="mt-4 flex items-start gap-2.5 text-sm">
          <input type="checkbox" checked={requireQuiz} onChange={(e) => setRequireQuiz(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
          <span>Candidates must pass these modules’ quizzes before the next module opens</span>
        </label>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setImporting(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            disabled={pending || !file?.count}
            onClick={async () => {
              const r = await exec(() => importQuestions(file!.json, requireQuiz))
              if (r) {
                setImporting(false)
                setFile(null)
              }
            }}
          >
            {pending && <Spinner />} Add questions
          </Button>
        </div>
      </Modal>

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete this question?" description="Past quiz attempts keep their copy, so scores already given don’t change.">
        <p className="rounded-xl bg-slate-50 p-3 text-sm">{confirmDelete?.text}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={pending}
            onClick={async () => {
              const r = await exec(() => deleteQuestion(confirmDelete!.id))
              if (r !== undefined) setConfirmDelete(null)
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </>
  )
}

function QuestionForm({ value: v, onChange, modules }: { value: Q; onChange: (q: Q) => void; modules: { id: string; title: string }[] }) {
  const set = <K extends keyof Q>(k: K, val: Q[K]) => onChange({ ...v, [k]: val })
  const opts: QuestionOption[] = v.kind === 'true_false' ? [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }] : v.options
  return (
    <div className="space-y-5">
      <div>
        <label className="label" htmlFor="q-text">
          Question
        </label>
        <textarea id="q-text" rows={2} className="input min-h-0 py-2.5" value={v.text} onChange={(e) => set('text', e.target.value)} autoFocus />
      </div>
      <div className="inline-flex rounded-xl border border-line bg-slate-50 p-1">
        {(['multiple_choice', 'true_false'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onChange({ ...v, kind: k, correctOptionId: k === 'true_false' ? (v.correctOptionId === 'false' ? 'false' : 'true') : '' })}
            className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold', v.kind === k ? 'bg-white shadow-sm' : 'text-muted hover:text-ink')}
          >
            {k === 'multiple_choice' ? 'Multiple choice' : 'True / false'}
          </button>
        ))}
      </div>
      <fieldset>
        <legend className="label">Answers · select the correct one</legend>
        <ul className="space-y-2">
          {opts.map((o, i) => (
            <li key={o.id} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct"
                checked={v.correctOptionId === o.id}
                onChange={() => set('correctOptionId', o.id)}
                className="size-4 accent-emerald-600"
                aria-label={`Mark answer ${i + 1} correct`}
              />
              {v.kind === 'true_false' ? (
                <span className="text-sm font-medium">{o.text}</span>
              ) : (
                <>
                  <input
                    className={cx('input h-10', v.correctOptionId === o.id && 'border-emerald-300 bg-emerald-50/50')}
                    value={o.text}
                    placeholder={`Answer ${i + 1}`}
                    onChange={(e) => set('options', v.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)))}
                    aria-label={`Answer ${i + 1}`}
                  />
                  {v.options.length > 2 && (
                    <button type="button" onClick={() => set('options', v.options.filter((x) => x.id !== o.id))} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label={`Remove answer ${i + 1}`}>
                      <X className="size-4" />
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        {v.kind === 'multiple_choice' && v.options.length < 6 && (
          <button type="button" onClick={() => set('options', [...v.options, { id: rid(), text: '' }])} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
            <Plus className="size-3.5" /> Add answer
          </button>
        )}
      </fieldset>
      <div>
        <label className="label" htmlFor="q-exp">
          Explanation <span className="ml-1 text-xs font-normal text-muted">Optional</span>
        </label>
        <input id="q-exp" className="input" value={v.explanation} onChange={(e) => set('explanation', e.target.value)} placeholder="Why the answer is right. Shown after the module quiz, never in the final quiz." />
      </div>
      <div>
        <label className="label" htmlFor="q-at">
          Video time <span className="ml-1 text-xs font-normal text-muted">Optional</span>
        </label>
        <input id="q-at" className="input w-32" defaultValue={toClock(v.videoAtSec)} onChange={(e) => set('videoAtSec', fromClock(e.target.value))} placeholder="1:04" inputMode="numeric" aria-describedby="q-at-hint" />
        <p id="q-at-hint" className="mt-1.5 text-xs text-muted">Where the module’s video answers this. Candidates who get it wrong can jump there. Check it again when you replace the video.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="q-mod">
            Module <span className="ml-1 text-xs font-normal text-muted">Needed for module quizzes</span>
          </label>
          <select id="q-mod" className="input" value={v.moduleId ?? ''} onChange={(e) => set('moduleId', e.target.value || null)}>
            <option value="">None</option>
            {modules.map((m, i) => (
              <option key={m.id} value={m.id}>
                {i + 1}. {m.title}
              </option>
            ))}
          </select>
        </div>
        <fieldset className="space-y-2 pt-1">
          <legend className="label">Use in</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={v.useInQuiz} onChange={(e) => set('useInQuiz', e.target.checked)} className="size-4 accent-brand-600" /> The final quiz
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={v.useInKnowledgeCheck} onChange={(e) => set('useInKnowledgeCheck', e.target.checked)} className="size-4 accent-brand-600" /> The module’s own quiz
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={v.isActive} onChange={(e) => set('isActive', e.target.checked)} className="size-4 accent-brand-600" /> Active
          </label>
        </fieldset>
      </div>
    </div>
  )
}
