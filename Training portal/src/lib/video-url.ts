export type VideoSource = { type: 'upload'; src: string } | { type: 'youtube'; videoId: string } | { type: 'vimeo'; url: string }

/** Turns a YouTube or Vimeo link (including unlisted Vimeo links with a hash) into a playable source. */
export function parseVideoUrl(kind: 'youtube' | 'vimeo', url: string): VideoSource | null {
  try {
    const u = new URL(url)
    if (kind === 'youtube') {
      let id = ''
      if (u.hostname.includes('youtu.be')) id = u.pathname.slice(1)
      else if (u.searchParams.get('v')) id = u.searchParams.get('v')!
      else {
        const m = /\/(embed|shorts|live)\/([^/?]+)/.exec(u.pathname)
        if (m) id = m[2]
      }
      return /^[\w-]{6,20}$/.test(id) ? { type: 'youtube', videoId: id } : null
    }
    const m = /vimeo\.com\/(?:video\/)?(\d+)(?:\/([\w]+))?/.exec(url)
    if (!m) return null
    const hash = m[2] || u.searchParams.get('h')
    return { type: 'vimeo', url: `https://player.vimeo.com/video/${m[1]}?dnt=1${hash ? `&h=${hash}` : ''}` }
  } catch {
    return null
  }
}
