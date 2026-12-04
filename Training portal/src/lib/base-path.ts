/**
 * The portal is served under /careers on the Cleanse website (the website forwards every /careers address to it).
 * Next adds this prefix by itself to <Link>, router and redirect() addresses and to its own files. Addresses written
 * out by hand (fetch, sendBeacon, <a href>, <img src>, upload and media URLs) go through withBase().
 * Change it here only: next.config.ts reads it too, and a change needs a new build.
 */
export const BASE_PATH = '/careers'

export function withBase(path: string): string {
  return `${BASE_PATH}${path}`
}
