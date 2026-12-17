import { asc, desc } from 'drizzle-orm'
import { requireAdminPage, adminCan } from '@/lib/auth/guards'
import { getDb } from '@/lib/db'
import { modules, questions } from '@/lib/db/schema'
import { getSettings } from '@/lib/settings'
import { Alert, PageHeader } from '@/components/ui'
import { QuestionBank } from './question-bank'

export const metadata = { title: 'Quiz questions' }

export default async function QuestionsPage(props: { searchParams: Promise<{ module?: string }> }) {
  const admin = await requireAdminPage('candidates.view')
  const canEdit = await adminCan(admin, 'content.manage')
  const { module } = await props.searchParams
  const db = await getDb()
  const s = await getSettings()
  const [qs, mods] = await Promise.all([
    db.select().from(questions).orderBy(desc(questions.createdAt)),
    db.select({ id: modules.id, title: modules.title, position: modules.position }).from(modules).orderBy(asc(modules.position)),
  ])
  const quizBank = qs.filter((q) => q.useInQuiz && q.isActive).length
  return (
    <div>
      <PageHeader
        title="Quiz questions"
        description={`The final quiz draws ${s.quiz_question_count} random questions from the bank, in random order, with a ${s.quiz_time_limit_minutes}-minute limit and a ${s.quiz_pass_mark}% pass mark. Each module’s own quiz asks ${s.module_quiz_question_count} of that module’s questions, with a ${s.module_quiz_pass_mark}% pass mark.`}
      />
      {s.quiz_enabled && quizBank === 0 && (
        <Alert tone="warning" title="The final quiz has no questions" className="mb-5">
          Until you add questions, candidates skip the quiz and only the roleplays are required.
        </Alert>
      )}
      {s.quiz_enabled && quizBank > 0 && quizBank < Number(s.quiz_question_count) && (
        <Alert tone="info" className="mb-5">
          The bank has {quizBank} active quiz questions, fewer than the {s.quiz_question_count} per quiz. Each quiz uses all {quizBank}.
        </Alert>
      )}
      <QuestionBank
        questions={qs.map((q) => ({
          id: q.id,
          kind: q.kind,
          text: q.text,
          options: q.options,
          correctOptionId: q.correctOptionId,
          explanation: q.explanation ?? '',
          videoAtSec: q.videoAtSec,
          moduleId: q.moduleId,
          useInQuiz: q.useInQuiz,
          useInKnowledgeCheck: q.useInKnowledgeCheck,
          isActive: q.isActive,
        }))}
        modules={mods.map((m) => ({ id: m.id, title: m.title }))}
        canEdit={canEdit}
        initialModule={module ?? ''}
      />
    </div>
  )
}
