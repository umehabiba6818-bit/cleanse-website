import 'server-only'
import crypto from 'node:crypto'
import { appUrl, emailConfig, googleCalendarConfig, zoomConfig } from './env'

/* ------------------------------------------------------------------ */
/* ICS calendar invites (work with Google, Outlook and Apple Calendar)  */
/* ------------------------------------------------------------------ */

function icsEscape(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

function icsDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function fold(line: string) {
  // Lines longer than 75 octets are folded (RFC 5545).
  const bytes = Buffer.from(line, 'utf8')
  if (bytes.length <= 75) return line
  const out: string[] = []
  let current = ''
  for (const ch of line) {
    if (Buffer.byteLength(current + ch, 'utf8') > (out.length ? 74 : 75)) {
      out.push(current)
      current = ch
    } else current += ch
  }
  out.push(current)
  return out.join('\r\n ')
}

function organizerEmail() {
  const from = emailConfig().from
  const m = /<([^>]+)>/.exec(from)
  return (m ? m[1] : from).trim()
}

export function buildIcs(opts: {
  uid: string
  sequence: number
  method: 'REQUEST' | 'CANCEL'
  start: Date
  durationMin: number
  summary: string
  description: string
  meetingUrl?: string | null
  attendees: { name: string; email: string }[]
}) {
  const end = new Date(opts.start.getTime() + opts.durationMin * 60_000)
  const lines = [
    'BEGIN:VCALENDAR',
    'PRODID:-//Cleanse Co//Hiring Portal//EN',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    `METHOD:${opts.method}`,
    'BEGIN:VEVENT',
    `UID:${opts.uid}`,
    `DTSTAMP:${icsDate(new Date())}`,
    `SEQUENCE:${opts.sequence}`,
    `DTSTART:${icsDate(opts.start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEscape(opts.summary)}`,
    `DESCRIPTION:${icsEscape(opts.description)}`,
    ...(opts.meetingUrl ? [`LOCATION:${icsEscape(opts.meetingUrl)}`, `URL:${opts.meetingUrl}`] : []),
    `ORGANIZER;CN=Cleanse Co Careers:mailto:${organizerEmail()}`,
    ...opts.attendees.map(
      (a) => `ATTENDEE;CN=${icsEscape(a.name || a.email)};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${a.email}`,
    ),
    `STATUS:${opts.method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

/* ------------------------------------------------------------------ */
/* Meeting links: Zoom (Server-to-Server OAuth) or Google Meet          */
/* ------------------------------------------------------------------ */

export type MeetingProvider = 'none' | 'static' | 'zoom' | 'google_meet'

export function providerStatus(provider: MeetingProvider): { ok: boolean; reason?: string } {
  if (provider === 'zoom') {
    const z = zoomConfig()
    const missing: string[] = []
    if (!z.accountId) missing.push('ZOOM_ACCOUNT_ID')
    if (!z.clientId) missing.push('ZOOM_CLIENT_ID')
    if (!z.clientSecret) missing.push('ZOOM_CLIENT_SECRET')
    return missing.length ? { ok: false, reason: `Missing ${missing.join(', ')}` } : { ok: true }
  }
  if (provider === 'google_meet') {
    const g = googleCalendarConfig()
    const missing: string[] = []
    if (!g.serviceAccountEmail) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL')
    if (!g.privateKey) missing.push('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY')
    if (!g.impersonate) missing.push('GOOGLE_CALENDAR_IMPERSONATE')
    return missing.length ? { ok: false, reason: `Missing ${missing.join(', ')}` } : { ok: true }
  }
  return { ok: true }
}

let zoomToken: { token: string; expires: number } | null = null

async function zoomAccessToken() {
  if (zoomToken && zoomToken.expires > Date.now() + 60_000) return zoomToken.token
  const z = zoomConfig()
  const res = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(z.accountId)}`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${z.clientId}:${z.clientSecret}`).toString('base64')}` },
  })
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; reason?: string }
  if (!res.ok || !data.access_token) throw new Error(`Zoom auth failed (${res.status}): ${data.reason || 'unknown error'}`)
  zoomToken = { token: data.access_token, expires: Date.now() + (data.expires_in || 3600) * 1000 }
  return zoomToken.token
}

let googleToken: { token: string; expires: number } | null = null

