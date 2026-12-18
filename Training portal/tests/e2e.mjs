/**
 * End-to-end test of the whole hiring journey, from both sides.
 *
 *   npm run build && npm run test:e2e
 *
 * It starts its own production server on port 3100 with a throwaway data folder
 * (tests/.artifacts/data) and a local SMTP sink, so real email delivery and the
 * links inside emails are exercised. Nothing touches the development database.
 *
 * Needs Google Chrome installed (Playwright drives it with a fake camera and microphone).
 */
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ART = path.join(ROOT, 'tests', '.artifacts')
const DATA = path.join(ART, 'data')
const SHOTS = path.join(ART, 'shots')
const PORT = 3100
const SMTP_PORT = 2526
// The portal is served under /careers (src/lib/base-path.ts). Addresses read from a page already carry it, so they go after ORIGIN.
const ORIGIN = `http://localhost:${PORT}`
const BASE = `${ORIGIN}/careers`
const SETUP_TOKEN = 'e2e-setup-token-0123456789'
const OWNER = { name: 'Olivia Owner', email: 'owner@example.test', password: 'OwnerPass12345' }
const REVIEWER = { name: 'Riley Reviewer', email: 'reviewer@example.test', password: 'ReviewPass12345' }
const CAND = { name: 'Casey Candidate', email: 'casey@example.test', phone: '4165550123', password: 'CandidatePass123' }
const CAND2 = { name: 'Jordan Voice', email: 'jordan@example.test', phone: '+44 20 7946 0958' } // any country's number is accepted
const CAND3 = { name: 'Sam Overseas', email: 'sam@example.test', phone: '+61 4 1234 5678', password: 'CandidatePass456' }
const HEADED = process.env.HEADED === '1'

const results = []
function step(name) {
  console.log(`\n▶ ${name}`)
  results.push(name)
}
function ok(msg) {
  console.log(`  ✓ ${msg}`)
}

/* ------------------------------------------------------------------ */
/* SMTP sink                                                           */
/* ------------------------------------------------------------------ */

const mail = []
function decodeQP(s) {
  return s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
}
function startSmtp() {
  const server = net.createServer((sock) => {
    let state = 'cmd'
    let buf = ''
    let cur = { from: '', to: [], raw: '' }
    sock.write('220 sink ESMTP\r\n')
    sock.on('data', (chunk) => {
      buf += chunk.toString('latin1')
      while (true) {
        if (state === 'data') {
          const end = buf.indexOf('\r\n.\r\n')
          if (end === -1) return
          cur.raw = buf.slice(0, end)
          buf = buf.slice(end + 5)
          const decoded = decodeQP(cur.raw)
          const subject = (decoded.match(/^Subject: (.*)$/m) || [])[1] || ''
          mail.push({ ...cur, decoded, subject: Buffer.from(subject, 'latin1').toString('utf8') })
          cur = { from: '', to: [], raw: '' }
          state = 'cmd'
          sock.write('250 OK queued\r\n')
          continue
        }
        const nl = buf.indexOf('\r\n')
        if (nl === -1) return
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 2)
        const cmd = line.slice(0, 4).toUpperCase()
        if (cmd === 'EHLO' || cmd === 'HELO') sock.write('250-sink\r\n250-8BITMIME\r\n250 SIZE 52428800\r\n')
        else if (cmd === 'MAIL') {
          cur.from = line
          sock.write('250 OK\r\n')
        } else if (cmd === 'RCPT') {
          cur.to.push((line.match(/<([^>]+)>/) || [])[1]?.toLowerCase())
          sock.write('250 OK\r\n')
        } else if (cmd === 'DATA') {
          state = 'data'
          sock.write('354 End data with <CR><LF>.<CR><LF>\r\n')
        } else if (cmd === 'QUIT') {
          sock.write('221 Bye\r\n')
          sock.end()
        } else sock.write('250 OK\r\n')
      }
    })
    sock.on('error', () => {})
  })
  return new Promise((r) => server.listen(SMTP_PORT, '127.0.0.1', () => r(server)))
}

async function waitForMail(to, subjectRe, timeout = 90_000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const m = mail.find((x) => x.to.includes(to.toLowerCase()) && subjectRe.test(x.subject) && !x.used)
    if (m) {
      m.used = true
      return m
    }
    await sleep(500)
  }
  throw new Error(`No email to ${to} matching ${subjectRe} within ${timeout / 1000}s. Got: ${mail.map((m) => `${m.to} "${m.subject}"`).join(' | ')}`)
}
const linkIn = (m, re) => {
  const hit = m.decoded.match(re)
  if (!hit) throw new Error(`No link ${re} in email "${m.subject}"`)
  return hit[0].replace(/[).,]+$/, '')
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------------------------------------------ */
/* Server                                                              */
/* ------------------------------------------------------------------ */

