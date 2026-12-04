import { z } from 'zod'

export function isLinkedInUrl(input: string): boolean {
  try {
    const u = new URL(input.trim())
    return (u.protocol === 'https:' || u.protocol === 'http:') && /(^|\.)linkedin\.com$/i.test(u.hostname)
  } catch {
    return false
  }
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(200)
  .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'Enter a valid email address.')

export const ApplicationSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
  email: emailSchema,
  phone: z.string().trim().min(7, 'Enter your phone number.').max(30),
  availability: z.array(z.enum(['mornings', 'afternoons', 'evenings', 'weekends'])).min(1, 'Choose at least one shift time.'),
  experience: z.string().trim().min(1, 'Choose your experience.').max(80),
  languages: z.array(z.string().max(40)).min(1, 'Choose at least one language.').max(25),
  linkedinUrl: z.string().trim().max(300).optional().default(''),
  source: z.string().trim().min(1, 'Tell us how you heard about us.').max(80),
  consent: z.literal(true, { message: 'Please confirm your consent to continue.' }),
  intro: z.object({
    mediaId: z.string().uuid(),
    uploadToken: z.string().min(10).max(100),
    mediaType: z.enum(['video', 'audio']),
    durationSec: z.number().min(0).max(4000),
    source: z.enum(['recorded', 'uploaded']),
  }),
  // Required since 2026-12-04, like languages and source. Only LinkedIn stays optional.
  resume: z.object(
    {
      mediaId: z.string().uuid(),
      uploadToken: z.string().min(10).max(100),
    },
    { message: 'Upload your résumé.' },
  ),
})

export type ApplicationInput = z.input<typeof ApplicationSchema>

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form')
    if (!out[key]) out[key] = issue.message
  }
  return out
}
