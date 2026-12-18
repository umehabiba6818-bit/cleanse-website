'use server'

import { revalidatePath } from 'next/cache'
import { and, asc, eq, inArray, max } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/lib/db'
import { media, moduleAttachments, moduleProgress, modules, questions, roleplayResponses, scenarios, type QuestionOption } from '@/lib/db/schema'
import { requireAdmin } from '@/lib/auth/guards'
import { run, str, UserError } from '@/lib/action'
import { audit } from '@/lib/audit'
import { isPracticeTask } from '@/lib/practice/tasks'
import { deleteMedia } from '@/lib/media'
import { parseVideoUrl } from '@/lib/video-url'

function refresh() {
  revalidatePath('/admin', 'layout')
  revalidatePath('/portal', 'layout')
}

async function admin() {
  const a = await requireAdmin('content.manage')
  return { id: a.id, name: a.name }
}

/* ------------------------------------------------------------------ */
/* Modules                                                             */
/* ------------------------------------------------------------------ */

export type ModuleInput = {
  title: string
  objectives: string
  summary: string
  checklist: string[]
  requireKnowledgeCheck: boolean
  /** A key from PRACTICE_TASKS, or null for none. */
  practiceTask: string | null
  isActive: boolean
}

export async function saveModule(id: string | null, input: ModuleInput) {
  return run(async () => {
    const a = await admin()
    const title = str(input.title, 200)
    if (!title) throw new UserError('Give the module a title.')
    const values = {
      title,
      objectives: str(input.objectives, 5000),
      summary: str(input.summary, 20000),
      checklist: (input.checklist || []).map((c) => str(c, 300)).filter(Boolean).slice(0, 30),
      requireKnowledgeCheck: !!input.requireKnowledgeCheck,
      practiceTask: isPracticeTask(input.practiceTask) ? input.practiceTask : null,
      isActive: !!input.isActive,
      updatedAt: new Date(),
    }
    const db = await getDb()
    let moduleId = id
    if (id) {
      const res = await db.update(modules).set(values).where(eq(modules.id, id)).returning({ id: modules.id })
      if (!res.length) throw new UserError('Module not found.')
    } else {
      const [{ pos }] = await db.select({ pos: max(modules.position) }).from(modules)
      const [row] = await db
        .insert(modules)
        .values({ ...values, position: (pos ?? 0) + 1 })
        .returning({ id: modules.id })
      moduleId = row.id
    }
    await audit(a, id ? 'module.updated' : 'module.created', 'module', moduleId!)
    refresh()
    return { id: moduleId! }
  }, 'Module saved')
}

export async function setModuleVideo(id: string, input: { source: 'none' | 'upload' | 'youtube' | 'vimeo'; mediaId?: string | null; url?: string | null; durationSec?: number | null }) {
  return run(async () => {
    const a = await admin()
    const db = await getDb()
    const [m] = await db.select().from(modules).where(eq(modules.id, id))
    if (!m) throw new UserError('Module not found.')
    const patch: Partial<typeof modules.$inferInsert> = { videoSource: input.source, updatedAt: new Date() }
    if (input.source === 'upload') {
      if (!input.mediaId) throw new UserError('Upload a video first.')
      const [file] = await db.select().from(media).where(eq(media.id, input.mediaId))
      if (!file || file.purpose !== 'module_video' || file.status !== 'ready') throw new UserError('That upload is not finished.')
      patch.videoMediaId = file.id
      patch.videoUrl = null
      patch.videoDurationSec = file.durationSec ?? (input.durationSec && input.durationSec > 0 ? input.durationSec : null)
    } else if (input.source === 'youtube' || input.source === 'vimeo') {
      const url = str(input.url, 500)
      if (!parseVideoUrl(input.source, url)) throw new UserError(`That doesn't look like a ${input.source === 'youtube' ? 'YouTube' : 'Vimeo'} video link.`)
      patch.videoUrl = url
      patch.videoMediaId = null
      // The real length is reported by the player the first time it loads.
      patch.videoDurationSec = null
    } else {
      patch.videoMediaId = null
      patch.videoUrl = null
      patch.videoDurationSec = null
    }
    await db.update(modules).set(patch).where(eq(modules.id, id))
    // Remove the old uploaded file if it was replaced.
    if (m.videoMediaId && m.videoMediaId !== patch.videoMediaId) await deleteMedia(m.videoMediaId).catch(() => {})
    await audit(a, 'module.video_changed', 'module', id, { source: input.source })
    refresh()
    return null
  }, 'Video saved')
}

