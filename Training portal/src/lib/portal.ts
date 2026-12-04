import 'server-only'
import type { Candidate } from './auth/session'
import { getSetting } from './settings'
import type { Stage } from './constants'

/**
 * What a candidate can see. Candidates only ever see what is unlocked for their current stage.
 * A rejection is shown only once its (optionally delayed) email time has passed.
 */
export async function visibleStage(c: Candidate): Promise<Stage> {
  if (c.stage !== 'rejected') return c.stage
  const delay = Number(await getSetting('rejection_email_delay_hours')) || 0
  if (Date.now() < c.stageChangedAt.getTime() + delay * 3600_000) return 'applied'
  return 'rejected'
}

export function portalSections(c: Candidate, stage: Stage) {
  const training = ['training', 'tests_submitted', 'interview', 'hired'].includes(stage)
  const tests = (stage === 'training' && !!c.trainingCompletedAt) || ['tests_submitted', 'interview', 'hired'].includes(stage)
  const interview = ['interview', 'hired'].includes(stage)
  return { training, tests, interview }
}
