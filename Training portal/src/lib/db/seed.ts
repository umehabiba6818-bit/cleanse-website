import { and, eq, inArray } from 'drizzle-orm'
import type { DB } from './index'
import { emailTemplates, modules, scenarios, settings } from './schema'
import { TEMPLATE_DEFS } from '../email/templates'

/**
 * Starting content from the requirements document. Runs on every server start but only
 * inserts what is missing, so admin edits and deletions are never overwritten.
 */

const STARTING_MODULES: { title: string; objectives: string }[] = [
  {
    title: 'Welcome to Cleanse Co',
    objectives: 'Who we are, the services we offer, the GTA service area, brand tone',
  },
  {
    title: 'The sales rep role',
    objectives: 'What a shift looks like, response-time expectations, when to escalate',
  },
  {
    title: 'Tools we use',
    objectives: 'The phone and text system, in-app messaging, internal chat (exact tools to confirm)',
  },
  {
    title: 'The Cleanse Co app: overview',
    objectives: 'Customer, cleaner and admin portals and how they connect',
  },
  {
    title: 'Creating a booking',
    objectives: 'Making a booking for a customer step by step, including photos and notes',
  },
  {
    title: 'Assigning and contacting cleaners',
    objectives: 'Assigning a booking, reaching out to cleaners, handling no-shows',
  },
  {
    title: 'Handling complaints',
    objectives: 'Listening, apologizing, using before/after photos, refunds and re-cleans, when to escalate',
  },
  {
    title: 'Scripts and templates',
    objectives: 'Phone greetings, text templates, tone guide',
  },
]

// The four example scenarios given in the requirements document.
const STARTING_SCENARIOS: { title: string; prompt: string; responseType: 'record' | 'text' }[] = [
  {
    title: 'Late cleaner: upset customer on the phone',
    prompt: 'A customer calls, upset that their cleaner is 45 minutes late. Record how you would respond on the call.',
    responseType: 'record',
  },
  {
    title: 'Booking request by text',
    prompt: 'A customer texts to book a deep clean for this Saturday. Write your reply.',
    responseType: 'text',
  },
  {
    title: "Cleaner can't make a job",
    prompt: "A cleaner messages that they can't make tomorrow's 9 am job. Write your reply to the cleaner.",
    responseType: 'text',
  },
  {
    title: 'Complaint with a photo',
    prompt:
      "A customer says the bathroom wasn't cleaned properly and sends a photo. Record how you would respond to the customer.",
    responseType: 'record',
  },
]

const SEED_MARKER = '_seed_v1'

const RETIRED_DEFAULT_BODIES: Record<string, string[]> = {
  // The application form no longer asks for a city or area.
  new_applicant: [
    `{{full_name}} applied for {{job_title}}.

Area: {{area}}
Availability: {{availability}}
Experience: {{experience}}

[Review their application]({{profile_link}})`,
  ],
}

export async function seedDatabase(db: DB) {
  // Email templates: add any template that doesn't exist yet.
  const existingTemplates = await db.select({ key: emailTemplates.key }).from(emailTemplates)
  const have = new Set(existingTemplates.map((t) => t.key))
  for (const t of TEMPLATE_DEFS) {
    if (have.has(t.key)) continue
    await db
      .insert(emailTemplates)
      .values({ key: t.key, subject: t.subject, body: t.body, enabled: t.enabledByDefault ?? true })
      .onConflictDoNothing()
  }

  // Default texts that have since changed. A template still holding an old default
  // (never edited by the team) gets the new one; edited templates are left alone.
  for (const t of TEMPLATE_DEFS) {
    const old = RETIRED_DEFAULT_BODIES[t.key]
    if (old) await db.update(emailTemplates).set({ body: t.body }).where(and(eq(emailTemplates.key, t.key), inArray(emailTemplates.body, old)))
  }

  // Starting modules and scenarios: once only.
  const [marker] = await db.select().from(settings).where(eq(settings.key, SEED_MARKER))
  if (marker) return

  const moduleCount = await db.$count(modules)
  if (moduleCount === 0) {
    await db.insert(modules).values(
      STARTING_MODULES.map((m, i) => ({
        position: i + 1,
        title: m.title,
        objectives: m.objectives,
      })),
    )
  }
  const scenarioCount = await db.$count(scenarios)
  if (scenarioCount === 0) {
    await db.insert(scenarios).values(
      STARTING_SCENARIOS.map((s, i) => ({
        position: i + 1,
        title: s.title,
        prompt: s.prompt,
        responseType: s.responseType,
        maxDurationSec: 120,
      })),
    )
  }
  await db.insert(settings).values({ key: SEED_MARKER, value: { at: new Date().toISOString() } }).onConflictDoNothing()
}