let server = null
async function startServer(overrides = {}) {
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(PORT),
    DATA_DIR: DATA,
    APP_URL: BASE,
    APP_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e-secret',
    SETUP_TOKEN,
    EMAIL_PROVIDER: 'smtp',
    SMTP_URL: `smtp://127.0.0.1:${SMTP_PORT}`,
    EMAIL_FROM: 'Cleanse Co Careers <careers@example.test>',
    CRON_SECRET: 'e2e-cron-secret',
    DATABASE_URL: '',
    STORAGE_DRIVER: 'local',
    STORAGE_DIR: '',
    TRANSCRIPTION_PROVIDER: 'none',
    ...overrides,
  }
  server = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(PORT)], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] })
  const log = fs.createWriteStream(path.join(ART, 'server.log'), { flags: 'a' })
  server.stdout.pipe(log)
  server.stderr.pipe(log)
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${BASE}/sales-rep`)
      if (r.ok) return
    } catch {
      /* not up yet */
    }
    await sleep(500)
  }
  throw new Error('Server did not start; see tests/.artifacts/server.log')
}
async function stopServer() {
  if (!server) return
  const s = server
  server = null
  await new Promise((r) => {
    s.once('exit', r)
    s.kill()
    setTimeout(r, 5000)
  })
}

/* ------------------------------------------------------------------ */
/* Fixtures                                                            */
/* ------------------------------------------------------------------ */

async function makeFixtures() {
  const { default: ffmpeg } = await import('ffmpeg-static')
  const video = path.join(ART, 'training.mp4')
  if (!fs.existsSync(video)) {
    execFileSync(ffmpeg, ['-y', '-f', 'lavfi', '-i', 'testsrc=duration=6:size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', video], { stdio: 'ignore' })
  }
  const pdf = path.join(ART, 'resume.pdf')
  fs.writeFileSync(
    pdf,
    '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  )
  return { video, pdf }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true })
}
async function expectToast(page, re) {
  await page.getByText(re).first().waitFor({ timeout: 30_000 })
}
async function login(page, url, email, password) {
  await page.goto(BASE + url)
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}
async function setPassword(page, link, password) {
  await page.goto(link)
  await page.fill('#password', password)
  await page.fill('#confirm', password)
  await page.getByRole('button', { name: 'Save password and continue' }).click()
}
async function record(page, seconds) {
  // "Turn on your camera" when video is the only option (the intro), "Video" when voice is offered too.
  await page.getByRole('button', { name: /^(Video|Turn on your camera)/ }).first().click()
  await page.getByRole('button', { name: 'Start recording' }).click()
  await sleep((3 + seconds) * 1000)
  await page.getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('button', { name: /Use this recording/ }).click()
  await page.getByText(/recording saved/i).first().waitFor({ timeout: 60_000 })
}
async function recordVoice(page, seconds) {
  await page.getByRole('button', { name: /^Voice only/ }).first().click()
  await page.getByRole('button', { name: 'Start recording' }).click()
  await sleep((3 + seconds) * 1000)
  await page.getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('button', { name: /Use this recording/ }).click()
  await page.getByText(/recording saved/i).first().waitFor({ timeout: 60_000 })
}

async function apply(page, c, files) {
  await page.goto(`${BASE}/sales-rep`)
  await page.getByText('Tell us about yourself.').first().waitFor() // the intro questions are listed on the job page
  await page.getByRole('link', { name: /apply/i }).first().click()
  await page.waitForURL(/\/apply/)
  await page.fill('#fullName', c.name)
  await page.fill('#email', c.email)
  assert.equal(await page.locator('#area').count(), 0, 'the application form no longer asks for a city or area')
  await page.fill('#phone', '12345')
  await page.getByRole('button', { name: 'Continue' }).click({ force: true }) // locked: the click only names what's wrong
  await page.getByText('Enter a valid phone number').first().waitFor()
  await page.fill('#phone', c.phone)
  await page.getByRole('button', { name: 'Continue' }).click()
  // Continue stays locked until every required field on the step is in; a click names what's missing.
  await page.getByText('Mornings', { exact: true }).click()
  await page.getByText('Weekends', { exact: true }).click()
  await page.selectOption('#experience', '1–2 years')
  await page.getByText(/Still needed: languages and how you heard about us/).first().waitFor()
  assert.equal(await page.getByRole('button', { name: 'Continue' }).getAttribute('aria-disabled'), 'true', 'Continue is locked while fields are missing')
  await page.getByRole('button', { name: 'Continue' }).click({ force: true })
  await page.getByText('Choose at least one language.').first().waitFor()
  await page.getByRole('button', { name: 'English' }).click()
  await page.selectOption('#source', 'Indeed')
  await page.getByText('All set').first().waitFor()
  await page.getByRole('button', { name: 'Continue' }).click()
  // The résumé is required (LinkedIn is optional).
  await page.getByRole('button', { name: 'Continue' }).click({ force: true })
  await page.getByText('Upload your résumé to continue.').first().waitFor()
  await page.locator('input[type=file]').first().setInputFiles(files.pdf)
  await page.getByText('resume.pdf').first().waitFor({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Continue' }).click()
  // The intro is a video recorded on the page: no voice-only option and no way to pick a file.
  await page.getByRole('button', { name: /Turn on your camera/ }).waitFor()
  assert.equal(await page.getByRole('button', { name: /Voice only/ }).count(), 0, 'no voice-only intro')
  assert.equal(await page.locator('input[type=file]').count(), 0, 'no file picker for the intro')
  assert.equal(await page.getByRole('button', { name: /upload/i }).count(), 0, 'no upload button for the intro')
  await page.getByText('What is your previous work experience?').first().waitFor()
  await page.getByText('Up to 3:00').first().waitFor()
  assert.equal(await page.getByText(/Aim for/).count(), 0, 'no minimum length is asked for')
  // While recording, the questions show one at a time.
  await page.getByRole('button', { name: 'Turn on your camera' }).click()
  await page.getByRole('button', { name: 'Start recording' }).click()
  await page.getByText('Question 1 of 5').waitFor()
  await sleep(5000)
  await page.getByRole('button', { name: 'Next question' }).click()
  await page.getByText('Question 2 of 5').waitFor()
  await page.getByText('What is your education?').first().waitFor()
  await sleep(2000)
  await page.getByRole('button', { name: 'Stop recording' }).click()
  await page.getByRole('button', { name: /Use this recording/ }).click()
  await page.getByText(/recording saved/i).first().waitFor({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.locator('label:has-text("I consent") input[type=checkbox]').check()
  await page.getByRole('button', { name: 'Submit application' }).click()
  await page.waitForURL(/\/apply\/submitted/, { timeout: 60_000 })
}

/* ------------------------------------------------------------------ */
/* The run                                                             */
/* ------------------------------------------------------------------ */

async function main() {
  fs.rmSync(DATA, { recursive: true, force: true })
  fs.mkdirSync(SHOTS, { recursive: true })
  fs.writeFileSync(path.join(ART, 'server.log'), '')
  const files = await makeFixtures()
  const smtp = await startSmtp()
  await startServer()
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: !HEADED,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
  })
  const newCtx = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await ctx.grantPermissions(['camera', 'microphone'], { origin: BASE })
    return ctx
  }

  try {
    /* ---------------- Owner setup ---------------- */
    step('Owner creates the first account with the setup token')
    const adminCtx = await newCtx()
    const admin = await adminCtx.newPage()
    await admin.goto(`${BASE}/admin/login`)
    await admin.waitForURL(/\/admin\/setup/)
    await admin.fill('#setupToken', 'wrong-token')
    await admin.fill('#name', OWNER.name)
    await admin.fill('#email', OWNER.email)
    await admin.fill('#password', OWNER.password)
    await admin.getByRole('button', { name: 'Create owner account' }).click()
    await admin.getByText("That setup token doesn't match.").first().waitFor()
    assert.equal(await admin.inputValue('#email'), OWNER.email, 'email is kept after an error')
    assert.equal(await admin.inputValue('#name'), OWNER.name, 'name is kept after an error')
    ok('wrong setup token rejected; name and email kept')
    await admin.fill('#setupToken', ' `' + SETUP_TOKEN + '` ') // pasted with the backticks from a chat message: still accepted
    await admin.fill('#password', OWNER.password)
    await admin.getByRole('button', { name: 'Create owner account' }).click()
    await admin.waitForURL(`${BASE}/admin`)
    await admin.getByText('Finish setting up the portal').first().waitFor()
    ok('dashboard shows the setup checklist')
    await shot(admin, '01-admin-dashboard-empty')

    step('Owner adjusts settings (short intro for the test, 3-question quiz)')
    await admin.goto(`${BASE}/admin/settings?tab=application`)
    await admin.fill('#s-intro_min_seconds', '3')
    await admin.getByRole('button', { name: 'Save changes' }).click()
    await expectToast(admin, 'Settings saved')
    await admin.goto(`${BASE}/admin/settings?tab=training`)
    await admin.fill('#s-quiz_question_count', '3')
    await admin.getByRole('button', { name: 'Save changes' }).click()
    await expectToast(admin, 'Settings saved')
    await admin.goto(`${BASE}/admin/settings?tab=integrations`)
    await admin.getByText('Email delivery').first().waitFor()
    await shot(admin, '02-settings-integrations')
    ok('settings saved')

    step('Owner writes three quiz questions')
    await admin.goto(`${BASE}/admin/questions`)
    await admin.getByRole('button', { name: 'Add the first question' }).click()
    for (let i = 1; i <= 3; i++) {
      await admin.fill('#q-text', `Test question ${i}?`)
      await admin.getByLabel('Answer 1', { exact: true }).fill(`Wrong ${i}a`)
      await admin.getByLabel('Answer 2', { exact: true }).fill(`Right answer ${i}`)
      await admin.getByLabel('Answer 3', { exact: true }).fill(`Wrong ${i}b`)
      await admin.getByLabel('Answer 4', { exact: true }).fill(`Wrong ${i}c`)
      await admin.getByLabel('Mark answer 2 correct').check()
      await admin.getByRole('button', { name: i < 3 ? 'Save and add another' : 'Save question' }).click()
      await expectToast(admin, 'Question saved')
      if (i < 3) await admin.waitForFunction((n) => document.querySelector('#q-text')?.value === '' && document.body.innerText.includes(`Test question ${n}?`), i)
    }
    await admin.getByText('Test question 3?').first().waitFor()
    ok('3 questions in the bank')

    step('Owner adds a quiz to module 1 from a file')
    const quizFile = path.join(ART, 'module-quiz.json')
    const MODULE_1 = 'Welcome to Cleanse Co'
    fs.writeFileSync(
      quizFile,
      JSON.stringify({ questions: Array.from({ length: 7 }, (_, i) => ({ module: MODULE_1, question: `Module question ${i + 1}?`, answers: ['Wrong A', 'Right one', 'Wrong B'], correct: 2, explanation: `Because ${i + 1}.`, videoAt: 2 })) }),
    )
    const addFile = async () => {
      await admin.getByRole('button', { name: 'Add from a file' }).click()
      await admin.locator('dialog[open] input[type=file]').setInputFiles(quizFile)
      await admin.getByText('7 questions', { exact: true }).waitFor()
      await shot(admin, '02-question-file')
      await admin.getByRole('button', { name: 'Add questions' }).click()
      await expectToast(admin, 'Questions added')
    }
    await addFile()
    await admin.getByText('Module question 7?').first().waitFor()
    await admin.goto(`${BASE}/admin/questions`)
    await addFile()
    assert.equal(await admin.locator('li').filter({ hasText: 'Module question 1?' }).count(), 1, 'adding the same file twice adds nothing new')
    ok('7 module questions added; the same file again adds none')

    step('Owner uploads a training video to module 1')
    await admin.goto(`${BASE}/admin/training`)
    await admin.getByRole('link', { name: 'Edit' }).first().click()
    await admin.waitForURL(/\/admin\/training\/.+/)
    await admin.locator('input[type=file][accept*="video"]').setInputFiles(files.video)
    await expectToast(admin, 'Video saved')
    ok('video uploaded')
    await shot(admin, '03-module-editor')

    step('Owner adds the practice task to module 2')
    await admin.goto(`${BASE}/admin/training`)
    await admin.getByRole('link', { name: 'Edit' }).nth(1).click()
    await admin.waitForURL(/\/admin\/training\/.+/)
    await admin.locator('#m-practice').selectOption('draft-booking')
    await admin.getByRole('button', { name: 'Save content' }).click()
    await expectToast(admin, 'Module saved')
    ok('module 2 has the draft booking practice task')

    step('Owner adds a step-by-step practice task to module 3')
    await admin.goto(`${BASE}/admin/training`)
    await admin.getByRole('link', { name: 'Edit' }).nth(2).click()
    await admin.waitForURL(/\/admin\/training\/.+/)
    await admin.locator('#m-practice').selectOption('service-match')
    await admin.getByRole('button', { name: 'Save content' }).click()
    await expectToast(admin, 'Module saved')
    ok('module 3 has the "Match clients to the right service" task')

    step('Owner adds interview times')
    await admin.goto(`${BASE}/admin/interviews`)
    await admin.getByRole('button', { name: 'Add times' }).first().click()
    await admin.getByRole('button', { name: /^Add \d+ times?$/ }).click()
    await expectToast(admin, /times? added/)
    ok('slots created')
    await shot(admin, '04-interviews')

    step('Owner invites a reviewer')
    await admin.goto(`${BASE}/admin/team`)
    await admin.getByRole('button', { name: 'Invite someone' }).click()
    await admin.fill('#i-name', REVIEWER.name)
    await admin.fill('#i-email', REVIEWER.email)
    await admin.getByRole('button', { name: 'Send invite' }).click()
    await expectToast(admin, 'Invitation sent')
    const invite = await waitForMail(REVIEWER.email, /invited to the Cleanse Co hiring portal/)
    const inviteLink = linkIn(invite, new RegExp(`${BASE}/set-password/[A-Za-z0-9_-]+`))
    ok('invite email delivered')

    /* ---------------- Careers home and the cleaner page ---------------- */
    step('Careers home lists both roles; cleaners are sent to the app')
    {
      const ctx = await newCtx()
      const page = await ctx.newPage()
      await page.goto(BASE)
      await page.getByRole('heading', { name: 'Careers at Cleanse' }).waitFor()
      assert.ok(await page.locator('a[href="/careers/sales-rep"]').count(), 'careers home links to the sales rep role')
      await page.getByRole('link', { name: /Join as a cleaner/ }).first().click()
      await page.waitForURL(/\/careers\/cleaner$/)
      await page.getByText('on your own schedule').first().waitFor()
      assert.ok(await page.locator('a[href^="https://apps.apple.com/"]').count(), 'App Store link')
      assert.ok(await page.locator('a[href^="https://play.google.com/"]').count(), 'Google Play link')
      assert.equal(await page.locator('form, input[type=file]').count(), 0, 'cleaners apply in the app, not on this page')
      await page.locator('#hours').fill('40')
      await page.getByText('$3,810').waitFor()
      for (const src of await page.locator('img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src')))) {
        assert.equal((await fetch(ORIGIN + src)).status, 200, `image ${src} loads`)
      }
      await shot(page, '00-cleaner-page')
      await ctx.close()
      ok('both roles listed; cleaner page has the app links, the calculator and its images')
    }

    /* ---------------- Candidate applies ---------------- */
    step('Candidate applies with a video intro and résumé')
    const candCtx = await newCtx()
    const cand = await candCtx.newPage()
    await apply(cand, CAND, files)
    await shot(cand, '05-application-submitted')
    // The server also refuses an intro that isn't a browser-recorded video (voice only, or a file such as .mov or .mp3).
    for (const [filename, contentType] of [['intro-audio.m4a', 'audio/mp4'], ['intro-audio.webm', 'audio/webm'], ['my-video.mov', 'video/quicktime'], ['voice.mp3', 'audio/mpeg']]) {
      const r = await fetch(`${BASE}/api/uploads/init`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ purpose: 'intro', filename, size: 10_000, contentType }) })
      assert.equal(r.status, 415, `intro upload of ${filename} is refused`)
    }
    const received = await waitForMail(CAND.email, /got your application/)
    const setLink = linkIn(received, new RegExp(`${BASE}/set-password/[A-Za-z0-9_-]+`))
    await waitForMail(OWNER.email, /New applicant: Casey Candidate/)
    ok('confirmation and admin emails delivered')

    step('Candidate sets a password from the email link')
    await setPassword(cand, setLink, CAND.password)
    await cand.waitForURL(/\/portal/)
    await cand.getByText("We're reviewing your application").first().waitFor()
    await shot(cand, '06-portal-applied')
    ok('portal shows the application under review')

    /* ---------------- Owner moves to training (drag) ---------------- */
    step('Owner drags the candidate to Training on the pipeline board')
    await admin.goto(`${BASE}/admin/pipeline`)
    const handle = admin.getByRole('button', { name: `Drag ${CAND.name}` })
    await handle.waitFor()
    const target = admin.locator('section[aria-label="Training"]')
    const hb = await handle.boundingBox()
    const tb = await target.boundingBox()
    await admin.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
    await admin.mouse.down()
    await admin.mouse.move(hb.x + 30, hb.y + 10, { steps: 5 })
    await admin.mouse.move(tb.x + tb.width / 2, tb.y + 120, { steps: 15 })
    await admin.mouse.up()
    await admin.getByRole('heading', { name: `Move ${CAND.name} to Training?` }).waitFor()
    await shot(admin, '07-pipeline-move-dialog')
    await admin.getByRole('button', { name: 'Move to Training' }).click()
    await expectToast(admin, 'Moved to Training')
    await waitForMail(CAND.email, /moved to training/i)
    ok('moved, training email delivered')

    /* ---------------- Candidate training ---------------- */
    step('Candidate completes all 8 modules (module 1 needs 90% of the video watched and its quiz passed)')
    for (let i = 0; i < 8; i++) {
      await cand.goto(`${BASE}/portal/training`)
      await cand.getByRole('link', { name: new RegExp(`(Start|Continue) module ${i + 1}$`) }).click()
      await cand.waitForURL(/\/portal\/training\/.+/)
      const markBtn = cand.getByRole('button', { name: 'Mark complete' })
      if (i === 0) {
        await cand.locator('video').waitFor({ timeout: 60_000 })
        assert.equal(await markBtn.count(), 0, 'a module with a quiz has no Mark complete button')
        await cand.getByText("The quiz opens when you've watched 90% of the video.").waitFor()
        assert.equal(await cand.getByRole('button', { name: 'Start the quiz' }).count(), 0, 'no quiz before the video is watched')
        const play = () =>
          cand.evaluate(() => {
            const v = document.querySelector('video')
            v.muted = true
            return v.play()
          })
        await play()
        await cand.getByRole('button', { name: 'Start the quiz' }).waitFor({ timeout: 60_000 })
        await shot(cand, '08-module-video')
        const module1 = cand.url()
        const asked = () => cand.locator('#quiz legend').evaluateAll((els) => els.map((e) => e.textContent.replace(/^\d+\.\s*/, '').trim()))
        const answer = async (pick) => {
          for (const fs_ of await cand.locator('#quiz fieldset').all()) await fs_.getByText(pick, { exact: true }).click()
        }
        // First try: all wrong. It says so, links back to the video, and does not give the answers away.
        await cand.getByRole('button', { name: 'Start the quiz' }).click()
        await cand.getByText('0 of 5 answered').waitFor()
        const first = await asked()
        assert.equal(new Set(first).size, 5, 'five different questions')
        assert.ok(!(await cand.content()).includes('Because '), 'explanations are not in the page during a try')
        assert.equal(await cand.getByRole('button', { name: 'Submit answers' }).isDisabled(), true, 'every question must be answered')
        await shot(cand, '08b-module-quiz')
        await answer('Wrong A')
        await cand.getByRole('button', { name: 'Submit answers' }).click()
        await cand.getByText('Not yet: 0 of 5 right').waitFor()
        assert.equal(await cand.locator('#quiz').getByText(/Right answer|Because/).count(), 0, 'a failed try does not show the answers')
        await shot(cand, '08c-module-quiz-failed')
        await cand.getByRole('button', { name: 'Watch this part again (0:02)' }).first().click()
        await cand.waitForFunction(() => document.querySelector('video').currentTime >= 2)
        await cand.goto(`${BASE}/portal/training`)
        assert.equal(await cand.getByRole('link', { name: /Module 2/ }).count(), 0, 'module 2 stays locked after a failed quiz')
        await cand.getByText('Quiz is next').first().waitFor()
        // Second try: the two questions not seen yet are in it, and it survives leaving the page.
        await cand.goto(module1)
        await cand.getByText('Last try: 0 of 5 right.').waitFor()
        await cand.getByRole('button', { name: 'Try again' }).click()
        await cand.getByText('0 of 5 answered').waitFor()
        const second = await asked()
        assert.equal(second.filter((q) => !first.includes(q)).length, 2, 'a new try brings the questions not asked yet')
        await cand.reload()
        await cand.getByRole('button', { name: 'Continue the quiz' }).click()
        assert.deepEqual(await asked(), second, 'the open try is the same after a refresh')
        await answer('Right one')
        await cand.locator('#quiz fieldset').first().getByText('Wrong B', { exact: true }).click() // 4 of 5 is enough
        await cand.getByRole('button', { name: 'Submit answers' }).click()
        await cand.getByText('You passed: 4 of 5 right').waitFor()
        await expectToast(cand, 'Module complete. The next one is unlocked.')
        await cand.getByText('Next module').first().waitFor()
        await shot(cand, '08d-module-quiz-passed')
        await cand.reload()
        await cand.getByText('You passed this quiz with 4 of 5 right.').waitFor()
        ok('module 1: failed once, retried with other questions, passed 4 of 5; module 2 opened')
        continue
      }
      if (i === 1) {
        assert.equal(await markBtn.count(), 0, 'a module with a practice task has no Mark complete button')
        await cand.getByText('Practice task: Create a draft booking').waitFor()
        await shot(cand, '08e-module-practice')
        await cand.getByRole('link', { name: 'Start the practice task' }).click()
        await cand.waitForURL(/\/practice\/draft-booking\.html/)
        await cand.locator('#page.on').waitFor()
        assert.ok(!(await cand.content()).includes('4165550187'), 'the practice page holds no answers')
        const [tue, wed] = await cand.evaluate(() => [dkey(TUE), dkey(WED)])
        const pickDay = async (k) => {
          if (!(await cand.locator(`[data-a=day][data-k="${k}"]`).count())) await cand.click('[data-a=mnext]')
          await cand.click(`[data-a=day][data-k="${k}"]`)
        }
        // First try: the usual mistakes. It says what is wrong, and the next module stays locked.
        await cand.click('[data-a=fab]')
        await cand.click('[data-a=svc-int]')
        await cand.click('[data-a=cnew]')
        await cand.fill('[data-k=cname]', 'Jessica Taylor')
        await cand.fill('[data-k=cphone]', '416-555-0187')
        await pickDay(tue)
        await cand.locator('[data-k=adm]').selectOption({ index: 1 })
        await cand.click('[data-a=create]')
        await cand.getByText('Not yet. Fix the red ones.').waitFor()
        assert.equal(await cand.locator('#res .sc').textContent(), '3/14')
        await shot(cand, '08f-practice-failed')
        const look = await cand.context().newPage()
        await look.goto(`${BASE}/portal/training`)
        assert.equal(await look.getByRole('link', { name: /Module 3/ }).count(), 0, 'module 3 stays locked until the task is passed')
        await look.close()
        // Fix it in place and pass.
        await cand.click('#fix')
        await cand.click('[data-a=draft]')
        await pickDay(wed)
        await cand.click('[data-a=tp][data-v=range]')
        await cand.locator('[data-k=from]').selectOption('9:00 AM')
        await cand.locator('[data-k=to]').selectOption('11:00 AM')
        await cand.click('[data-a=photos]')
        await cand.fill('[data-k=addr]', '88 Sample Street')
        await cand.fill('[data-k=apt]', '1204')
        await cand.fill('[data-k=post]', 'M5V 1A1')
        await cand.locator('[data-k=svc]').selectOption('Deep Cleaning')
        await cand.fill('[data-k=an]', '$40 an hour + tax')
        await cand.fill('[data-k=acc]', 'Buzzer 3315')
        await cand.fill('[data-k=park]', 'Visitor parking, spot 12')
        await cand.fill('[data-k=ci]', 'Deep cleaning, 2 bed 1 bath condo. She has a cat, keep the balcony door closed. Estimated time 4-4.5 hours.')
        for (const [k, n] of [['bed', 2], ['bath', 1], ['kit', 1], ['lr', 1]]) for (let j = 0; j < n; j++) await cand.click(`[data-a=inc][data-r=${k}]`)
        await cand.click('[data-a=ov][data-v=hourly]')
        await cand.fill('[data-k=rate]', '40')
        await cand.fill('[data-k=hh]', '4')
        await cand.fill('[data-k=mm]', '30')
        await cand.click('[data-a=create]')
        await cand.getByText('Task passed. Well done!').waitFor()
        assert.equal(await cand.locator('#res .sc').textContent(), '14/14')
        await shot(cand, '08g-practice-passed')
        await cand.getByRole('link', { name: 'Next module →' }).click()
        await cand.waitForURL(/\/portal\/training\/.+/)
        await cand.goto(`${BASE}/portal/training`)
        await cand.getByRole('link', { name: /(Start|Continue) module 3$/ }).waitFor()
        ok('module 2: practice task failed 3 of 14, fixed, passed 14 of 14; module 3 opened')
        continue
      }
      if (i === 2) {
        assert.equal(await markBtn.count(), 0, 'a module with a practice task has no Mark complete button')
        await cand.getByText('Practice task: Match clients to the right service').waitFor()
        await cand.getByRole('link', { name: 'Start the practice task' }).click()
        await cand.waitForURL(/\/practice\/task\.html\?t=service-match/)
        await cand.locator('#page.on').waitFor()
        assert.ok(!(await cand.content()).includes('"answer"'), 'the step page holds no answers')
        const right = ['Move-in or move-out clean', 'Regular clean', 'Post-construction clean', 'Airbnb clean', 'Deep clean', 'Commercial clean', 'Our carpet shampoo is a machine deep clean', 'Yes, we serve the whole GTA', 'You can tell us, and we’ll pass it on']
        const walk = async (first) => {
          for (let s = 0; s < right.length; s++) {
            await cand.locator('#stage .sh span', { hasText: `Step ${s + 1} of 9` }).waitFor()
            await cand.locator('#stage .opt', { hasText: s === 0 && first ? 'Regular clean' : right[s] }).click()
            await cand.click('#next')
          }
        }
        await walk(true)
        await cand.getByText('Not yet. Fix the red ones.').waitFor()
        assert.equal(await cand.locator('.rh .sc').textContent(), '8/9')
        await shot(cand, '08h-steps-task-failed')
        const look = await cand.context().newPage()
        await look.goto(`${BASE}/portal/training`)
        assert.equal(await look.getByRole('link', { name: /Module 4/ }).count(), 0, 'module 4 stays locked until the task is passed')
        await look.close()
        await cand.click('#fix')
        await walk(false)
        await cand.getByText('Task passed. Well done!').waitFor()
        assert.equal(await cand.locator('.rh .sc').textContent(), '9/9')
        await shot(cand, '08i-steps-task-passed')
        await cand.getByRole('link', { name: 'Next module →' }).click()
        await cand.waitForURL(/\/portal\/training\/.+/)
        await cand.goto(`${BASE}/portal/training`)
        await cand.getByRole('link', { name: /(Start|Continue) module 4$/ }).waitFor()
        ok('module 3: step-by-step task failed 8 of 9, fixed, passed 9 of 9; module 4 opened')
        continue
      }
      await markBtn.click()
      await expectToast(cand, i < 7 ? 'Module complete. The next one is unlocked.' : 'Training complete! Your tests are unlocked.')
    }
    await cand.goto(`${BASE}/portal`)
    await cand.getByText('Training complete. Your tests are open').first().waitFor()
    ok('training complete; tests unlocked')

    /* ---------------- Candidate tests ---------------- */
    step('Candidate passes the timed quiz')
    await cand.goto(`${BASE}/portal/tests`)
    await shot(cand, '09-tests')
    await cand.getByRole('button', { name: 'Start the quiz' }).click()
    await cand.getByRole('button', { name: 'Start now' }).click()
    await cand.waitForURL(/\/portal\/tests\/quiz/)
    for (let i = 0; i < 3; i++) {
      await cand.getByRole('radio', { name: /Right answer/ }).click()
      if (i < 2) await cand.getByRole('button', { name: /^Next/ }).click()
    }
    await shot(cand, '10-quiz')
    await cand.getByRole('button', { name: 'Submit quiz' }).click()
    await cand.getByRole('button', { name: 'Submit', exact: true }).click()
    await cand.getByText(/100%/).first().waitFor({ timeout: 30_000 })
    ok('quiz scored 100%')

    step('Candidate answers the four roleplays (one video, one voice, two written; nothing uploaded)')
    await cand.goto(`${BASE}/portal/tests`)
    const hrefs = await cand.locator('a[href^="/careers/portal/tests/roleplay/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
    assert.equal(hrefs.length, 4, 'four seeded scenarios')
    let recorded = 0
    for (const href of hrefs) {
      await cand.goto(ORIGIN + href)
      if (await cand.locator('textarea').count()) {
        await cand.locator('textarea').fill('I would apologise, explain what happened, and offer the next available option. Then I would follow up to confirm the fix.')
      } else {
        // Roleplays offer video or voice, both recorded on the page; there is no file picker.
        await cand.getByRole('button', { name: /^Voice only/ }).waitFor()
        assert.equal(await cand.locator('input[type=file]').count(), 0, 'no file picker for roleplay answers')
        if (recorded++ === 0) await record(cand, 3)
        else await recordVoice(cand, 3)
      }
      await cand.getByRole('button', { name: 'Submit answer' }).click()
      await cand.getByRole('button', { name: 'Submit', exact: true }).click()
      await cand.waitForURL(/\/portal\/tests(\?.*)?$/, { timeout: 60_000 })
    }
    await cand.goto(`${BASE}/portal`)
    await cand.getByText('Your tests are submitted').first().waitFor()
    await waitForMail(OWNER.email, /Roleplays ready to grade/)
    ok('auto-moved to Tests submitted; admins notified')

    /* ---------------- Owner grades ---------------- */
    step('Owner grades the roleplays, rates the stage and adds a note')
    await admin.goto(`${BASE}/admin/grading`)
    await admin.getByText('Needs grading').first().waitFor()
    await shot(admin, '11-grading-queue')
    await admin.getByRole('link', { name: new RegExp(CAND.name) }).first().click()
    await admin.waitForURL(/tab=assessments/)
    const forms = admin.locator('form').filter({ has: admin.getByRole('radiogroup', { name: 'Tone' }) })
    const n = await forms.count()
    assert.equal(n, 4)
    for (let i = 0; i < n; i++) {
      const f = forms.nth(i)
      await f.getByRole('radiogroup', { name: 'Tone' }).getByText('4', { exact: true }).click()
      await f.getByRole('radiogroup', { name: 'Accuracy' }).getByText('5', { exact: true }).click()
      await f.getByRole('radiogroup', { name: 'Problem-solving' }).getByText('4', { exact: true }).click()
      await f.locator('textarea').fill(`Clear and calm (answer ${i + 1}).`)
      await f.getByRole('button', { name: 'Save score' }).click()
      await expectToast(admin, 'Score saved')
      await sleep(500)
    }
    await admin.getByRole('radio', { name: '4 stars' }).first().click()
    await expectToast(admin, 'Rating saved')
    await admin.getByPlaceholder('Add a note for your team…').fill('Strong written answers. Invite to interview.')
    await admin.getByRole('button', { name: 'Add note' }).click()
    await expectToast(admin, 'Note added')
    await shot(admin, '12-profile-assessments')
    ok('4 roleplays scored, stage rated, note saved')

    step('Owner invites the candidate to interview')
    await admin.getByRole('button', { name: 'Move to stage' }).click()
    await admin.getByRole('menuitem', { name: 'Interview' }).click()
    await admin.getByRole('button', { name: 'Move to Interview' }).click()
    await expectToast(admin, 'Moved to Interview')
    await waitForMail(CAND.email, /invited to interview/i)
    ok('interview invitation delivered')

    /* ---------------- Candidate books ---------------- */
    step('Candidate books an interview time and gets a calendar invite')
    await cand.goto(`${BASE}/portal/interview`)
    await shot(cand, '13-interview-picker')
    await cand.getByRole('tabpanel').getByRole('button').first().click()
    await cand.getByRole('button', { name: 'Book interview' }).click()
    await cand.getByText(/booked/i).first().waitFor({ timeout: 30_000 })
    const booked = await waitForMail(CAND.email, /Your interview is booked/)
    assert.match(booked.decoded, /BEGIN:VCALENDAR/)
    assert.match(booked.decoded, /METHOD:REQUEST/)
    await waitForMail(OWNER.email, /Interview booked: Casey Candidate/)
    await shot(cand, '14-interview-booked')
    ok('booked; candidate and admin emails include an .ics invite')

    /* ---------------- Owner adds link, notes, decides ---------------- */
    step('Owner adds a meeting link, writes notes and marks the candidate hired')
    await admin.goto(`${BASE}/admin/candidates`)
    await admin.getByRole('link', { name: new RegExp(CAND.name) }).first().click()
    await admin.waitForURL(/\/admin\/candidates\/.+/)
    const profileUrl = admin.url().split('?')[0]
    await admin.goto(`${profileUrl}?tab=training`)
    await admin.getByText('Passed · 80% · 2 tries').waitFor()
    await admin.locator('details summary').filter({ hasText: 'Welcome to Cleanse Co' }).click()
    await admin.getByText('Their answer: Wrong A').first().waitFor()
    await shot(admin, '08e-admin-quiz-answers')
    ok('the owner sees the tries, the score and the wrong answers')
    await admin.goto(profileUrl)
    await admin.goto(`${profileUrl}?tab=interview`)
    await admin.getByRole('button', { name: 'Add link' }).click()
    await admin.getByLabel('Meeting link').fill('https://meet.example.test/cleanse-interview')
    await admin.getByRole('button', { name: 'Save and send' }).click()
    await expectToast(admin, /Meeting link saved/)
    const upd = await waitForMail(CAND.email, /Updated details for your interview/)
    assert.match(upd.decoded, /meet\.example\.test\/cleanse-interview/)
    await admin.fill('#iv-notes', 'Good energy, clear communicator.')
    await admin.getByRole('button', { name: 'Save notes' }).click()
    await expectToast(admin, 'Interview notes saved')
    await admin.getByRole('button', { name: 'Hired' }).click()
    await admin.getByRole('button', { name: 'Confirm' }).click()
    await expectToast(admin, 'Decision saved')
    await waitForMail(CAND.email, /Welcome to Cleanse Co/)
    await shot(admin, '15-profile-interview')
    await cand.goto(`${BASE}/portal`)
    await cand.getByText('Welcome to Cleanse Co!').first().waitFor()
    ok('hired; candidate sees it in the portal and by email')

    /* ---------------- Second candidate + bulk reject ---------------- */
    step('A second candidate applies; owner bulk-rejects')
    const c2Ctx = await newCtx()
    const c2 = await c2Ctx.newPage()
    await apply(c2, CAND2, files)
    await waitForMail(CAND2.email, /got your application/)
    // Their UK number was saved as typed: searching by part of it finds them.
    await admin.goto(`${BASE}/admin/candidates?stage=applied&q=${encodeURIComponent('7946 0958')}`)
    await admin.getByLabel(`Select ${CAND2.name}`).check()
    await admin.getByRole('button', { name: /^Reject/ }).click()
    await admin.getByRole('button', { name: 'Reject', exact: true }).click()
    await expectToast(admin, '1 candidate rejected')
    await waitForMail(CAND2.email, /Your application to Cleanse Co/)
    ok('bulk reject moved the candidate and sent the email')

    /* ---------------- Privacy ---------------- */
    step('Private files and admin pages are not public')
    await admin.goto(`${profileUrl}?tab=overview`)
    const src = await admin.locator('main video, main audio').first().getAttribute('src')
    assert.ok(src && src.includes('/api/media/'), 'intro player uses the media route')
    const anon = await browser.newContext()
    const r1 = await anon.request.get(ORIGIN + src, { maxRedirects: 0 })
    assert.ok([401, 403].includes(r1.status()), `signed URL without a session must be refused (got ${r1.status()})`)
    const unsigned = await adminCtx.request.get(ORIGIN + src.split('?')[0], { maxRedirects: 0 })
    assert.ok([401, 403].includes(unsigned.status()), `unsigned media URL must be refused even for admins (got ${unsigned.status()})`)
    const ap = await anon.newPage()
    await ap.goto(`${BASE}/admin/candidates`)
    assert.match(ap.url(), /\/admin\/login/)
    await ap.goto(`${BASE}/portal`)
    assert.match(ap.url(), /\/login/)
    // A candidate can't open another candidate's files or the admin area.
    const r2 = await c2Ctx.request.get(ORIGIN + src, { maxRedirects: 0 })
    assert.ok([401, 403].includes(r2.status()), `another candidate must not read this file (got ${r2.status()})`)
    const cp = await candCtx.newPage()
    await cp.goto(`${BASE}/admin`)
    assert.match(cp.url(), /\/admin\/login/)
    ok('media needs a signature and a session; admin and portal require sign-in')

    /* ---------------- Reviewer permissions ---------------- */
    step('Reviewer accepts the invite; permissions are limited')
    const revCtx = await newCtx()
    const rev = await revCtx.newPage()
    await setPassword(rev, inviteLink, REVIEWER.password)
    await rev.waitForURL(`${BASE}/admin`)
    assert.equal(await rev.getByRole('link', { name: 'Settings' }).count(), 0, 'no Settings link')
    assert.equal(await rev.getByRole('link', { name: 'Team' }).count(), 0, 'no Team link')
    await rev.goto(`${BASE}/admin/settings`)
    await rev.waitForURL(/\/admin\/no-access/)
    await rev.goto(`${BASE}/admin/pipeline`)
    await rev.getByText('You can view the pipeline').first().waitFor()
    assert.equal(await rev.getByRole('button', { name: `Drag ${CAND.name}` }).count(), 0, 'cards are not draggable')
    await rev.goto(`${profileUrl}?tab=assessments`)
    assert.equal(await rev.getByRole('button', { name: 'Move to stage' }).count(), 0, 'no stage control')
    const rf = rev.locator('form').filter({ has: rev.getByRole('radiogroup', { name: 'Tone' }) }).first()
    await rf.getByRole('radiogroup', { name: 'Tone' }).getByText('3', { exact: true }).click()
    await rf.getByRole('radiogroup', { name: 'Accuracy' }).getByText('4', { exact: true }).click()
    await rf.getByRole('radiogroup', { name: 'Problem-solving' }).getByText('4', { exact: true }).click()
    await rf.getByRole('button', { name: 'Save score' }).click()
    await expectToast(rev, 'Score saved')
    await shot(rev, '16-reviewer-profile')
    ok('reviewer can score but cannot move, change settings or manage the team')

    /* ---------------- Team sign-up ---------------- */
    step('Someone signs up for the team; they get in only once the owner approves')
    const JOINER = { name: 'Jamie Joiner', email: 'jamie@example.test', password: 'JoinerPass12345' }
    const joinCtx = await newCtx()
    const join = await joinCtx.newPage()
    await join.goto(`${BASE}/admin/login`)
    await join.getByRole('link', { name: 'Create an account' }).click()
    await join.waitForURL(/\/admin\/signup$/)
    await join.fill('#name', JOINER.name)
    await join.fill('#email', JOINER.email)
    await join.fill('#password', JOINER.password)
    await join.fill('#confirm', 'Different12345')
    await join.getByRole('button', { name: 'Request access' }).click()
    await join.getByText("Passwords don't match.").waitFor()
    assert.equal(await join.inputValue('#email'), JOINER.email, 'email is kept after an error')
    await join.fill('#password', JOINER.password)
    await join.fill('#confirm', JOINER.password)
    await join.getByRole('button', { name: 'Request access' }).click()
    await join.getByText('Request sent').first().waitFor()
    await shot(join, '17-team-signup-sent')
    await login(join, '/admin/login', JOINER.email, JOINER.password)
    await join.getByText('waiting for an owner to approve').waitFor()
    await join.goto(`${BASE}/admin`)
    await join.waitForURL(/\/admin\/login/)
    ok('the new account cannot sign in or open the admin area yet')
    await admin.goto(`${BASE}/admin/team`)
    const request = (email) => admin.locator('li').filter({ hasText: email }).filter({ has: admin.getByRole('button', { name: 'Approve' }) })
    await request(JOINER.email).waitFor()
    await shot(admin, '18-team-access-requests')
    await request(JOINER.email).getByRole('button', { name: 'Approve' }).click()
    await expectToast(admin, /Approved/)
    await login(join, '/admin/login', JOINER.email, JOINER.password)
    await join.waitForURL(`${BASE}/admin`)
    assert.equal(await join.getByRole('link', { name: 'Team' }).count(), 0, 'approved as a Reviewer: no Team link')
    ok('owner approved it as a Reviewer; they signed in')
    const DECLINED = { name: 'Dana Declined', email: 'dana@example.test', password: 'DanaPass123456' }
    const decCtx = await newCtx()
    const dec = await decCtx.newPage()
    await dec.goto(`${BASE}/admin/signup`)
    await dec.fill('#name', DECLINED.name)
    await dec.fill('#email', DECLINED.email)
    await dec.fill('#password', DECLINED.password)
    await dec.fill('#confirm', DECLINED.password)
    await dec.getByRole('button', { name: 'Request access' }).click()
    await dec.getByText('Request sent').first().waitFor()
    await admin.goto(`${BASE}/admin/team`)
    await request(DECLINED.email).getByRole('button', { name: 'Decline' }).click()
    await expectToast(admin, 'Request declined')
    await admin.getByText(DECLINED.email).first().waitFor({ state: 'detached' })
    await login(dec, '/admin/login', DECLINED.email, DECLINED.password)
    await dec.getByText("That email and password don't match.").waitFor()
    ok('a declined request is deleted and cannot sign in')
    await joinCtx.close()
    await decCtx.close()

    /* ---------------- Screens for review ---------------- */
    step('Capture remaining admin screens')
    for (const [url, name] of [
      ['/admin', '17-dashboard'],
      ['/admin/pipeline', '18-pipeline'],
      ['/admin/candidates', '19-candidates'],
      ['/admin/analytics?range=all', '20-analytics'],
      ['/admin/emails?tab=outbox', '21-outbox'],
      ['/admin/emails/moved_to_training', '22-template-editor'],
      ['/admin/training/progress?show=all', '23-training-progress'],
      ['/admin/scenarios', '24-scenarios'],
      ['/admin/questions', '25-questions'],
      [`${profileUrl.replace(BASE, '')}?tab=history`, '26-profile-history'],
      [`${profileUrl.replace(BASE, '')}?tab=training`, '27-profile-training'],
      ['/admin/grading?view=all', '28-grading-all'],
      ['/admin/interviews', '29-interviews-after'],
      ['/admin/training', '30-training-modules'],
      ['/admin/team', '31-team'],
      ['/admin/account', '32-account'],
      ['/admin/settings?tab=job', '33-settings-job'],
      ['/admin/settings?tab=interviews', '34-settings-interviews'],
      ['/admin/settings?tab=privacy', '35-settings-privacy'],
      ['/admin/analytics?range=30d', '36-analytics-30d'],
    ]) {
      await admin.goto(BASE + url)
      await admin.waitForLoadState('networkidle')
      assert.equal(await admin.getByText(/This page couldn.t load/).count(), 0, `${url} shows an error page`)
      await shot(admin, name)
    }
    for (const [url, name] of [
      ['/portal', '40-portal-hired'],
      ['/portal/training', '41-portal-training'],
      ['/portal/tests', '42-portal-tests'],
      ['/portal/interview', '43-portal-interview'],
      ['/portal/account', '44-portal-account'],
      ['/sales-rep', '45-job-page'],
      ['/privacy', '46-privacy'],
    ]) {
      await cand.goto(BASE + url)
      await cand.waitForLoadState('networkidle')
      assert.equal(await cand.getByText(/This page couldn.t load/).count(), 0, `${url} shows an error page`)
      await shot(cand, name)
    }
    await cand.goto(`${BASE}/no-such-page`)
    await cand.getByText("We couldn't find that page").first().waitFor()
    await admin.goto(`${BASE}/admin/candidates/not-a-real-id`)
    await admin.getByText("We couldn't find that").first().waitFor()
    await shot(admin, '37-admin-not-found')
    ok('every admin and portal page renders; unknown pages show a friendly 404; screenshots saved')

    /* ---------------- Persistence ---------------- */
    step('Data persists across a server restart')
    await stopServer()
    await startServer()
    const fresh = await (await newCtx()).newPage()
    await login(fresh, '/admin/login', OWNER.email, OWNER.password)
    await fresh.waitForURL(`${BASE}/admin`)
    await fresh.goto(`${profileUrl}?tab=notes`)
    await fresh.getByText('Strong written answers. Invite to interview.').first().waitFor()
    await fresh.getByText('Hired', { exact: true }).first().waitFor()
    await fresh.goto(`${profileUrl}?tab=interview`)
    await fresh.getByText('Good energy, clear communicator.').first().waitFor()
    const cl = await (await newCtx()).newPage()
    await login(cl, '/login', CAND.email, CAND.password)
    await cl.waitForURL(/\/portal/)
    await cl.getByText('Welcome to Cleanse Co!').first().waitFor()
    ok('notes, decision, interview notes and candidate login survive a restart')

    step('Without email, the owner passes on a set-password link and the candidate gets in')
    await stopServer()
    await startServer({ EMAIL_PROVIDER: 'none' })
    const c3 = await (await newCtx()).newPage()
    await apply(c3, CAND3, files)
    const own = await (await newCtx()).newPage()
    await login(own, '/admin/login', OWNER.email, OWNER.password)
    await own.waitForURL(`${BASE}/admin`)
    await own.goto(`${BASE}/admin/candidates?q=${encodeURIComponent(CAND3.email)}`)
    await own.getByRole('link', { name: new RegExp(CAND3.name) }).first().click()
    await own.getByText(/Sam can.t sign in to the candidate portal yet/).first().waitFor()
    await own.getByRole('button', { name: 'Get a set-password link' }).first().click()
    const linkBox = own.getByLabel('Password link')
    await linkBox.waitFor()
    const link3 = await linkBox.inputValue()
    assert.match(link3, /\/set-password\/[\w-]{20,}$/, 'owner is shown a set-password link')
    await shot(own, '43-share-login-link')
    await setPassword(c3, link3, CAND3.password)
    await c3.waitForURL(/\/portal/)
    await c3.getByText("We're reviewing your application").first().waitFor()
    // The link works once.
    const again = await (await newCtx()).newPage()
    await again.goto(link3)
    assert.equal(await again.locator('#password').count(), 0, 'a used link cannot set the password again')
    ok('owner got the link from the profile; the candidate set a password and reached the portal')

    step('The server logged no errors')
    const errors = fs.readFileSync(path.join(ART, 'server.log'), 'utf8').split('\n').filter((l) => l.startsWith('⨯'))
    assert.equal(errors.length, 0, `server errors:\n${errors.join('\n')}`)
    ok('server log is clean')

    console.log(`\n✅ All ${results.length} end-to-end steps passed. Screenshots: tests/.artifacts/shots`)
  } catch (err) {
    console.error('\n❌ E2E failed:', err)
    try {
      for (const ctx of browser.contexts()) for (const p of ctx.pages()) await p.screenshot({ path: path.join(SHOTS, `failure-${Date.now()}.png`), fullPage: true }).catch(() => {})
    } catch {
      /* ignore */
    }
    process.exitCode = 1
  } finally {
    await browser.close().catch(() => {})
    await stopServer()
    smtp.close()
  }
}

main()
