/**
 * Phone numbers from any country. Accepts what people normally type: an optional leading +,
 * then 7 to 15 digits (the international maximum) separated by spaces, dashes, dots, slashes
 * or brackets, e.g. +1 416 555 0123, +44 (0)20 7946 0958, 0049 30/1234567, 98765 43210.
 * Returns the number as typed with spacing tidied, or null if it can't be a phone number.
 */
export function normalizePhone(input: string): string | null {
  const v = input.trim().replace(/\s+/g, ' ')
  if (!/^[+\d\s().\/-]+$/.test(v)) return null
  const plus = v.indexOf('+')
  if (plus !== v.lastIndexOf('+') || (plus > 0 && /\d/.test(v.slice(0, plus)))) return null
  let digits = v.replace(/\D/g, '')
  if (plus === -1 && digits.startsWith('00')) digits = digits.slice(2) // 00 is the international dialling prefix
  if (digits.length < 7 || digits.length > 15) return null
  return v
}

/** A number for a tel: link. Drops the "(0)" some countries write after the country code. */
export function telHref(phone: string): string {
  const p = phone.trim().startsWith('+') ? phone.replace(/\(0\)/g, '') : phone
  return `tel:${p.replace(/[^\d+]/g, '')}`
}
