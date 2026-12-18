import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { currentCandidate } from '@/lib/auth/session'
import { withBase } from '@/lib/base-path'
import { STAGES_WITH_TRAINING_ACCESS } from '@/lib/constants'
import { finishModule, moduleBlocker } from '@/lib/module-quiz'
import { anchorOk, checkPractice, recordPractice, torontoToday } from '@/lib/practice'
import { publicScenario } from '@/lib/practice/scenarios'
import { isPracticeTask, PRACTICE_TASKS, type PracticeTaskKey } from '@/lib/practice/tasks'
import { getSetting } from '@/lib/settings'
import { trainingState } from '@/lib/training'

/**
 * The practice page (public/practice/<task>.html) talks to this route.
 * GET: who is signed in, the date the made-up messages are built from, and whether the task is open.
 * POST: checks what the candidate entered in the practice app; passing finishes the module.
 */

type Params = { params: Promise<{ task: string }> }
const err = (error: string, status: number, back = withBase('/portal/training')) => Response.json({ error, back }, { status })

async function load(task: string, moduleId: string | null) {
  if (!isPracticeTask(task)) return { res: err('This practice task doesn’t exist.', 404) }
  const c = await currentCandidate()
  if (!c) return { res: err('Please sign in again.', 401, withBase('/login')) }
  if (!STAGES_WITH_TRAINING_ACCESS.includes(c.stage)) return { res: err('Training is not open for you right now.', 403, withBase('/portal')) }
  const t = await trainingState(c.id)
  const ms = t.modules.find((m) => m.module.id === moduleId && m.practiceTask === task)
  if (!ms || !ms.unlocked) return { res: err('This practice task is locked.', 403) }
  const back = withBase(`/portal/training/${ms.module.id}`)
  const threshold = Number(await getSetting('watch_threshold_percent'))
  // Video and quiz first; a module finished earlier stays open for practice.
  const blocked = ms.completed ? null : moduleBlocker(ms, threshold, { ignorePractice: true })
  if (blocked) return { res: err(blocked, 403, back) }
  return { c, t, ms, back, task: task as PracticeTaskKey, me: c.fullName.trim().slice(0, 40) || 'You' }
}

export async function GET(req: Request, { params }: Params) {
  const { task } = await params
  const r = await load(task, new URL(req.url).searchParams.get('m'))
  if ('res' in r) return r.res
  return Response.json({
    me: r.me,
    anchor: torontoToday(),
    passed: !!r.ms.progress?.practicePassedAt,
    module: { number: r.ms.index + 1, title: r.ms.module.title },
    back: r.back,
    title: PRACTICE_TASKS[r.task].title,
    task: r.task === 'draft-booking' ? null : publicScenario(r.task, r.me),
  })
}

const Body = z.object({ moduleId: z.string().min(1).max(64), anchor: z.string().max(10), state: z.record(z.string(), z.unknown()) })

export async function POST(req: Request, { params }: Params) {
  const { task } = await params
  const raw = await req.text().catch(() => '')
  if (raw.length > 60000) return err('Your answers are too long. Shorten the notes and try again.', 413)
  const body = Body.safeParse((() => { try { return JSON.parse(raw) } catch { return null } })())
  if (!body.success) return err('Something went wrong. Reload the page and try again.', 400)
  const r = await load(task, body.data.moduleId)
  if ('res' in r) return r.res
  if (!anchorOk(body.data.anchor)) return err('This page is out of date. Reload it to get a fresh task.', 409, r.back)
  const checks = checkPractice(r.task, body.data.state, { me: r.me, anchor: body.data.anchor })
  if (!checks) return err('Something went wrong. Reload the page and try again.', 400)
  const passed = checks.every((x) => x.ok)

  // Only a candidate in training changes their progress; others can still practice.
  let completed = r.ms.completed
  let allComplete = false
  if (r.c.stage === 'training') {
    await recordPractice(r.c.id, r.ms.module.id, r.task, body.data.state, checks)
    if (passed && !r.ms.completed) {
      const threshold = Number(await getSetting('watch_threshold_percent'))
      if (!moduleBlocker(r.ms, threshold, { ignorePractice: true })) {
        const done = await finishModule(r.c, r.ms)
        completed = true
        allComplete = done.allComplete
      }
    }
    revalidatePath('/portal', 'layout')
  }
  const next = r.t.modules.find((m) => m.index === r.ms.index + 1)
  return Response.json({
    checks,
    passed,
    right: checks.filter((x) => x.ok).length,
    total: checks.length,
    completed,
    allComplete,
    back: r.back,
    next: completed ? (next ? { href: withBase(`/portal/training/${next.module.id}`), title: next.module.title } : { href: withBase('/portal/tests'), title: 'Your tests' }) : null,
  })
}
