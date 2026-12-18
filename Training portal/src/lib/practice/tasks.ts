import { withBase } from '../base-path'

/**
 * Hands-on tasks in a practice copy of the Cleanse Co app, done after a module's quiz.
 * Each task's page is public/practice/<key>.html (made-up clients only). The page holds no answers:
 * it sends what the candidate entered to /api/practice/<key>, which checks it on the server (see check.ts).
 */
export const PRACTICE_TASKS = {
  'draft-booking': {
    title: 'Create a draft booking',
    description: 'A new client texts the business line. Create her booking in a practice copy of the Cleanse Co app, the way the video showed you. The portal checks your work.',
  },
} as const

export type PracticeTaskKey = keyof typeof PRACTICE_TASKS

export const isPracticeTask = (k: string | null | undefined): k is PracticeTaskKey => !!k && Object.hasOwn(PRACTICE_TASKS, k)

export const practicePageUrl = (task: PracticeTaskKey, moduleId: string) => withBase(`/practice/${task}.html?m=${encodeURIComponent(moduleId)}`)
