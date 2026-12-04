/**
 * Email template definitions. Subject and body defaults are copied into the database on
 * first start and can then be edited in Admin → Emails. Bodies are plain text with
 * {{variables}} and [Button text](url) links.
 */

export type TemplateAudience = 'candidate' | 'admin'

export type TemplateDef = {
  key: string
  name: string
  trigger: string
  audience: TemplateAudience
  variables: string[]
  subject: string
  body: string
  enabledByDefault?: boolean
}

const SIGN_OFF = '— The Cleanse Co hiring team'

export const TEMPLATE_DEFS: TemplateDef[] = [
  {
    key: 'application_received',
    name: 'Application received',
    trigger: 'Application submitted',
    audience: 'candidate',
    variables: ['first_name', 'job_title', 'review_time_sentence', 'set_password_link'],
    subject: "Thanks, we've got your application",
    body: `Hi {{first_name}},

Thanks for applying to be a {{job_title}} at Cleanse Co. We've got your application and your intro recording.

{{review_time_sentence}}

Set your password so you can log in and check your status at any time:

[Set your password]({{set_password_link}})

This link expires in 7 days. If it expires, use "Forgot password" on the login page.

${SIGN_OFF}`,
  },
  {
    key: 'new_applicant',
    name: 'New applicant (admins)',
    trigger: 'Application submitted',
    audience: 'admin',
    variables: ['full_name', 'job_title', 'availability', 'experience', 'profile_link'],
    subject: 'New applicant: {{full_name}}',
    body: `{{full_name}} applied for {{job_title}}.

Availability: {{availability}}
Experience: {{experience}}

[Review their application]({{profile_link}})`,
  },
  {
    key: 'moved_to_training',
    name: 'Moved to training',
    trigger: 'Admin moves candidate to Training',
    audience: 'candidate',
    variables: ['first_name', 'module_count', 'training_deadline', 'login_link'],
    subject: "You've moved to training",
    body: `Hi {{first_name}},

Good news: you've moved to the training stage.

Training is {{module_count}} short video modules that you complete at your own pace. Please finish them by {{training_deadline}}. When you're done, your tests unlock in the portal.

[Start training]({{login_link}})

${SIGN_OFF}`,
  },
  {
    key: 'training_deadline_reminder',
    name: 'Training deadline reminder',
    trigger: 'Training deadline in 48 hours',
    audience: 'candidate',
    variables: ['first_name', 'modules_completed', 'module_count', 'training_deadline', 'login_link'],
    subject: 'Reminder: finish your training by {{training_deadline}}',
    body: `Hi {{first_name}},

A quick reminder that your training deadline is {{training_deadline}}. You've completed {{modules_completed}} of {{module_count}} modules so far.

[Continue training]({{login_link}})

${SIGN_OFF}`,
  },
  {
    key: 'tests_submitted',
    name: 'Tests submitted (admins)',
    trigger: 'Candidate submits all tests',
    audience: 'admin',
    variables: ['full_name', 'quiz_score', 'profile_link'],
    subject: 'Roleplays ready to grade: {{full_name}}',
    body: `{{full_name}} has submitted all of their tests.

Quiz score: {{quiz_score}}

Their roleplay answers are ready to grade.

[Grade roleplays]({{profile_link}})`,
  },
  {
    key: 'invited_to_interview',
    name: 'Invited to interview',
    trigger: 'Admin moves candidate to Interview',
    audience: 'candidate',
    variables: ['first_name', 'booking_link'],
    subject: "You're invited to interview",
    body: `Hi {{first_name}},

Great work on your training and tests. We'd like to invite you to an interview.

Pick a time that works for you in the portal. Your calendar invite will be emailed as soon as you book.

[Pick an interview time]({{booking_link}})

${SIGN_OFF}`,
  },
  {
    key: 'interview_booked',
    name: 'Interview booked',
    trigger: 'Candidate books an interview',
    audience: 'candidate',
    variables: ['first_name', 'interview_time', 'interview_duration', 'meeting_link_line', 'reschedule_line', 'portal_link'],
    subject: 'Your interview is booked: {{interview_time}}',
    body: `Hi {{first_name}},

Your interview is booked for {{interview_time}} ({{interview_duration}} minutes).

{{meeting_link_line}}

A calendar invite is attached. {{reschedule_line}}

[View your interview details]({{portal_link}})

${SIGN_OFF}`,
  },
  {
    key: 'interview_booked_admin',
    name: 'Interview booked (admins)',
    trigger: 'Candidate books an interview',
    audience: 'admin',
    variables: ['full_name', 'interview_time', 'meeting_link_line', 'profile_link'],
    subject: 'Interview booked: {{full_name}}, {{interview_time}}',
    body: `{{full_name}} booked an interview for {{interview_time}}.

{{meeting_link_line}}

[Open candidate profile]({{profile_link}})`,
  },
  {
    key: 'interview_rescheduled',
    name: 'Interview rescheduled',
    trigger: 'Candidate reschedules',
    audience: 'candidate',
    variables: ['first_name', 'interview_time', 'interview_duration', 'meeting_link_line', 'portal_link'],
    subject: 'Your interview has moved to {{interview_time}}',
    body: `Hi {{first_name}},

Your interview has been rescheduled to {{interview_time}} ({{interview_duration}} minutes).

{{meeting_link_line}}

An updated calendar invite is attached.

[View your interview details]({{portal_link}})

${SIGN_OFF}`,
  },
  {
    key: 'interview_rescheduled_admin',
    name: 'Interview rescheduled (admins)',
    trigger: 'Candidate reschedules',
    audience: 'admin',
    variables: ['full_name', 'interview_time', 'previous_time', 'profile_link'],
    subject: 'Interview rescheduled: {{full_name}}, now {{interview_time}}',
    body: `{{full_name}} moved their interview from {{previous_time}} to {{interview_time}}.

[Open candidate profile]({{profile_link}})`,
  },
  {
    key: 'interview_updated',
    name: 'Interview details updated',
    trigger: 'Admin adds or changes the meeting link',
    audience: 'candidate',
    variables: ['first_name', 'interview_time', 'interview_duration', 'meeting_link_line', 'portal_link'],
    subject: 'Updated details for your interview on {{interview_time}}',
    body: `Hi {{first_name}},

The details for your interview on {{interview_time}} ({{interview_duration}} minutes) have been updated.

{{meeting_link_line}}

An updated calendar invite is attached.

[View your interview details]({{portal_link}})

${SIGN_OFF}`,
  },
  {
    key: 'interview_cancelled',
    name: 'Interview cancelled by admin',
    trigger: 'Admin cancels a booking',
    audience: 'candidate',
    variables: ['first_name', 'previous_time', 'booking_link'],
    subject: 'Please pick a new interview time',
    body: `Hi {{first_name}},

We had to cancel your interview on {{previous_time}}. Sorry for the change. Please pick a new time in the portal.

[Pick a new time]({{booking_link}})

${SIGN_OFF}`,
  },
  {
    key: 'interview_reminder_24h',
    name: 'Interview reminder (24 hours)',
    trigger: '24 hours before the interview',
    audience: 'candidate',
    variables: ['first_name', 'interview_time', 'meeting_link_line', 'portal_link'],
    subject: 'Reminder: your interview is tomorrow',
    body: `Hi {{first_name}},

A reminder that your interview is on {{interview_time}}.

{{meeting_link_line}}

[View your interview details]({{portal_link}})

${SIGN_OFF}`,
  },
  {
    key: 'interview_reminder_1h',
    name: 'Interview reminder (1 hour)',
    trigger: '1 hour before the interview',
    audience: 'candidate',
    variables: ['first_name', 'interview_time', 'meeting_link_line', 'portal_link'],
    subject: 'Your interview starts in 1 hour',
    body: `Hi {{first_name}},

Your interview starts at {{interview_time}}.

{{meeting_link_line}}

${SIGN_OFF}`,
  },
  {
    key: 'rejected',
    name: 'Rejected',
    trigger: 'Admin rejects a candidate (sent after the optional delay)',
    audience: 'candidate',
    variables: ['first_name', 'job_title'],
    subject: 'Your application to Cleanse Co',
    body: `Hi {{first_name}},

Thank you for your interest in the {{job_title}} role at Cleanse Co, and for the time you put into your application.

After careful review, we've decided not to move forward with your application at this time.

We wish you all the best in your search.

${SIGN_OFF}`,
  },
  {
    key: 'hired',
    name: 'Hired',
    trigger: 'Admin marks a candidate as Hired',
    audience: 'candidate',
    variables: ['first_name', 'job_title', 'portal_link'],
    subject: 'Welcome to Cleanse Co!',
    body: `Hi {{first_name}},

Congratulations! We're happy to offer you the {{job_title}} role at Cleanse Co.

Our team will contact you shortly with your next steps.

[Open the portal]({{portal_link}})

${SIGN_OFF}`,
  },
  {
    key: 'on_hold',
    name: 'On hold',
    trigger: 'Admin puts a candidate on hold',
    audience: 'candidate',
    variables: ['first_name', 'job_title'],
    subject: 'An update on your application',
    body: `Hi {{first_name}},

Thanks for your patience. Your application for {{job_title}} is currently on hold. We'll be in touch if anything changes.

${SIGN_OFF}`,
    enabledByDefault: false,
  },
  {
    key: 'password_reset',
    name: 'Password reset',
    trigger: 'Someone asks to reset a password',
    audience: 'candidate',
    variables: ['first_name', 'reset_link'],
    subject: 'Reset your Cleanse Co portal password',
    body: `Hi {{first_name}},

We received a request to reset your password. This link expires in 1 hour:

[Reset your password]({{reset_link}})

If you didn't ask for this, you can ignore this email.

${SIGN_OFF}`,
  },
  {
    key: 'admin_invite',
    name: 'Admin invitation',
    trigger: 'An owner invites a team member',
    audience: 'admin',
    variables: ['first_name', 'invited_by', 'role', 'invite_link'],
    subject: "You've been invited to the Cleanse Co hiring portal",
    body: `Hi {{first_name}},

{{invited_by}} invited you to the Cleanse Co hiring portal as a {{role}}.

[Set your password]({{invite_link}})

This link expires in 7 days.`,
  },
]

export const TEMPLATE_BY_KEY = Object.fromEntries(TEMPLATE_DEFS.map((t) => [t.key, t])) as Record<string, TemplateDef>