export async function reorderModules(ids: string[]) {
  return run(async () => {
    const a = await admin()
    const db = await getDb()
    for (let i = 0; i < ids.length; i++) await db.update(modules).set({ position: i + 1 }).where(eq(modules.id, ids[i]))
    await audit(a, 'module.reordered', 'module')
    refresh()
    return null
  }, 'Order saved')
}

export async function deleteModule(id: string) {
  return run(async () => {
    const a = await admin()
    const db = await getDb()
    const [m] = await db.select().from(modules).where(eq(modules.id, id))
    if (!m) throw new UserError('Module not found.')
    const started = await db.$count(moduleProgress, eq(moduleProgress.moduleId, id))
    if (started > 0) throw new UserError('Candidates have progress on this module. Hide it instead, so their history stays intact.')
    const files = await db.select({ id: moduleAttachments.mediaId }).from(moduleAttachments).where(eq(moduleAttachments.moduleId, id))
    await db.delete(modules).where(eq(modules.id, id))
    for (const f of files) await deleteMedia(f.id).catch(() => {})
    if (m.videoMediaId) await deleteMedia(m.videoMediaId).catch(() => {})
    // Close the gap in positions.
    const rest = await db.select({ id: modules.id }).from(modules).orderBy(asc(modules.position))
    for (let i = 0; i < rest.length; i++) await db.update(modules).set({ position: i + 1 }).where(eq(modules.id, rest[i].id))
    await audit(a, 'module.deleted', 'module', id, { title: m.title })
    refresh()
    return null
  }, 'Module deleted')
}

export async function addAttachment(moduleId: string, mediaId: string, title: string) {
  return run(async () => {
    const a = await admin()
    const db = await getDb()
    const [file] = await db.select().from(media).where(eq(media.id, mediaId))
    if (!file || file.purpose !== 'module_attachment' || file.status !== 'ready') throw new UserError('That upload is not finished.')
    const [{ pos }] = await db.select({ pos: max(moduleAttachments.position) }).from(moduleAttachments).where(eq(moduleAttachments.moduleId, moduleId))
    await db.insert(moduleAttachments).values({ moduleId, mediaId, title: str(title, 200) || file.originalFilename, position: (pos ?? 0) + 1 })
    await audit(a, 'module.attachment_added', 'module', moduleId)
    refresh()
    return null
  }, 'File added')
}

export async function removeAttachment(id: string) {
  return run(async () => {
    const a = await admin()
    const db = await getDb()
    const [row] = await db.delete(moduleAttachments).where(eq(moduleAttachments.id, id)).returning()
    if (row) {
      await deleteMedia(row.mediaId).catch(() => {})
      await audit(a, 'module.attachment_removed', 'module', row.moduleId)
    }
    refresh()
    return null
  }, 'File removed')
}

/* ------------------------------------------------------------------ */
/* Questions                                                           */
/* ------------------------------------------------------------------ */

export type QuestionInput = {
  kind: 'multiple_choice' | 'true_false'
  text: string
  options: QuestionOption[]
  correctOptionId: string
  explanation?: string
  /** Second of the module's video that answers it. */
  videoAtSec?: number | null
  moduleId?: string | null
  useInQuiz: boolean
  useInKnowledgeCheck: boolean
  isActive: boolean
}

const videoSecond = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 36000 ? Math.floor(v) : null)

