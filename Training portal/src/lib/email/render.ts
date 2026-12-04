import { appUrl } from '../env'
import { BASE_PATH } from '../base-path'

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export function fillTemplate(template: string, vars: Record<string, string | number | null | undefined>): string {
  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_m, key: string) => {
    const v = vars[key]
    return v === null || v === undefined ? '' : String(v)
  })
}

const LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g
const URL_RE = /(https?:\/\/[^\s<]+)/g

function absolutize(url: string) {
  // APP_URL already ends in the /careers prefix, so a link written with it (/careers/portal) is not prefixed twice.
  if (url === BASE_PATH || url.startsWith(BASE_PATH + '/')) url = url.slice(BASE_PATH.length) || '/'
  return url.startsWith('/') ? appUrl() + url : url
}

/** Plain-text version: [Text](url) becomes "Text: url". Blank lines left by empty variables are collapsed. */
export function toText(body: string): string {
  return body
    .replace(LINK_RE, (_m, text: string, url: string) => `${text}: ${absolutize(url)}`)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function inlineHtml(line: string): string {
  // Escape first, then re-insert links.
  const parts: string[] = []
  let last = 0
  for (const m of line.matchAll(LINK_RE)) {
    parts.push(autolink(escapeHtml(line.slice(last, m.index))))
    parts.push(
      `<a href="${escapeHtml(absolutize(m[2]))}" style="color:#0b74c4;text-decoration:underline">${escapeHtml(m[1])}</a>`,
    )
    last = m.index! + m[0].length
  }
  parts.push(autolink(escapeHtml(line.slice(last))))
  return parts.join('')
}

function autolink(escaped: string) {
  return escaped.replace(URL_RE, (u) => `<a href="${u}" style="color:#0b74c4;text-decoration:underline">${u}</a>`)
}

export function toHtml(body: string, opts: { preheader?: string } = {}): string {
  const paragraphs = body
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
  const blocks = paragraphs.map((p) => {
    const button = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)$/.exec(p)
    if (button) {
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="border-radius:10px;background:#1683d8"><a href="${escapeHtml(
        absolutize(button[2]),
      )}" style="display:inline-block;padding:13px 24px;font-weight:600;font-size:15px;color:#ffffff;text-decoration:none;border-radius:10px">${escapeHtml(
        button[1],
      )}</a></td></tr></table>`
    }
    return `<p style="margin:0 0 16px;line-height:1.6">${p.split('\n').map(inlineHtml).join('<br>')}</p>`
  })
  const logo = `${appUrl()}/brand/cleanse-logo.png`
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cleanse Co</title></head>
<body style="margin:0;padding:0;background:#eef2f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f1d36">
${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(opts.preheader)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f8;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="background:#0a1730;border-radius:16px 16px 0 0;padding:22px 32px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="background:#ffffff;border-radius:10px;padding:6px"><img src="${logo}" alt="Cleanse Co" width="34" height="41" style="display:block"></td>
<td style="padding-left:14px;color:#ffffff;font-size:16px;font-weight:700;letter-spacing:.2px">Cleanse Co <span style="color:#7cc8f5;font-weight:500">Careers</span></td>
</tr></table></td></tr>
<tr><td style="background:#ffffff;padding:32px;border-radius:0 0 16px 16px;font-size:15px">${blocks.join('\n')}</td></tr>
<tr><td style="padding:20px 32px;text-align:center;color:#5b6b86;font-size:12px;line-height:1.5">Cleanse Co · Greater Toronto Area<br>You're receiving this because of your application or role in the Cleanse Co hiring portal.</td></tr>
</table></td></tr></table></body></html>`
}
