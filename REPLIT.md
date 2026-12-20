# Publishing the site on Replit

How the Cleanse Cleaning website and Cleanse Careers (`/careers`) go live on Replit.
Updated 2026-12-10. **Replit runs everything on its own server with its own built-in PostgreSQL database. Supabase
is not used.** Work still happens on the laptop in VS Code with Claude; Replit only runs the published site.

## How it fits together

| Part | Where it lives |
|---|---|
| The code | GitHub (private repository `cleanse-website`). The laptop pushes to it, Replit pulls from it. |
| The running site | Replit, as a **Reserved VM** (always on). One app runs both the website and `/careers`. |
| Bookings, careers applications, training modules | Replit's built-in **PostgreSQL** database. Replit sets `DATABASE_URL` itself. |
| Files uploaded in `/careers` (training videos, résumés, recordings) | Replit App Storage (Tools → App Storage), with the secret `STORAGE_DRIVER=replit`. Without it they sit on the server's disk and are lost at each publish. |
| Passwords and keys | Replit **Secrets**. Never in the code, never on GitHub. |

**Why Reserved VM:** Cleanse Careers sends reminders from a timer inside the running app, and the website keeps its
spam limits in memory. Both need one copy of the app that is always on.

**On the laptop nothing changes:** `npm run live` works as before. With no `DATABASE_URL` set, it uses a database on
the laptop (`data/pglite-site` for bookings, `Training portal/data/pglite` for careers), so tests never touch real
customers.

## Step 1: Import into Replit

replit.com → **Create App** → **Import code** → **GitHub** → choose `cleanse-website` → **Import**. Replit reads
`.replit` (Node.js, the build and run commands, Reserved VM). The code doesn't need converting or changing.

## Step 2: Database

In the app: **Tools → Database** → add Replit's **PostgreSQL** database. Replit then sets `DATABASE_URL` for the app
and for the published site. Don't create tables: the app creates its own on first start.

`.replit` has `replitManagedMigrations = false`, so Publish leaves the database alone. If it still asks about database
changes, never approve one that deletes data.

## Step 3: Secrets

**Tools → Secrets**, one per row:

| Name | Value |
|---|---|
| `DATABASE_POOL_MAX` | `5` |
| `APP_URL` | `https://cleansecleaning.ca/careers` |
| `APP_SECRET` | A random string of at least 32 characters |
| `SETUP_TOKEN` | Another random string |
| `CRON_SECRET` | Another random string |
| `EMAIL_PROVIDER` | `none` for now. Emails need a provider such as Resend later. |
| `STORAGE_DRIVER` | `replit`. First create a bucket in Tools → App Storage. Training videos and other uploads are kept there. |

Optional, only if you want these switched on (they're off on the laptop too): `OPENAI_API_KEY` and `OPENAI_MODEL`,
`ADMIN_TOKEN`, `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY`, `GOOGLE_MAPS_BROWSER_KEY`.

Don't add `PORT` or `HOST`: the app picks the right ones itself.

## Step 4: Publish

1. **Publish** → **Reserved VM** → the smallest machine is enough to start. The build and run commands come from
   `.replit`.
2. Open the `….replit.app` address and check:
   - the home page loads;
   - `/api/health` shows `"database":"connected"`;
   - `/careers` loads.

If `DATABASE_URL` is missing, the app refuses to start and says so in the logs. That's deliberate: without it,
bookings would be saved on a disk that the next publish wipes.

## Step 5: Copy the existing data across (once)

After the first publish (it creates the tables), on the laptop with live mode stopped, in PowerShell:

```powershell
$env:DATABASE_URL = "<the production database's connection URL from Replit>"   # this terminal window only
node tools/import-careers.mjs              # dry run: shows what would be copied
node tools/import-careers.mjs --replace    # copies careers: admin login, training modules, email templates, settings
node tools/import-sqlite.mjs               # copies the bookings from the old data/cleanse.sqlite
Remove-Item Env:DATABASE_URL
```

Both tools only read the laptop's data and never change it. Running `import-sqlite` twice is harmless.

## Step 6: The domain

1. If cleansecleaning.ca is linked to the old site's Replit app, unlink it there first (old app → Publishing →
   Domains).
2. New app → Publishing → **Domains** → **Link a domain** → `cleansecleaning.ca`, then `www.cleansecleaning.ca`.
3. HostGator → DNS: change the **A** records for `@` and `www` to Replit's address and add Replit's **TXT** records.
   **Leave the MX and Google TXT records alone** (company email).
4. Once the site is live on the domain, stop sharing the old `trycloudflare.com` link.

## Day to day: changing the site

1. Changes are made and checked on the laptop (`npm run live`).
2. Claude commits and pushes them to GitHub.
3. In Replit: **Git** → **Pull**, then **Publish** again.

## If something goes wrong

| What you see | What to do |
|---|---|
| Replit says the module "nodejs-22" doesn't exist | Ask Claude to switch `.replit` to `nodejs-20` and push it, then Pull and Publish. |
| "DATABASE_URL is not set" in the logs | Add Replit's PostgreSQL database to the app (step 2). |
| `/api/health` says the database is unavailable | Send Claude the exact log error. |
| `/careers` says it's starting, for more than a few minutes | Publishing logs: look for an error from "careers". |

## Not moved to Replit

- **The live job pages** (`/my-booking.html`, `/crew.html`, `/admin.html`): their code (`src/live.js`) still uses the
  old SQLite database, so it's switched off in `src/server.js`.
- **`deploy/` and `tools/publish.mjs`:** the earlier DigitalOcean plan, not used.