async function googleAccessToken() {
  if (googleToken && googleToken.expires > Date.now() + 60_000) return googleToken.token
  const g = googleCalendarConfig()
  const now = Math.floor(Date.now() / 1000)
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const claims = Buffer.from(
    JSON.stringify({
      iss: g.serviceAccountEmail,
      sub: g.impersonate,
      scope: 'https://www.googleapis.com/auth/calendar.events',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  ).toString('base64url')
  const signature = crypto.createSign('RSA-SHA256').update(`${header}.${claims}`).sign(g.privateKey).toString('base64url')
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${signature}`,
    }),
  })
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !data.access_token) throw new Error(`Google auth failed (${res.status}): ${data.error_description || 'unknown error'}`)
  googleToken = { token: data.access_token, expires: Date.now() + (data.expires_in || 3600) * 1000 }
  return googleToken.token
}

export type MeetingInput = {
  interviewId: string
  start: Date
  durationMin: number
  title: string
  description: string
  attendees: { name: string; email: string }[]
}

export async function createMeeting(provider: MeetingProvider, input: MeetingInput): Promise<{ url: string; externalId: string } | null> {
  if (provider === 'zoom') {
    const token = await zoomAccessToken()
    const res = await fetch(`https://api.zoom.us/v2/users/${encodeURIComponent(zoomConfig().userId)}/meetings`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: input.title,
        type: 2,
        start_time: input.start.toISOString().replace(/\.\d{3}Z$/, 'Z'),
        duration: input.durationMin,
        agenda: input.description.slice(0, 1900),
        settings: { join_before_host: false, waiting_room: true },
      }),
    })
    const data = (await res.json().catch(() => ({}))) as { id?: number; join_url?: string; message?: string }
    if (!res.ok || !data.join_url) throw new Error(`Zoom meeting not created (${res.status}): ${data.message || 'unknown error'}`)
    return { url: data.join_url, externalId: String(data.id) }
  }
  if (provider === 'google_meet') {
    const g = googleCalendarConfig()
    const token = await googleAccessToken()
    const end = new Date(input.start.getTime() + input.durationMin * 60_000)
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(g.calendarId)}/events?conferenceDataVersion=1&sendUpdates=all`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: input.title,
          description: input.description,
          start: { dateTime: input.start.toISOString() },
          end: { dateTime: end.toISOString() },
          attendees: input.attendees.map((a) => ({ email: a.email, displayName: a.name })),
          conferenceData: {
            createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } },
          },
        }),
      },
    )
    const data = (await res.json().catch(() => ({}))) as { id?: string; hangoutLink?: string; error?: { message?: string } }
    if (!res.ok || !data.id) throw new Error(`Google Calendar event not created (${res.status}): ${data.error?.message || 'unknown error'}`)
    return { url: data.hangoutLink || `${appUrl()}/portal/interview`, externalId: data.id }
  }
  return null
}

export async function updateMeetingTime(provider: MeetingProvider, externalId: string, start: Date, durationMin: number) {
  if (provider === 'zoom') {
    const token = await zoomAccessToken()
    const res = await fetch(`https://api.zoom.us/v2/meetings/${encodeURIComponent(externalId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ start_time: start.toISOString().replace(/\.\d{3}Z$/, 'Z'), duration: durationMin }),
    })
    if (!res.ok) throw new Error(`Zoom meeting not updated (${res.status})`)
  } else if (provider === 'google_meet') {
    const g = googleCalendarConfig()
    const token = await googleAccessToken()
    const end = new Date(start.getTime() + durationMin * 60_000)
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(g.calendarId)}/events/${encodeURIComponent(externalId)}?sendUpdates=all`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() } }),
      },
    )
    if (!res.ok) throw new Error(`Google Calendar event not updated (${res.status})`)
  }
}

export async function deleteMeeting(provider: MeetingProvider, externalId: string) {
  if (provider === 'zoom') {
    const token = await zoomAccessToken()
    await fetch(`https://api.zoom.us/v2/meetings/${encodeURIComponent(externalId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  } else if (provider === 'google_meet') {
    const g = googleCalendarConfig()
    const token = await googleAccessToken()
    await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(g.calendarId)}/events/${encodeURIComponent(externalId)}?sendUpdates=all`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
    )
  }
}
