# Cleanse Co — Sales Rep Hiring & Training Portal

One web app covering the whole hiring path for the sales rep role:

1. **Apply**: public job page, application form, an intro video recorded with the camera on the page (no file uploads, no voice-only), résumé upload.
2. **Train**: video modules with summaries, checklists and downloads. Each video must be 90% watched, modules unlock in order, and there's a deadline with reminders.
3. **Test**: a timed, randomized quiz with a pass mark and retries, plus recorded and written roleplays that the team scores.
4. **Interview**: candidates book their own interview time and get a calendar invite. The team adds notes and records a decision.

Candidates use `/careers/sales-rep` and their portal at `/careers/portal`. The hiring team uses `/careers/admin`.

`/careers` is the careers home, with two roles: sales rep (above), and cleaner at `/careers/cleaner`. Cleaners apply in the Cleanse app, not here, so their page is information plus app store links.

## On the Cleanse website (since 2026-12-04)

The portal is **Cleanse Careers**, part of the Cleanse Cleaning website. Every address starts with `/careers`. This
folder lives inside the website folder, and the website's footer link **Careers** opens it.

- **The prefix.** Next's `basePath` is set to `/careers` in `src/lib/base-path.ts`, and `next.config.ts` reads it from
  there. Next adds the prefix by itself to `<Link>`, `router` and `redirect()` addresses and to its own files. An address
  written out by hand (`fetch`, `sendBeacon`, `<a href>`, `<img src>`, or an upload or media URL) goes through
  `withBase()`. Routes are written without it: the job page is `src/app/sales-rep`, which is served at
  `/careers/sales-rep`.
- **How it runs on the website.** The website's live mode (`npm run live` in the website folder, `tools/careers.mjs`)
  runs a production build of this folder as a second server on `127.0.0.1:3123`. The website server forwards every
  `/careers` address to it. That build is kept in its own folder, `.next-live`, so `npm run dev`, `npm run build` and the
  tests here never disturb the live copy.
- **Saved changes go live by themselves.** When something in `src/`, `public/`, `next.config.ts`, `package.json` or
  `.env.local` changes, live mode builds the new version next to the running one (about a minute). It swaps the new
  version in only if the build succeeds. These builds skip the type check, so run `npm run typecheck` or `npm run build`
  yourself to catch type errors.
- **`APP_URL` follows the website's public link.** Live mode sets it to `<public link>/careers` and restarts the portal
  when the link changes. Set `CAREERS_APP_URL` in the website's `.env` for a permanent address.
- **Data.** The database and uploads are in `./data`, as before. Live Share guests can't open it or `.env.local`.

---

## Run it locally

Needs Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local     # then set SETUP_TOKEN to any long random string
npm run dev                    # http://localhost:3000/careers
```

Open `http://localhost:3000/careers/admin`. On first run it sends you to **Set up the hiring portal**. Enter the `SETUP_TOKEN` value, your name, email and a password; that creates the first **Owner** account. The setup page closes for good once an Owner exists, so you can remove `SETUP_TOKEN` afterwards.

With no other configuration the app runs fully on one machine:

- **Database:** a built-in embedded Postgres (PGlite) in `./data/pglite`.
- **Uploads:** a private folder, `./data/uploads`. Files are never served from `public/`.
- **Email:** `EMAIL_PROVIDER=none`. Emails are written to **Admin → Emails → Outbox** with the status "Not sent: no email provider". Nothing is delivered until a provider is set, and you can re-send them from there.

The first start also seeds the starting content from the requirements document: the 8 module titles and objectives, the 4 example roleplay scenarios, the email templates and the default settings. It only adds what's missing, so it never overwrites your edits.

## Deploy

```bash
npm run build
npm start                      # PORT=3000 by default
```

Any Node host that keeps a process running works (a VPS, Render, Railway, Fly.io, a container). Before going live, set the variables marked **Required in production**:

