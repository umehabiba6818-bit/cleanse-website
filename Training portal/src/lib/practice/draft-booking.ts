import 'server-only'
import { z } from 'zod'

/**
 * Checks for the "Create a draft booking" task (public/practice/draft-booking.html).
 * The client, Jessica Taylor, is made up. What she asked for is in her messages on the page;
 * the rules come from the Module 4 video (times below point to it).
 */

const s = (max: number) => z.string().max(max).default('')

export const DraftBookingState = z.object({
  cm: z.enum(['search', 'new', 'sel']),
  cname: s(200),
  cphone: s(60),
  sel: z.number().int().min(0).max(50).nullable().default(null),
  draft: z.boolean(),
  dates: z.array(z.string().max(12)).max(62),
  tp: z.enum(['spec', 'range', 'all']),
  start: s(12),
  from: s(12),
  to: s(12),
  photos: z.boolean(),
  addr: s(300),
  apt: s(100),
  city: s(100),
  post: s(30),
  svc: s(100),
  adm: s(100),
  an: s(3000),
  acc: s(3000),
  park: s(3000),
  ci: s(5000),
  rooms: z.object({ bed: z.number().int().min(0).max(20), bath: z.number().int().min(0).max(20), half: z.number().int().min(0).max(20), kit: z.number().int().min(0).max(20), lr: z.number().int().min(0).max(20), cl: z.number().int().min(0).max(20) }),
  addons: z.array(z.number().int().min(0).max(20)).max(20),
  tax: z.boolean(),
  ov: z.enum(['auto', 'hourly', 'flat']),
  rate: s(20),
  hh: s(20),
  mm: s(20),
})
export type DraftBookingState = z.infer<typeof DraftBookingState>

export type PracticeCheck = { id: string; title: string; at: string; ok: boolean; why: string }

const low = (v: string) => v.toLowerCase().trim()
const digits = (v: string) => v.replace(/\D/g, '')
const ord = (n: number) => n + (['', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th')

/** The two days Jessica offers: the first Tuesday at least 3 days after the page's date, and the Wednesday after it. */
export function draftBookingDays(anchor: string) {
  const [y, m, d] = anchor.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d + 3))
  while (day.getUTCDay() !== 2) day.setUTCDate(day.getUTCDate() + 1)
  const wed = new Date(day)
  wed.setUTCDate(wed.getUTCDate() + 1)
  const key = (x: Date) => `${x.getUTCFullYear()}-${x.getUTCMonth() + 1}-${x.getUTCDate()}`
  return { tue: key(day), wed: key(wed), tueText: ord(day.getUTCDate()), wedText: ord(wed.getUTCDate()) }
}

export function checkDraftBooking(st: DraftBookingState, ctx: { me: string; anchor: string }): PracticeCheck[] {
  const out: PracticeCheck[] = []
  const add = (id: string, title: string, at: string, problems: string[]) => out.push({ id, title, at, ok: problems.length === 0, why: problems.join(' ') })
  let p: string[] = []

  if (st.cm === 'sel') p.push('You picked an existing client. Jessica is new, so she has to be added.')
  else if (st.cm === 'search') p.push('No client was added.')
  else {
    if (low(st.cname).replace(/\s+/g, ' ') !== 'jessica taylor') p.push('Her full name isn’t right.')
    const ph = digits(st.cphone)
    if (!ph.endsWith('4165550187') || ph.length > 11) p.push('Her phone number isn’t right.')
  }
  add('client', 'New client with her name and phone number', '2:12', p)

  add('draft', 'Draft Booking Mode', '2:18', st.draft ? [] : ['It was off. Think about what a new client has to pay before anything is confirmed.'])

  const { tue, wed } = draftBookingDays(ctx.anchor)
  const got = [...new Set(st.dates)].sort().join()
  add('dates', 'The days she asked for', '2:29', got === [tue, wed].sort().join() ? [] : [st.dates.length < 2 ? 'She gave two days, and both work for her. Select every day she can do.' : 'These are not the days in her message.'])

  p = []
  if (st.tp !== 'range') p.push(st.tp === 'spec' ? 'She didn’t give one exact time.' : 'She did give a time.')
  else if (st.from !== '9:00 AM' || st.to !== '11:00 AM') p.push('The window doesn’t match her message.')
  add('time', 'Arrival time', '2:35', p)

  p = []
  if (!(low(st.addr).includes('88') && low(st.addr).includes('sample'))) p.push('The street address is missing or wrong.')
  if (digits(st.apt) !== '1204') p.push('Put her unit number in Apt / Unit / Suite.')
  if (low(st.post).replace(/\s/g, '') !== 'm5v1a1') p.push('The postal code is missing or wrong.')
  if (st.city.trim() && low(st.city) !== 'toronto') p.push('The city is wrong.')
  add('addr', 'Address and unit number', '2:51', p)

  add('svc', 'Service type', '3:01', st.svc === 'Deep Cleaning' ? [] : [st.svc ? 'Not the cleaning she asked for.' : 'No service type was chosen.'])
  add('photos', 'Before and after photos', '11:03', st.photos ? [] : ['Check which kinds of cleaning need Require Before/After Photos.'])
  add('adm', 'Assigned admin', '3:01', st.adm === `${ctx.me} (you)` ? [] : ['Check who the assigned admin should be.'])

  p = []
  if (!/(^|[^\d])40([^\d]|$)/.test(st.an)) p.push('Write our rate in the admin notes.')
  if (!/tax/i.test(st.an)) p.push('Say that tax is added.')
  add('an', 'Admin notes: the rate', '3:11', p)

  p = []
  if (!digits(st.acc).includes('3315')) p.push('Her buzzer code belongs in Access Information.')
  if (!/12/.test(st.park)) p.push('Her parking spot belongs in Parking Instructions.')
  add('acc', 'Buzzer code and parking', '9:32', p)

  p = []
  if (!/\bcats?\b/i.test(st.ci)) p.push('The cleaner needs to know about her cat.')
  if (!/4/.test(st.ci)) p.push('Add the estimated time.')
  if (!/deep/i.test(st.ci)) p.push('Say what kind of cleaning it is.')
  add('ci', 'Cleaner instructions', '3:17', p)

  const r = st.rooms
  add('rooms', 'Rooms and cleaners', '3:35', r.bed === 2 && r.bath === 1 && r.half === 0 && r.kit === 1 && r.lr === 1 && r.cl === 1 ? [] : ['The rooms don’t match her place, or the number of cleaners is off.'])
  add('addons', 'Add-on services', '3:35', st.addons.length ? ['Add-ons are only for clients who book in the app themselves.'] : [])

  p = []
  if (st.ov !== 'hourly') p.push('We set the price ourselves: use Hourly.')
  else {
    if (parseFloat(st.rate) !== 40) p.push('The hourly rate isn’t our standard rate.')
    if (!((parseInt(st.hh) || 0) === 4 && (parseInt(st.mm) || 0) === 30)) p.push('The time isn’t right: use the longest time you estimated.')
  }
  if (!st.tax) p.push('Tax was turned off.')
  add('price', 'Price', '3:49', p)
  return out
}
