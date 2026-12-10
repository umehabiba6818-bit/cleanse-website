# Publishing the site on Replit

How the Cleanse Cleaning website and Cleanse Careers (`/careers`) go live on Replit, with Supabase holding the data.
Written 2026-12-10. Work still happens on the laptop in VS Code with Claude; Replit only runs the published site.

## How it fits together

| Part | Where it lives |
|---|---|
| The code | GitHub (a private repository). The laptop pushes to it, Replit pulls from it. |
| The running site | Replit, as a **Reserved VM** (always on). One app runs both the website and `/careers`. |
| Bookings, careers applications, training modules | Supabase **database** (PostgreSQL) |
| Training videos, résumés, interview recordings | Supabase **Storage** (a private bucket) |
| Passwords and keys | Replit **Secrets**. Never in the code, never on GitHub. |

**Why Reserved VM:** Replit wipes the app's disk at every publish, so all data lives in Supabase. Cleanse Careers
sends reminders from a timer inside the running app, and the website keeps its spam limits in memory. Both need
one copy of the app that is always on. Autoscale stops the app when it's quiet and can run several copies, and
Static can't run a server.

**On the laptop nothing changes:** `npm run live` works as before. With no `DATABASE_URL` set, it uses a database
on the laptop (`data/pglite-site` for bookings, `Training portal/data/pglite` for careers), so tests never touch
real customers.

## Step 1: Supabase (database and file storage)

Use a **new Supabase project** for this site. Don't reuse the old site's project: its tables could share names with
this site's (`settings`, `sessions`, `jobs` and others).

1. supabase.com → **New project**. Name: `cleanse-website`. Region: **Canada (Central)**. Choose a strong database
   password and keep it in your password manager.
2. **Plan:** the Free plan has no backups and limits each uploaded file to 50 MB, so training videos won't fit.
   **Pro** ($25/month) adds daily backups and lets you raise the file limit (Storage → Settings → Upload file size
   limit).
3. **Database address:** click **Connect** (top of the project) → **Session pooler** → copy the URI. Replace
   `[YOUR-PASSWORD]` with the database password and add `?sslmode=no-verify` at the end. It looks like
   `postgresql://postgres.abcd…:PASSWORD@aws-0-ca-central-1.pooler.supabase.com:5432/postgres?sslmode=no-verify`.
   - Use the **Session pooler** (port 5432), not the Transaction pooler and not "Direct connection" (Replit may not
     reach that one).
   - `sslmode=no-verify` keeps the connection encrypted. Plain `sslmode=require` fails, because the database
     driver then checks Supabase's own certificate and rejects it.
4. **File storage:** Storage → **New bucket** → name `careers`, leave **Public** off.
5. **Storage keys:** Storage → **Settings** (S3 connection) → turn on **Connection via S3 protocol**. Copy the
   **Endpoint** and **Region**. Then **New access key** → copy the Access key ID and the Secret access key (the
   secret is shown only once).

## Step 2: GitHub

1. github.com → **New repository** → name `cleanse-website`, **Private**, no README. Create it.
2. Send Claude the repository address (only the address, no passwords). Claude connects the laptop to it and pushes
   the code. A GitHub sign-in window opens on the laptop the first time.

What gets pushed is checked: `.env` files, `data/` folders (customers, candidates), `backups/` and the SSH keys are
all excluded by `.gitignore`, and no key or password appears anywhere in the history (checked 2026-12-10).

## Step 3: Import into Replit

1. replit.com → **Create App** → **Import code** → **GitHub** → connect your GitHub account → choose
   `cleanse-website` → **Import**.
2. Replit reads the settings in `.replit` (Node.js, the build and run commands, Reserved VM). If Replit's Agent offers
   to "set up" or change the project, decline. Nothing needs changing.

## Step 4: Secrets

In the Replit app: **Tools → Secrets → New secret**, one per row. Paste values only into Replit, never into a chat.

