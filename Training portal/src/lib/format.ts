/**
 * Date helpers. All times are shown in the business time zone (Toronto by default),
 * so candidates and admins see the same interview times.
 */
export const TZ = process.env.NEXT_PUBLIC_BUSINESS_TIMEZONE || process.env.BUSINESS_TIMEZONE || 'America/Toronto'

export function fmtDateTime(d: Date | string | null | undefined, tz = TZ): string {
  if (!d) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(d))
}

export function fmtDate(d: Date | string | null | undefined, tz = TZ): string {
  if (!d) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(d))
}

export function fmtLongDate(d: Date | string | null | undefined, tz = TZ): string {
  if (!d) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(d))
}

export function fmtTime(d: Date | string | null | undefined, tz = TZ): string {
  if (!d) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(d))
}

/** A length in words: "45 seconds", "1 minute", "3 minutes", "1 min 30 sec". */
export function fmtLength(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  if (s < 60) return `${s} second${s === 1 ? '' : 's'}`
  const m = Math.floor(s / 60)
  const r = s % 60
  return r ? `${m} min ${r} sec` : `${m} minute${m === 1 ? '' : 's'}`
}

export function fmtDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds)) return '–'
  const s = Math.max(0, Math.round(totalSeconds))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function daysSince(d: Date | string, now = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(d).getTime()) / 86400_000))
}

export function relativeTime(d: Date | string, now = new Date()): string {
  const diff = (new Date(d).getTime() - now.getTime()) / 1000
  const abs = Math.abs(diff)
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  if (abs < 60) return rtf.format(Math.round(diff), 'second')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day')
  return fmtDate(d)
}

/** "YYYY-MM-DD" for a date in the business time zone. */
export function dayKey(d: Date | string, tz = TZ): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(
    new Date(d),
  )
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

function tzOffsetMs(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return asUtc - utcMs
}

/** Converts a wall-clock time ("2026-12-10", "14:30") in the business zone to a UTC Date. */
export function zonedToUtc(date: string, time: string, tz = TZ): Date {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi, 0)
  let result = guess - tzOffsetMs(guess, tz)
  // Re-check once for DST transitions.
  const offset2 = tzOffsetMs(result, tz)
  result = guess - offset2
  return new Date(result)
}

/** Weekday (0 = Sunday) of a date string in the business zone. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function addDaysToKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

export function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] || full
}

export function initials(full: string): string {
  const parts = full.trim().split(/\s+/)
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}