| Variable | Why |
|---|---|
| `APP_URL` | Public address including `/careers`, e.g. `https://cleansecleaning.ca/careers`. Used in every email link and calendar invite. Must be `https://` in production, or sign-in cookies won't be marked secure. |
| `APP_SECRET` | 64+ random characters. Signs private file links. In production, pages that show files fail with an error until it is set (at least 32 characters). Generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `EMAIL_PROVIDER` + its key | Without it, no candidate gets any email (see below). |
| `DATABASE_URL` | Strongly recommended: managed PostgreSQL (Neon, Supabase, RDS…). The embedded database is fine for one small server but has no backups. Tables are created automatically on start. |
| `STORAGE_DRIVER=s3` + `S3_*` | Recommended on hosts without a persistent disk. Any S3-compatible bucket works (AWS S3, Cloudflare R2, Backblaze B2). The bucket must be **private**: the app hands out short-lived signed links. |

**Background jobs.** Reminders, email delivery and video processing run inside the server every minute. On hosts that don't keep a process running (serverless), set `DISABLE_INTERNAL_CRON=true` and `CRON_SECRET`. Then call `GET /api/cron` every minute with the header `Authorization: Bearer <CRON_SECRET>`.

**More than one server instance.** Set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` to the same value on all instances, and use `DATABASE_URL` and S3, not the local options.

## Third-party services: what's needed

Each integration is built in but **switched off until its credentials are set**. The app never pretends one works: **Admin → Settings → Integrations** shows which are configured and what is missing. A green tick means the values are present; it does not mean they were tested.

| Service | Variables | Without it |
|---|---|---|
| **Email** (Resend, Postmark or any SMTP server) | `EMAIL_PROVIDER`, `EMAIL_FROM`, and one of `RESEND_API_KEY` / `POSTMARK_SERVER_TOKEN` / `SMTP_URL` | Emails are kept in the Outbox, not delivered. When you invite a team member, you get their invite link to pass on yourself. Applicants never get their set-password email: an Owner opens the applicant's profile and uses **Get a set-password link**, then sends it to them. |
| **Zoom** links for interviews | `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET` (Server-to-Server OAuth app) | Choose another link option in Settings → Interviews |
| **Google Meet** links | `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_CALENDAR_IMPERSONATE` (Workspace, domain-wide delegation, `calendar.events` scope) | Same as above |
| **Transcripts** of recordings (optional) | `TRANSCRIPTION_PROVIDER=openai` + `OPENAI_API_KEY`, or `deepgram` + `DEEPGRAM_API_KEY` | Recordings play normally, just without a transcript |
| **Cloud file storage** (optional) | `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Files stay in the private local folder |

Interview links don't need an integration. In **Settings → Interviews** you can use one fixed meeting link for every interview, add a link per time slot, or add one per interview from the candidate's profile. Whichever you use, the candidate gets the link in a calendar invite (an updated one if the link is added after booking).

## Adding content (for Owners)

Everything is managed in `/admin`. The **dashboard checklist** shows what's still missing.