| Name | Value |
|---|---|
| `DATABASE_URL` | The Session pooler address from step 1.3 |
| `DATABASE_POOL_MAX` | `5` (keeps both apps within Supabase's connection limit) |
| `APP_URL` | `https://cleansecleaning.ca/careers` |
| `APP_SECRET` | A new random string of at least 32 characters (Claude can make one on the laptop for you) |
| `SETUP_TOKEN` | Another random string (only used if the careers admin has to be created from scratch) |
| `CRON_SECRET` | Another random string |
| `STORAGE_DRIVER` | `s3` |
| `S3_BUCKET` | `careers` |
| `S3_ENDPOINT` | The Endpoint from step 1.5 |
| `S3_REGION` | The Region from step 1.5 (for example `ca-central-1`) |
| `S3_ACCESS_KEY_ID` | From step 1.5 |
| `S3_SECRET_ACCESS_KEY` | From step 1.5 |
| `S3_FORCE_PATH_STYLE` | `true` |
| `EMAIL_PROVIDER` | `none` for now (as on the laptop). Emails need a provider such as Resend later. |
| `EMAIL_FROM` | The same as on the laptop |

Optional, only if you want these switched on (they're off on the laptop too):
`OPENAI_API_KEY` and `OPENAI_MODEL` (the chat assistant's AI answers), `ADMIN_TOKEN`, `STRIPE_SECRET_KEY` and
`STRIPE_PUBLISHABLE_KEY` (card deposits), `GOOGLE_MAPS_BROWSER_KEY` (Google address suggestions).

Don't add `PORT` or `HOST`: the app picks the right ones itself.

## Step 5: Publish

1. **Publish** (top right) → **Reserved VM** → the smallest machine is enough to start. The build and run commands
   are already filled in from `.replit`.
2. Check that the secrets from step 4 are listed for the published app, then **Publish**. The first build takes a few
   minutes: it installs both apps and builds Cleanse Careers.
3. Open the `….replit.app` address Replit shows and check:
   - the home page loads;
   - `/api/health` shows `"database":"connected"`;
   - `/careers` loads.

If `DATABASE_URL` is missing, the app refuses to start and says so in the logs. That's deliberate: without it,
bookings would be saved on a disk that the next publish wipes.

## Step 6: Copy the existing data across (once)

On the laptop, after the first publish (it creates the tables). Stop live mode first: close the "Cleanse website
(live mode)" window. In the VS Code terminal (PowerShell):

```powershell
$env:DATABASE_URL = "<the Session pooler address>"   # only for this terminal window, not saved anywhere
node tools/import-careers.mjs              # dry run: shows what would be copied
node tools/import-careers.mjs --replace    # copies careers: admin login, training modules, email templates, settings
node tools/import-sqlite.mjs               # copies the bookings from the old data/cleanse.sqlite
Remove-Item Env:DATABASE_URL
```

- The careers admin then signs in on Replit with the same email and password as on the laptop.
- Both tools only read the laptop's data and never change it. Running `import-sqlite` twice is harmless.

## Step 7: The domain

1. **If cleansecleaning.ca is linked to the old site's Replit app, unlink it there first** (old app → Publishing →
   Domains).
2. New app → Publishing → **Domains** → **Link a domain** → `cleansecleaning.ca`, then again for
   `www.cleansecleaning.ca`. Replit shows an **A** record and a **TXT** record for each.
3. HostGator → DNS for cleansecleaning.ca: change the **A** records for `@` and `www` to Replit's address, and add
   Replit's **TXT** records. **Leave the MX and Google TXT records alone** (company email).
4. Replit shows "Verified" when the records are found, from a few minutes to a few hours. HTTPS is set up
   automatically.
5. Once the site is live on the domain, stop sharing the old `trycloudflare.com` link, so nobody books on the
   laptop's copy.

## Day to day: changing the site

1. Changes are made and checked on the laptop (`npm run live`), as now.
2. Claude commits and pushes them to GitHub.
3. In Replit: **Git** → **Pull**, then **Publish** again. The live site updates in a few minutes, with no data lost.

To see new bookings: Supabase → **Table Editor** → `bookings`.

## If something goes wrong

| What you see | What to do |
|---|---|
| Replit says the module "nodejs-22" doesn't exist | Ask Claude to switch `.replit` to `nodejs-20` and push it (the site runs on both), then Pull and Publish. |
| `/api/health` says the database is unavailable | Check `DATABASE_URL`: Session pooler, the right password, ending in `?sslmode=no-verify`. |
| "Max client connections reached" in the logs | Check that `DATABASE_POOL_MAX` is `5`. |
| A training video won't upload | Supabase plan and Storage → Settings → Upload file size limit; the `S3_` secrets. |
| `/careers` says it's starting, for more than a few minutes | Publishing logs: look for an error from "careers". |

## Not moved to Replit

- **The live job pages** (`/my-booking.html`, `/crew.html`, `/admin.html`): live Before and After photos, cleaner
  accounts and private links. They were shown on the site but not in use (the admin page was already off, with no
  `ADMIN_TOKEN`). Their code (`src/live.js`) still uses the old SQLite database, so it's switched off in
  `src/server.js` and booking confirmations no longer show an "Open my booking page" button. Switching it back on
  means converting `src/live.js` to the new database first.
- **`deploy/` and `tools/publish.mjs`:** the earlier DigitalOcean plan. Not used with Replit; kept in case.