export async function saveQuestion(id: string | null, input: QuestionInput) {
  return run(async () => {
    const a = await admin()
    const text = str(input.text, 1000)
    if (!text) throw new UserError('Write the question.')
    const kind = input.kind === 'true_false' ? 'true_false' : 'multiple_choice'
    let options = (input.options || [])
      .map((o) => ({ id: str(o.id, 40) || crypto.randomUUID().slice(0, 8), text: str(o.text, 500) }))
      .filter((o) => o.text)
    if (kind === 'true_false') options = [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }]
    if (options.length < 2) throw new UserError('Add at least two answers.')
    if (options.length > 6) throw new UserError('Use at most six answers.')
    if (new Set(options.map((o) => o.id)).size !== options.length) throw new UserError('Answers must be unique.')
    if (!options.some((o) => o.id === input.correctOptionId)) throw new UserError('Mark the correct answer.')
    if (!input.useInQuiz && !input.useInKnowledgeCheck) throw new UserError('Use the question in the module quiz, the final quiz, or both.')
    const db = await getDb()
    let moduleId: string | null = null
    if (input.moduleId) {
      const [m] = await db.select({ id: modules.id }).from(modules).where(eq(modules.id, input.moduleId))
      moduleId = m?.id ?? null
    }
    if (input.useInKnowledgeCheck && !moduleId) throw new UserError('Pick the module whose quiz should use this question.')
    const values = {
      kind,
      text,
      options,
      correctOptionId: input.correctOptionId,
      explanation: str(input.explanation, 2000) || null,
      videoAtSec: videoSecond(input.videoAtSec),
      moduleId,
      useInQuiz: !!input.useInQuiz,
      useInKnowledgeCheck: !!input.useInKnowledgeCheck,
      isActive: !!input.isActive,
      updatedAt: new Date(),
    } as const
    let qid = id
    if (id) {
      const res = await db.update(questions).set(values).where(eq(questions.id, id)).returning({ id: questions.id })
      if (!res.length) throw new UserError('Question not found.')
    } else {
      const [row] = await db.insert(questions).values(values).returning({ id: questions.id })
      qid = row.id
    }
    await audit(a, id ? 'question.updated' : 'question.created', 'question', qid!)
    refresh()
    return { id: qid! }
  }, 'Question saved')
}

const ImportFile = z.object({
  questions: z
    .array(
      z.object({
        module: z.string().trim().min(1).max(200),
        question: z.string().trim().min(1).max(1000),
        answers: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
        correct: z.number().int().min(1),
        explanation: z.string().trim().max(2000).optional(),
        videoAt: z.number().min(0).max(36000).nullish(),
      }),
    )
    .min(1)
    .max(1000),
})

/**
 * Adds module quiz questions from a file: { "questions": [{ module, question, answers, correct (1 = the first answer), explanation, videoAt }] }.
 * Modules are matched by title. A question its module already has is skipped, so the same file can be added twice.
 */
export async function importQuestions(json: string, requireQuiz: boolean) {
  return run(async () => {
    const a = await admin()
    let raw: unknown
    try {
      raw = JSON.parse(String(json).replace(/^\uFEFF/, ''))
    } catch {
      throw new UserError('That file is not a question file.')
    }
    const parsed = ImportFile.safeParse(raw)
    if (!parsed.success) {
      const at = parsed.error.issues[0]?.path
      throw new UserError(at?.[0] === 'questions' && typeof at[1] === 'number' ? `Question ${at[1] + 1} in the file is not complete.` : 'That file is not a question file.')
    }
    const list = parsed.data.questions
    const bad = list.findIndex((q) => q.correct > q.answers.length)
    if (bad >= 0) throw new UserError(`Question ${bad + 1} in the file has no correct answer.`)
    const db = await getDb()
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
    const mods = await db.select({ id: modules.id, title: modules.title }).from(modules)
    const byTitle = new Map(mods.map((m) => [norm(m.title), m.id]))
    const missing = [...new Set(list.map((q) => q.module).filter((t) => !byTitle.has(norm(t))))]
    if (missing.length) throw new UserError(`No module is called ${missing.map((t) => `"${t}"`).join(', ')}. Add it under Training first, with the same title.`)
    const have = new Set((await db.select({ m: questions.moduleId, t: questions.text }).from(questions)).map((q) => `${q.m}|${norm(q.t)}`))
    const touched = new Set<string>()
    const rows: (typeof questions.$inferInsert)[] = []
    for (const q of list) {
      const moduleId = byTitle.get(norm(q.module))!
      touched.add(moduleId)
      const key = `${moduleId}|${norm(q.question)}`
      if (have.has(key)) continue
      have.add(key)
      const options = q.answers.map((text) => ({ id: crypto.randomUUID().slice(0, 8), text }))
      rows.push({
        kind: 'multiple_choice',
        text: q.question,
        options,
        correctOptionId: options[q.correct - 1].id,
        explanation: q.explanation || null,
        videoAtSec: videoSecond(q.videoAt),
        moduleId,
        useInQuiz: false,
        useInKnowledgeCheck: true,
      })
    }
    await db.transaction(async (tx) => {
      if (rows.length) await tx.insert(questions).values(rows)
      if (requireQuiz) await tx.update(modules).set({ requireKnowledgeCheck: true, updatedAt: new Date() }).where(inArray(modules.id, [...touched]))
    })
    await audit(a, 'question.imported', 'question', '', { added: rows.length, skipped: list.length - rows.length })
    refresh()
    return { added: rows.length, skipped: list.length - rows.length }
  }, 'Questions added')
}

