import { withBase } from '../base-path'

/**
 * Hands-on tasks with made-up clients, done after a module's quiz.
 * "Create a draft booking" has its own page (public/practice/draft-booking.html, a practice copy of the app);
 * the others share public/practice/task.html. The pages hold no answers: they send what the candidate
 * entered to /api/practice/<key>, which checks it on the server (src/lib/practice).
 */
export const PRACTICE_TASKS = {
  'service-match': {
    title: 'Match clients to the right service',
    module: 'Welcome to Cleanse Co',
    description: 'New clients text the business line. Pick the right service or the right reply for each one. The portal checks your answers.',
  },
  'shift-plan': {
    title: 'Run your shift',
    module: 'The sales rep role',
    description: 'Put the parts of your shift and of a booking in the right order, and handle what comes up. The portal checks your answers.',
  },
  'team-tools': {
    title: 'Use the right tool and channel',
    module: 'Tools we use',
    description: 'Sign in, ask the team and find what you need in a practice copy of our Discord. The portal checks your answers.',
  },
  'draft-booking': {
    title: 'Create a draft booking',
    module: 'The Cleanse Co app: overview',
    description: 'A new client texts the business line. Create her booking in a practice copy of the Cleanse Co app, the way the video showed you. The portal checks your work.',
  },
  'ringcentral-texts': {
    title: 'Send the confirmation and payment texts',
    module: 'RingCentral',
    description: 'Fill in a new client’s confirmation text, then work out what she pays after the job. The portal checks your answers.',
  },
  'complaint-chat': {
    title: 'Handle a complaint',
    module: 'Handling complaints',
    description: 'An unhappy client texts after her cleaning. Reply to her and handle the complaint step by step. The portal checks your answers.',
  },
  'price-situations': {
    title: 'Quote the right price',
    module: 'Important details',
    description: 'Clients ask about prices, discounts and cancellations. Give the right answer to each one. The portal checks your answers.',
  },
  'practice-call': {
    title: 'Take a practice call',
    module: 'Scripts and templates',
    description: 'A new client calls. Pick what you say at each point of the call, then put the steps after the call in order. The portal checks your answers.',
  },
} as const

export type PracticeTaskKey = keyof typeof PRACTICE_TASKS

export const isPracticeTask = (k: string | null | undefined): k is PracticeTaskKey => !!k && Object.hasOwn(PRACTICE_TASKS, k)

export const practicePageUrl = (task: PracticeTaskKey, moduleId: string) =>
  task === 'draft-booking'
    ? withBase(`/practice/draft-booking.html?m=${encodeURIComponent(moduleId)}`)
    : withBase(`/practice/task.html?t=${task}&m=${encodeURIComponent(moduleId)}`)
