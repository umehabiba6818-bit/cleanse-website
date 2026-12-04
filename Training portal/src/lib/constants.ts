import type { Stage } from './db/schema'

export type { Stage }

export const STAGES: Stage[] = ['applied', 'training', 'tests_submitted', 'interview', 'hired', 'rejected', 'on_hold']

export const STAGE_LABELS: Record<Stage, string> = {
  applied: 'Applied',
  training: 'Training',
  tests_submitted: 'Tests submitted',
  interview: 'Interview',
  hired: 'Hired',
  rejected: 'Rejected',
  on_hold: 'On hold',
}

/** Board columns. Rejected and On hold share the last column, as in the spec (each has its own drop zone). */
export const BOARD_COLUMNS: { id: string; label: string; stages: Stage[] }[] = [
  { id: 'applied', label: 'Applied', stages: ['applied'] },
  { id: 'training', label: 'Training', stages: ['training'] },
  { id: 'tests_submitted', label: 'Tests submitted', stages: ['tests_submitted'] },
  { id: 'interview', label: 'Interview', stages: ['interview'] },
  { id: 'hired', label: 'Hired', stages: ['hired'] },
  { id: 'closed', label: 'Rejected / On hold', stages: ['rejected', 'on_hold'] },
]

export const AVAILABILITY_OPTIONS = [
  { value: 'mornings', label: 'Mornings' },
  { value: 'afternoons', label: 'Afternoons' },
  { value: 'evenings', label: 'Evenings' },
  { value: 'weekends', label: 'Weekends' },
] as const

/** Candidate-facing journey steps (shown on the status page). */
export const JOURNEY = [
  { key: 'apply', label: 'Apply', detail: 'Form + intro recording' },
  { key: 'train', label: 'Train', detail: 'Self-paced video modules' },
  { key: 'test', label: 'Test', detail: 'Quiz + roleplay' },
  { key: 'interview', label: 'Interview', detail: 'Book your own slot' },
] as const

export const STAGES_WITH_TRAINING_ACCESS: Stage[] = ['training', 'tests_submitted', 'interview', 'hired']

export const RECORDING_EXTENSIONS = ['mp4', 'mov', 'webm', 'm4a', 'mp3']
export const RESUME_EXTENSIONS = ['pdf', 'doc', 'docx']
export const RESUME_MAX_BYTES = 5 * 1024 * 1024

export const RATING_CRITERIA = [
  { key: 'tone', label: 'Tone' },
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'problemSolving', label: 'Problem-solving' },
] as const
