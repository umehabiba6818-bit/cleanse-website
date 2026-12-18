import { sql } from 'drizzle-orm'
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  real,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core'

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID())
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })
const createdAt = () => ts('created_at').notNull().defaultNow()

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

export const adminUsers = pgTable('admin_users', {
  id: id(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').$type<'owner' | 'reviewer'>().notNull().default('reviewer'),
  receivesNotifications: boolean('receives_notifications').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  // Set when someone signs up on the team sign-up page. They have no access (isActive false) until an Owner approves.
  requestedAt: ts('requested_at'),
  lastLoginAt: ts('last_login_at'),
  createdAt: createdAt(),
})

export const candidates = pgTable(
  'candidates',
  {
    id: id(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull(),
    // No longer asked on the application form. Kept for candidates who applied while it was.
    area: text('area'),
    availability: jsonb('availability').$type<string[]>().notNull().default([]),
    experience: text('experience').notNull(),
    languages: jsonb('languages').$type<string[]>().notNull().default([]),
    resumeMediaId: text('resume_media_id'),
    linkedinUrl: text('linkedin_url'),
    source: text('source'),
    stage: text('stage').$type<Stage>().notNull().default('applied'),
    stageChangedAt: ts('stage_changed_at').notNull().defaultNow(),
    passwordHash: text('password_hash'),
    consentAt: ts('consent_at').notNull(),
    // Training
    trainingStartedAt: ts('training_started_at'),
    trainingDeadline: ts('training_deadline'),
    trainingReminderSentAt: ts('training_reminder_sent_at'),
    trainingCompletedAt: ts('training_completed_at'),
    // Tests
    testsSubmittedAt: ts('tests_submitted_at'),
    lastLoginAt: ts('last_login_at'),
    createdAt: createdAt(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('candidates_stage_idx').on(t.stage), index('candidates_created_idx').on(t.createdAt)],
)

export type Stage = 'applied' | 'training' | 'tests_submitted' | 'interview' | 'hired' | 'rejected' | 'on_hold'

/* ------------------------------------------------------------------ */
/* Files & recordings                                                  */
/* ------------------------------------------------------------------ */

export type MediaPurpose =
  | 'intro'
  | 'roleplay'
  | 'resume'
  | 'module_video'
  | 'module_attachment'
  | 'scenario_attachment'

export const media = pgTable(
  'media',
  {
    id: id(),
    purpose: text('purpose').$type<MediaPurpose>().notNull(),
    candidateId: text('candidate_id').references(() => candidates.id, { onDelete: 'cascade' }),
    uploadedByAdminId: text('uploaded_by_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    // Applicants upload before they have an account; they prove ownership with this token.
    uploadTokenHash: text('upload_token_hash'),
    storageKey: text('storage_key').notNull(),
    originalFilename: text('original_filename').notNull(),
    contentType: text('content_type').notNull(),
    kind: text('kind').$type<'video' | 'audio' | 'document' | 'image'>().notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    declaredSize: integer('declared_size').notNull().default(0),
    durationSec: real('duration_sec'),
    status: text('status').$type<'uploading' | 'ready' | 'failed'>().notNull().default('uploading'),
    processing: text('processing').$type<'none' | 'queued' | 'running' | 'done' | 'failed' | 'skipped'>().notNull().default('none'),
    processingError: text('processing_error'),
    createdAt: createdAt(),
  },
  (t) => [index('media_candidate_idx').on(t.candidateId)],
)

export const recordings = pgTable(
  'recordings',
  {
    id: id(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    type: text('type').$type<'intro' | 'roleplay'>().notNull(),
    mediaType: text('media_type').$type<'video' | 'audio'>().notNull(),
    mediaId: text('media_id')
      .notNull()
      .references(() => media.id, { onDelete: 'cascade' }),
    durationSec: real('duration_sec'),
    scenarioId: text('scenario_id').references(() => scenarios.id, { onDelete: 'set null' }),
    source: text('source').$type<'recorded' | 'uploaded'>().notNull().default('recorded'),
    transcript: text('transcript'),
    transcriptStatus: text('transcript_status')
      .$type<'none' | 'queued' | 'done' | 'failed' | 'not_configured'>()
      .notNull()
      .default('none'),
    createdAt: createdAt(),
  },
  (t) => [index('recordings_candidate_idx').on(t.candidateId)],
)

/* ------------------------------------------------------------------ */
/* Training                                                            */
/* ------------------------------------------------------------------ */

export const modules = pgTable('modules', {
  id: id(),
  position: integer('position').notNull(),
  title: text('title').notNull(),
  objectives: text('objectives').notNull().default(''),
  summary: text('summary').notNull().default(''),
  checklist: jsonb('checklist').$type<string[]>().notNull().default([]),
  videoSource: text('video_source').$type<'none' | 'upload' | 'youtube' | 'vimeo'>().notNull().default('none'),
  videoMediaId: text('video_media_id').references(() => media.id, { onDelete: 'set null' }),
  videoUrl: text('video_url'),
  videoDurationSec: real('video_duration_sec'),
  isActive: boolean('is_active').notNull().default(true),
  requireKnowledgeCheck: boolean('require_knowledge_check').notNull().default(false),
  // A hands-on task in a practice copy of the Cleanse Co app (see src/lib/practice), done after the quiz. Null: none.
  practiceTask: text('practice_task'),
  createdAt: createdAt(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const moduleAttachments = pgTable('module_attachments', {
  id: id(),
  moduleId: text('module_id')
    .notNull()
    .references(() => modules.id, { onDelete: 'cascade' }),
  mediaId: text('media_id')
    .notNull()
    .references(() => media.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  position: integer('position').notNull().default(0),
  createdAt: createdAt(),
})

export const moduleProgress = pgTable(
  'module_progress',
  {
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    moduleId: text('module_id')
      .notNull()
      .references(() => modules.id, { onDelete: 'cascade' }),
    watchPercent: real('watch_percent').notNull().default(0),
    watchedRanges: jsonb('watched_ranges').$type<[number, number][]>().notNull().default([]),
    lastPosition: real('last_position').notNull().default(0),
    lastReportAt: ts('last_report_at'),
    knowledgeCheckScore: integer('knowledge_check_score'),
    knowledgeCheckAt: ts('knowledge_check_at'),
    practicePassedAt: ts('practice_passed_at'),
    completedAt: ts('completed_at'),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.candidateId, t.moduleId] })],
)

/* ------------------------------------------------------------------ */
/* Assessments                                                         */
/* ------------------------------------------------------------------ */

export type QuestionOption = { id: string; text: string }

export type ModuleQuizItem = {
  questionId: string
  text: string
  options: QuestionOption[]
  correctOptionId: string
  explanation: string | null
  videoAtSec: number | null
  /** Also in the final quiz: a wrong answer never shows the right one, so the final quiz doesn't leak. */
  inFinalQuiz: boolean
}

export const questions = pgTable('questions', {
  id: id(),
  moduleId: text('module_id').references(() => modules.id, { onDelete: 'set null' }),
  kind: text('kind').$type<'multiple_choice' | 'true_false'>().notNull(),
  text: text('text').notNull(),
  options: jsonb('options').$type<QuestionOption[]>().notNull(),
  correctOptionId: text('correct_option_id').notNull(),
  explanation: text('explanation'),
  // Where the module's video answers this question (seconds). A wrong answer in the module quiz links back to it.
  videoAtSec: integer('video_at_sec'),
  useInQuiz: boolean('use_in_quiz').notNull().default(true),
  useInKnowledgeCheck: boolean('use_in_knowledge_check').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

/** The short quiz at the end of each module. Passing it opens the next module; tries are not limited. */
export const moduleQuizAttempts = pgTable(
  'module_quiz_attempts',
  {
    id: id(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    moduleId: text('module_id')
      .notNull()
      .references(() => modules.id, { onDelete: 'cascade' }),
    // Snapshot of the questions as served, so later edits don't change history.
    items: jsonb('items').$type<ModuleQuizItem[]>().notNull(),
    answers: jsonb('answers').$type<Record<string, string>>().notNull().default({}),
    status: text('status').$type<'in_progress' | 'submitted'>().notNull().default('in_progress'),
    correctCount: integer('correct_count'),
    total: integer('total').notNull(),
    passMark: integer('pass_mark').notNull(),
    score: integer('score'),
    passed: boolean('passed'),
    startedAt: ts('started_at').notNull().defaultNow(),
    submittedAt: ts('submitted_at'),
  },
  (t) => [index('module_quiz_attempts_candidate_idx').on(t.candidateId, t.moduleId)],
)

/** One go at a module's practice task: what the candidate entered and which checks failed. */
export const practiceAttempts = pgTable(
  'practice_attempts',
  {
    id: id(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    moduleId: text('module_id')
      .notNull()
      .references(() => modules.id, { onDelete: 'cascade' }),
    task: text('task').notNull(),
    answers: jsonb('answers').$type<Record<string, unknown>>().notNull().default({}),
    // The checks that failed, by title, with what was wrong.
    wrong: jsonb('wrong').$type<{ id: string; title: string; why: string }[]>().notNull().default([]),
    rightCount: integer('right_count').notNull(),
    total: integer('total').notNull(),
    passed: boolean('passed').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('practice_attempts_candidate_idx').on(t.candidateId, t.moduleId)],
)

export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: id(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    // Snapshot of the questions as served (order + option order), so later edits don't change history.
    items: jsonb('items')
      .$type<{ questionId: string; text: string; options: QuestionOption[]; correctOptionId: string }[]>()
      .notNull(),
    answers: jsonb('answers').$type<Record<string, string>>().notNull().default({}),
    status: text('status').$type<'in_progress' | 'submitted'>().notNull().default('in_progress'),
    score: integer('score'),
    correctCount: integer('correct_count'),
    total: integer('total').notNull(),
    passMark: integer('pass_mark').notNull(),
    passed: boolean('passed'),
    timedOut: boolean('timed_out').notNull().default(false),
    startedAt: ts('started_at').notNull().defaultNow(),
    expiresAt: ts('expires_at').notNull(),
    submittedAt: ts('submitted_at'),
  },
  (t) => [index('quiz_attempts_candidate_idx').on(t.candidateId)],
)

export const scenarios = pgTable('scenarios', {
  id: id(),
  position: integer('position').notNull().default(0),
  title: text('title').notNull(),
  prompt: text('prompt').notNull(),
  responseType: text('response_type').$type<'record' | 'text'>().notNull(),
  maxDurationSec: integer('max_duration_sec').notNull().default(120),
  attachmentMediaId: text('attachment_media_id').references(() => media.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const roleplayResponses = pgTable(
  'roleplay_responses',
  {
    id: id(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    scenarioId: text('scenario_id')
      .notNull()
      .references(() => scenarios.id, { onDelete: 'cascade' }),
    // Snapshot of the scenario at submission time.
    scenarioTitle: text('scenario_title').notNull(),
    scenarioPrompt: text('scenario_prompt').notNull(),
    recordingId: text('recording_id').references(() => recordings.id, { onDelete: 'set null' }),
    textResponse: text('text_response'),
    submittedAt: ts('submitted_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('roleplay_responses_unique').on(t.candidateId, t.scenarioId)],
)

export const roleplayScores = pgTable(
  'roleplay_scores',
  {
    id: id(),
    responseId: text('response_id')
      .notNull()
      .references(() => roleplayResponses.id, { onDelete: 'cascade' }),
    reviewerId: text('reviewer_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    tone: integer('tone').notNull(),
    accuracy: integer('accuracy').notNull(),
    problemSolving: integer('problem_solving').notNull(),
    comment: text('comment'),
    createdAt: createdAt(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('roleplay_scores_unique').on(t.responseId, t.reviewerId)],
)

/* ------------------------------------------------------------------ */
/* Interviews                                                          */
/* ------------------------------------------------------------------ */

export const interviewSlots = pgTable(
  'interview_slots',
  {
    id: id(),
    startsAt: ts('starts_at').notNull(),
    durationMin: integer('duration_min').notNull(),
    hostAdminId: text('host_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    meetingUrl: text('meeting_url'),
    createdByAdminId: text('created_by_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('interview_slots_starts_idx').on(t.startsAt)],
)

export const interviews = pgTable(
  'interviews',
  {
    id: id(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    slotId: text('slot_id').references(() => interviewSlots.id, { onDelete: 'set null' }),
    startsAt: ts('starts_at').notNull(),
    durationMin: integer('duration_min').notNull(),
    hostAdminId: text('host_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    meetingUrl: text('meeting_url'),
    meetingProvider: text('meeting_provider').$type<'none' | 'static' | 'zoom' | 'google_meet' | 'manual'>().notNull().default('none'),
    externalEventId: text('external_event_id'),
    meetingError: text('meeting_error'),
    status: text('status').$type<'booked' | 'cancelled' | 'completed'>().notNull().default('booked'),
    rescheduleCount: integer('reschedule_count').notNull().default(0),
    icsSequence: integer('ics_sequence').notNull().default(0),
    reminder24hSentAt: ts('reminder_24h_sent_at'),
    reminder1hSentAt: ts('reminder_1h_sent_at'),
    notes: text('notes'),
    decision: text('decision').$type<'hired' | 'rejected' | 'on_hold'>(),
    decidedByAdminId: text('decided_by_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    decidedAt: ts('decided_at'),
    createdAt: createdAt(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('interviews_candidate_idx').on(t.candidateId),
    index('interviews_starts_idx').on(t.startsAt),
    // A slot can only hold one active booking.
    uniqueIndex('interviews_slot_booked_unique').on(t.slotId).where(sql`status = 'booked'`),
  ],
)

/* ------------------------------------------------------------------ */
/* Pipeline bookkeeping                                                */
/* ------------------------------------------------------------------ */

export const stageChanges = pgTable(
  'stage_changes',
  {
    id: id(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    fromStage: text('from_stage').$type<Stage>(),
    toStage: text('to_stage').$type<Stage>().notNull(),
    changedByAdminId: text('changed_by_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    // Free-text label for system changes, e.g. "System: all tests submitted".
    changedByLabel: text('changed_by_label').notNull(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('stage_changes_candidate_idx').on(t.candidateId)],
)

export const candidateNotes = pgTable(
  'candidate_notes',
  {
    id: id(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    adminId: text('admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    authorName: text('author_name').notNull(),
    stage: text('stage').$type<Stage>().notNull(),
    body: text('body').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('candidate_notes_candidate_idx').on(t.candidateId)],
)

export const stageRatings = pgTable(
  'stage_ratings',
  {
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    stage: text('stage').$type<Stage>().notNull(),
    adminId: text('admin_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.candidateId, t.stage, t.adminId] })],
)

/* ------------------------------------------------------------------ */
/* Email & notifications                                               */
/* ------------------------------------------------------------------ */

export const emailTemplates = pgTable('email_templates', {
  key: text('key').primaryKey(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  updatedByAdminId: text('updated_by_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const emailOutbox = pgTable(
  'email_outbox',
  {
    id: id(),
    templateKey: text('template_key').notNull(),
    toEmail: text('to_email').notNull(),
    toName: text('to_name'),
    subject: text('subject').notNull(),
    bodyText: text('body_text').notNull(),
    bodyHtml: text('body_html').notNull(),
    ics: text('ics'),
    icsMethod: text('ics_method'),
    candidateId: text('candidate_id').references(() => candidates.id, { onDelete: 'cascade' }),
    status: text('status').$type<'queued' | 'sent' | 'failed' | 'not_configured' | 'cancelled'>().notNull().default('queued'),
    provider: text('provider'),
    providerMessageId: text('provider_message_id'),
    error: text('error'),
    attempts: integer('attempts').notNull().default(0),
    sendAfter: ts('send_after').notNull().defaultNow(),
    sentAt: ts('sent_at'),
    createdAt: createdAt(),
  },
  (t) => [index('email_outbox_status_idx').on(t.status, t.sendAfter), index('email_outbox_candidate_idx').on(t.candidateId)],
)

export const adminNotifications = pgTable(
  'admin_notifications',
  {
    id: id(),
    adminId: text('admin_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body'),
    link: text('link'),
    readAt: ts('read_at'),
    createdAt: createdAt(),
  },
  (t) => [index('admin_notifications_admin_idx').on(t.adminId, t.readAt)],
)

/* ------------------------------------------------------------------ */
/* Platform                                                            */
/* ------------------------------------------------------------------ */

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedByAdminId: text('updated_by_admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(), // sha256 of the cookie token
    subjectType: text('subject_type').$type<'candidate' | 'admin'>().notNull(),
    subjectId: text('subject_id').notNull(),
    expiresAt: ts('expires_at').notNull(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [index('sessions_subject_idx').on(t.subjectType, t.subjectId)],
)

export const authTokens = pgTable('auth_tokens', {
  id: id(),
  tokenHash: text('token_hash').notNull().unique(),
  subjectType: text('subject_type').$type<'candidate' | 'admin'>().notNull(),
  subjectId: text('subject_id').notNull(),
  purpose: text('purpose').$type<'set_password' | 'reset_password' | 'admin_invite'>().notNull(),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  createdAt: createdAt(),
})

export const jobs = pgTable(
  'jobs',
  {
    id: id(),
    type: text('type').$type<'process_media' | 'transcribe'>().notNull(),
    payload: jsonb('payload').$type<Record<string, string>>().notNull(),
    status: text('status').$type<'queued' | 'running' | 'done' | 'failed'>().notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    runAfter: ts('run_after').notNull().defaultNow(),
    lastError: text('last_error'),
    createdAt: createdAt(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('jobs_status_idx').on(t.status, t.runAfter)],
)

export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStart: ts('window_start').notNull(),
})

export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    adminId: text('admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    actorLabel: text('actor_label').notNull(),
    action: text('action').notNull(),
    entity: text('entity'),
    entityId: text('entity_id'),
    details: jsonb('details').$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index('audit_log_created_idx').on(t.createdAt)],
)