- **Training videos**: *Training modules* → **Edit** on a module → **Upload video** (MP4, MOV or WebM), or paste a YouTube or Vimeo link. Uploaded videos are compressed for streaming automatically. Add the written summary, checklist items and downloads on the same page. A module you add yourself starts hidden from candidates until you switch it to visible. Until a module has a video, candidates can read it and mark it complete.
- **Quiz questions**: *Quiz questions* → **Add question**. Each question can go in its module's quiz, the final quiz, or both. **Add from a file** adds many at once from a question file. With *Require the module quiz* on (in the module), candidates must pass that quiz before the next module opens. Set the number of questions, the pass marks, and the final quiz's time limit and retries in *Settings → Training*.
- **Practice tasks**: *Training modules* → **Edit** on a module → **Practice task**. After the module's quiz, candidates do a hands-on task with made-up clients, and passing it opens the next module. There is one task per module: *Create a draft booking* is a practice copy of the Cleanse Co app (`draft-booking.html`); the others (chats, a call, Discord, putting steps in order, working out amounts) share `task.html`, with their steps in `src/lib/practice/scenarios.ts`. The pages are in `public/practice`, and the portal checks the answers on the server (`src/lib/practice`). Each candidate's tries and mistakes are on their *Training* tab.
- **Intro video questions**: *Settings → Application → Intro video*. One question per line; they appear on the job page and on screen while candidates record. The minimum and maximum length are set there too.
- **Roleplay scenarios**: *Roleplay scenarios*. Choose whether candidates record a reply (video or voice, recorded on the page) or write one, and attach an image if the scenario needs one.
- **Interview times**: *Interviews* → **Add times**. Pick a date, fill a block of time (for example 10:00–16:00 in 30-minute slots) or add single times, and repeat weekly if you like.
- **Emails**: *Emails*. Edit any message, switch it on or off, preview it with sample values and send yourself a test.
- **Team**: *Team* → **Invite someone** as an **Owner** (full control) or **Reviewer**. Reviewers can view candidates, play recordings, add notes and ratings, score roleplays and write interview notes. They can't change settings, content or the team. Whether they can also move candidates between stages is a switch in *Settings → Privacy → Team permissions* (off by default).
- **Team sign-up**: people can also ask to join at `/careers/admin/signup` ("Create an account" on the team login page). The account has no access until an Owner opens *Team* → **Access requests** and clicks **Approve** (choosing Reviewer or Owner) or **Decline** (which deletes it). Owners get a bell notification for each request. Until then, signing in says the request is waiting. The page only opens once the portal has an Owner, and it gives the same answer for an email that already has an account.
- **Job page details** (pay, hours, review time) and the **privacy contact**: *Settings → Job* and *Settings → Privacy*. Anything left blank is hidden from the public page, not filled with made-up text.

## Privacy and security

- Recordings, résumés and videos live in private storage. They're only reachable through `/api/media/<id>` links that are signed, expire after a short time **and** need a signed-in session allowed to see that file. A candidate can only open their own files.
- `/admin` and `/portal` need sign-in. Admin permissions are checked on the server for every page and action, not just hidden in the menu.
- Passwords are hashed with scrypt. Sign-in, setup and password reset are rate-limited, and sessions are stored server-side in HTTP-only cookies.
- No credentials live in the code. Everything is read from environment variables, and `.env*`, `data/` and test output are git-ignored.
- An Owner can permanently delete a candidate and all their files from the profile (**⋯ → Delete candidate and files**).

## Tests

```bash
npm run build
npm run test:e2e
```

`tests/e2e.mjs` drives Google Chrome (fake camera and microphone) through the whole journey from both sides. It starts its own server on port 3100 with a throwaway database in `tests/.artifacts/data`, plus a local mail catcher, so real email delivery, the links inside emails and the `.ics` invites are all checked. It covers:

- owner setup;
- settings and content;
- applying with a video intro and résumé;
- setting a password from the email;
- dragging the candidate to Training on the pipeline;
- watching the video to 90% and completing all modules;
- the quiz and four roleplays;
- grading, rating and notes;
- interview booking with a calendar invite, meeting link, notes and the Hired decision;
- bulk reject;
- private file and page access checks;
- reviewer permissions;
- restarting the server to confirm everything persisted.

It also fails if any page shows an error or the server logs one. Screenshots are saved to `tests/.artifacts/shots`.

`npm run typecheck` runs the TypeScript checks.

## Project layout

```
src/app/page.tsx    careers home: the two roles (served at /careers)
src/app/cleaner/    join as a cleaner, sends cleaners to the app (served at /careers/cleaner)
src/app/sales-rep/  public job page and application form (served at /careers/sales-rep)
src/app/privacy/    privacy notice (served at /careers/privacy)
src/app/portal/     candidate portal (overview, training, tests, interview, account)
src/app/admin/      admin area (pipeline, candidates, grading, interviews, content, emails, settings, team)
src/app/api/        uploads, private media, training progress, calendar files, cron
src/lib/            database schema, auth, email, storage, video processing, calendar, jobs
src/components/     shared UI, recorder, players
tests/e2e.mjs       end-to-end test
```
