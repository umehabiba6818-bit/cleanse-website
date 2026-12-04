import { redirect } from 'next/navigation'
import { requireCandidatePage } from '@/lib/auth/guards'
import { quizStatus } from '@/lib/quiz'
import { QuizRunner } from './quiz-runner'

export default async function QuizPage() {
  const c = await requireCandidatePage()
  if (c.stage !== 'training' || !c.trainingCompletedAt) redirect('/portal/tests')
  const q = await quizStatus(c.id)
  const a = q.inProgress
  if (!a) redirect('/portal/tests')
  return (
    <QuizRunner
      attemptId={a.id}
      // Correct answers are never sent to the browser.
      items={a.items.map((i) => ({ questionId: i.questionId, text: i.text, options: i.options }))}
      initialAnswers={a.answers}
      remainingMs={Math.max(0, a.expiresAt.getTime() - Date.now())}
      passMark={a.passMark}
    />
  )
}