export async function deleteQuestion(id: string) {
  return run(async () => {
    const a = await admin()
    const db = await getDb()
    // Past quiz attempts keep their own copy of each question, so deleting is safe.
    await db.delete(questions).where(eq(questions.id, id))
    await audit(a, 'question.deleted', 'question', id)
    refresh()
    return null
  }, 'Question deleted')
}

/* ------------------------------------------------------------------ */
/* Roleplay scenarios                                                  */
/* ------------------------------------------------------------------ */

export type ScenarioInput = {
  title: string
  prompt: string
  responseType: 'record' | 'text'
  maxDurationSec: number
  attachmentMediaId?: string | null
  isActive: boolean
}

export async function saveScenario(id: string | null, input: ScenarioInput) {
  return run(async () => {
    const a = await admin()
    const title = str(input.title, 200)
    const prompt = str(input.prompt, 5000)
    if (!title) throw new UserError('Give the scenario a title.')
    if (!prompt) throw new UserError('Write the scenario the candidate will respond to.')
    const responseType = input.responseType === 'text' ? 'text' : 'record'
    const maxDurationSec = Math.round(Number(input.maxDurationSec) || 120)
    if (responseType === 'record' && !(maxDurationSec >= 30 && maxDurationSec <= 600)) throw new UserError('Maximum length must be between 30 seconds and 10 minutes.')
    const db = await getDb()
    let attachmentMediaId: string | null = null
    if (input.attachmentMediaId) {
      const [file] = await db.select().from(media).where(eq(media.id, input.attachmentMediaId))
      if (!file || file.purpose !== 'scenario_attachment' || file.status !== 'ready') throw new UserError('That upload is not finished.')
      attachmentMediaId = file.id
    }
    const values = { title, prompt, responseType, maxDurationSec, attachmentMediaId, isActive: !!input.isActive, updatedAt: new Date() } as const
    let sid = id
    if (id) {
      const [old] = await db.select().from(scenarios).where(eq(scenarios.id, id))
      if (!old) throw new UserError('Scenario not found.')
      await db.update(scenarios).set(values).where(eq(scenarios.id, id))
      if (old.attachmentMediaId && old.attachmentMediaId !== attachmentMediaId) await deleteMedia(old.attachmentMediaId).catch(() => {})
    } else {
      const [{ pos }] = await db.select({ pos: max(scenarios.position) }).from(scenarios)
      const [row] = await db
        .insert(scenarios)
        .values({ ...values, position: (pos ?? 0) + 1 })
        .returning({ id: scenarios.id })
      sid = row.id
    }
    await audit(a, id ? 'scenario.updated' : 'scenario.created', 'scenario', sid!)
    refresh()
    return { id: sid! }
  }, 'Scenario saved')
}

export async function reorderScenarios(ids: string[]) {
  return run(async () => {
    const a = await admin()
    const db = await getDb()
    for (let i = 0; i < ids.length; i++) await db.update(scenarios).set({ position: i + 1 }).where(eq(scenarios.id, ids[i]))
    await audit(a, 'scenario.reordered', 'scenario')
    refresh()
    return null
  }, 'Order saved')
}

export async function deleteScenario(id: string) {
  return run(async () => {
    const a = await admin()
    const db = await getDb()
    const answered = await db.$count(roleplayResponses, and(eq(roleplayResponses.scenarioId, id)))
    if (answered > 0) throw new UserError('Candidates have answered this scenario. Hide it instead, so their answers stay available for grading.')
    const [row] = await db.delete(scenarios).where(eq(scenarios.id, id)).returning()
    if (row?.attachmentMediaId) await deleteMedia(row.attachmentMediaId).catch(() => {})
    await audit(a, 'scenario.deleted', 'scenario', id)
    refresh()
    return null
  }, 'Scenario deleted')
}
