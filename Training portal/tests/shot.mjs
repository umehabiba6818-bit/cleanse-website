// Screenshot helper: node tests/shot.mjs <path> <out.png> [width] [height] [fullPage]
import { chromium } from 'playwright'

const [, , path = '/', out = 'tests/.artifacts/shot.png', w = '1440', h = '900', full = 'true'] = process.argv
const base = process.env.BASE_URL || 'http://localhost:3000'
const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: 1 })
if (process.env.COOKIE) {
  const [name, value] = process.env.COOKIE.split('=')
  await ctx.addCookies([{ name, value, url: base }])
}
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.goto(base + path, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.screenshot({ path: out, fullPage: full === 'true' })
console.log('saved', out, errors.length ? 'ERRORS: ' + errors.join(' | ') : 'no console errors')
await browser.close()
