# Cleanse Cleaning

The website is served from `public/` (its design and motion layer is built from `web/`, see "Design and motion" below). The Node.js HTTP server and booking/chat APIs are in `src/server.js`; booking requests are stored in PostgreSQL through `src/db.js`: Replit's built-in PostgreSQL when `DATABASE_URL` is set (the published site, see `REPLIT.md`), otherwise an embedded PostgreSQL (PGlite) in `data/pglite-site` on the laptop. The old SQLite file `data/cleanse.sqlite` (used until 2026-12-10) is only read by `tools/import-sqlite.mjs`.

## Requirements

- Node.js 22.13 or newer on the laptop (`tools/import-sqlite.mjs` reads the old file with the built-in `node:sqlite`). The published site itself runs on Node 20.9 or newer.

## Run locally

From this folder:

```powershell
npm.cmd start
```

Open `http://127.0.0.1:3122` with the supplied `.env` configuration (the server fallback is port 3000). Set `HOST` or `PORT` to change the bind address or port, and `CLEANSE_PGLITE_DIR` to use a different database folder (a throwaway folder for tests).

The hero plays the three supplied cleaning videos in sequence (deep cleaning, mopping, then cleaning supplies). They are muted and served from `public/videos/`.

## Working on the live site together (since 2026-12-01)

The published site runs in **live mode**: `npm.cmd run live` (`tools/live.mjs`), in its own minimized window titled
"Cleanse website (live mode)". Every saved change goes on the site by itself:

| You save… | It is live… |
|---|---|
| anything in `public/` (pages, booking scripts, styles) | on the next page load |
| `web/src/` or `web/showcase/` (homepage design, app showcase) | after a rebuild of about 2 seconds |
| `src/`, `config/pricing.json`, `config/promo-codes.json`, or `public/js/pricing-engine.js`, `room-plan.js`, `service-area.js` | after the server restarts (about a second) |
| `Training portal/` (Cleanse Careers: `src/`, `public/`, `next.config.ts`, `package.json`, `.env.local`) | after a rebuild of about a minute |

A failed rebuild keeps the last good version on the site. A server change that crashes it keeps the site down until the
file is fixed and saved again, so save server changes with care.

**A partner edits with VS Code Live Share:** click *Live Share* in the bottom bar, sign in, send the copied link, accept
them when they join. They edit these same files, at the same time as you. `.vsls.json` keeps `.env` and `.env.local`,
every `data/` folder (the customer database and photos; the careers candidates, résumés and recordings), `backups/` and
`labs/scroll-world-ba` out of their reach. Never share a terminal with
write access; it would give them control of this PC. The session ends when VS Code here closes.

**Change history:** this folder is a git repository (local only, nothing online). Live mode saves a snapshot every 5
minutes when something changed, so any change can be undone. `.gitignore` keeps customer data, `.env`, backups and the
side projects (marketing video, labs, studio…) out of it.

## Cleanse Careers at `/careers` (since 2026-12-04)

The hiring and training portal for the sales rep role (apply with a video intro, training videos, quiz, roleplays,
interview booking, and an admin area for the hiring team) is its own Next.js app in `Training portal/`. Its
`README.md` covers what it does and how it is set up. On the website:

- **Addresses:**

  | Who | Page | Address |
  |---|---|---|
  | Visitors | Careers home (both roles) | `/careers` |
  | Cleaners | Join as a cleaner (they apply in the Cleanse app) | `/careers/cleaner` |
  | Visitors | Sales rep job page | `/careers/sales-rep` |
  | Applicants | Apply | `/careers/sales-rep/apply` |
  | Candidates | Portal | `/careers/portal` |
  | Hiring team | Admin | `/careers/admin` |
  | New hiring team member | Ask to join (an Owner approves) | `/careers/admin/signup` |

  **Careers** in the website's top menu and footer opens the careers home.
- **The cleaner page** has the same content as cleansecleaning.ca/join-as-cleaner (copied 2026-12-04), in the Careers
  look. Its photo and app screenshots are in `Training portal/public/cleaner/`, and its wording, pay and services are in
  `Training portal/src/app/cleaner/page.tsx`. Cleaners don't apply on the website: every button goes to the App Store or
  Google Play.
- **Two servers, one site.** Live mode starts the portal as a second server on `127.0.0.1:3123` (`tools/careers.mjs`).
  The website server forwards every `/careers` address to it, untouched (`proxyCareers` in `src/server.js`). If the
  portal is not running, `/careers` shows a "Cleanse Careers is starting" page that retries by itself. `npm start` runs
  the website without the portal.
- **Builds.** The portal runs a production build kept in `Training portal/.next-live`. A saved change is built next to it
  (about a minute) and swapped in only when the build succeeds, with a few seconds of the "starting" page.
- **Its own data and settings.** The portal keeps its own database and uploads in `Training portal/data` and its
  settings in `Training portal/.env.local`. It doesn't use the website's `.env` or booking database.
- **Its address in emails and invites** follows the public link (`tools/cloudflared-tunnel.log`): live mode restarts the
  portal when the link changes. Set `CAREERS_APP_URL` in `.env` once the site has a permanent address.
- **Signing in.** With a public `https` link, the sign-in cookie is marked secure. Admins sign in through the public
  link or `http://localhost:3122/careers/admin`, not through this PC's network address.

## What went live on 2026-11-26 (from the lab `labs/app-showcase`)

The experimental site (the lab's `/stepped` and `/stepped/book`) became the real site. Every production file it
changed was copied first to `backups/production-before-experimental-2026-11-26/` (see its `RESTORE.md` to roll back).

- **Homepage** (`public/index.html`): the app showcase "Show us what needs attention" after Services (one scene per
  scroll gesture with a mouse or trackpad, tap to continue on phones), the numbers and the map as sheets, the service
  studio, Before & After as "the reveal" (a stack of real before/after prints that wipe clean; drag to compare), the
  promise with real after photos, and the closing app section. Built from two sources by `npm run build`:
  - `web/src/` → `public/v2/home.js|css` (the homepage layer; it now also has the service studio and the chat estimates)
  - `web/showcase/` → `public/v3/showcase.js|css` + `laundry.mp4` (the showcase, the reveal, the closing phone,
    smooth scrolling, and the touch-device speed-ups); config `web/showcase.vite.config.mjs`.
- **Booking** (`public/book.html` + `public/js/booking-guided.js`, `public/css/booking-guided.css`,
  `booking-flow.css`, `booking-time-request.css`): one question per screen (rooms, the kind of clean, extras, date & time,
  how often, address, contact, review). Same fields, prices, rules, deposit, card flow and the same request to
  `/api/wizard-bookings` as before. Reference photos, notes and instructions are in the Cleanse app (not in web
  booking); the Special Time Request is saved in the booking's notes. `public/js/booking.js` (the old wizard) is kept,
  no longer loaded.
- **Chat** (`src/chat-assistant.mjs`, used by `/api/chat` in `src/server.js`): instant estimates with the booking's own
  pricing engine, tap-to-answer options and a "Book this clean" hand-off. Questions it has no fixed answer for go to the
  previous replies (and OpenAI when `OPENAI_API_KEY` is set), then to the team's phone and email.
- The server needs no new packages to run. `lenis` (smooth scrolling) is a build dependency of `web/showcase/`.

## Design and motion (`web/`)

The site's look ("Porcelain & Ink") and animation come from a small build in `web/src`, written with Framer Motion and React Bits components (RotatingText, CountUp, Magnet, ClickSpark):

- `web/src/home.jsx` and `home.css`: the homepage (`public/index.html`).
- `web/src/platform.js` and `platform.css`: the same identity and motion for booking, my booking, cleaner, admin, privacy and terms. Each of those pages loads `/v2/platform.css` and `/v2/platform.js`.
- `web/src/tokens.css`: colours, type and dark mode, shared by both.
- `web/src/map/`: the GTA coverage map on the homepage ("Right around the corner"), mounted into `#gx-root`.
  - **Geography:** real OpenStreetMap geometry at true scale: the 22 service areas' municipal boundaries, both lakes, the 400-series highways and the main rivers.
  - **Behaviour:** the network grows as visitors scroll, and each community opens a card with its neighbourhoods and postal codes.
  - **Tour:** once the network is complete, the map keeps moving on its own: the camera flies community to community in network order behind a gold streak, a distance ring opens from downtown, and a title card shows each stop. Any click, key press or hover hands control back; it resumes after about 6 seconds of quiet. It stops off-screen, with the pause button, and under reduced motion. Timings are `DWELL` (seconds per stop) and the `flyTo` duration in `CoverageMap.jsx`.
  - **Address check:** "Is your address covered?" uses the booking page's own rules (`public/js/service-area.js` with `wizard.serviceArea` in `config/pricing.json`).
  - **Where things live:**
    - The communities and connections are in `web/src/map/data.js`.
    - The geometry is baked into `geo.json` by `node web/map-data/bake.mjs`, which reads the cached downloads in `web/map-data/.osm/`.
    - Changing service areas in `pricing.json` updates the cards and the address check; a new community also needs an entry in `data.js` and a boundary in the bake.
  - The previous map's files (`public/js/gta-map.js`, `public/css/gta-map.css`) are kept but no longer loaded.

The built files live in `public/v2/`, so `npm start` serves the site without a build step. After editing anything in `web/src`, run:

```powershell
npm.cmd install   # once
npm.cmd run build
```

The booking, live and photo-markup scripts in `public/js` are unchanged; the design layer restyles them.

A copy of the site as it was before this design (pages, server code, config and a database snapshot) is in `backups/original-before-v2-2026-11-19/`.

## Pricing rules (`config/pricing.json`)

**The pricing formula** is in `wizard.formula` in `config/pricing.json` and is calculated by `quoteWizard()` in `public/js/pricing-engine.js`. The booking page, the server (which recalculates every booking) and the chat assistant all use it, so the price a customer sees is the price saved. Restart the server after editing it.

1. **Residential cleaning** (Regular, Deep, Move-In/Out, Post-Renovation, Airbnb). Room hours = bedrooms × 0.75 + full bathrooms × 0.75 + half bathrooms × 0.40 + kitchens × 1.00 + living rooms × 0.75 + other rooms × 0.75 (every room counts). Base hours = room hours × service multiplier (Regular 1.00, Airbnb 1.00, Deep 1.10, Move-In/Out 1.25, Post-Renovation 1.35). **Base price = base hours × $41**, not multiplied by the number of cleaners.
2. **Add-ons** = planned hours × $41 × quantity: microwave 0.50 h ($20.50), fridge 0.75 h ($30.75), oven 1.00 h ($41), cabinets 0.50 h each ($20.50), balcony 0.50 h, laundry 0.50 h, heavy pet hair 0.50 h ($20.50 each), nicotine/smoke residue 1.25 h per room ($51.25). Only cabinets and smoke residue take a quantity (1–50). Multipliers never apply to add-ons.
3. **Discounts** (all based on COMPLETED cleans, matched by email or phone):
   - **Cadence:** days from the customer's most recent completed clean to the new booking date: 0–7 days 15%, 8–14 days 10%, 15–30 days 5%, otherwise 0%. Base price only.
   - **Loyalty:** Bronze $0, Silver $10 (5 completed), Gold $15 (15 completed + 1 referral), Platinum $20 (30 completed + 2 referrals, plus the cheapest add-on free). Referrals are not tracked on the website yet, so they count as 0.
   - **Seasonal:** 10%, applied after cadence, off by default (`wizard.formula.seasonal.enabled`).
   - **Promo codes** (`config/promo-codes.json`) work as reward coupons. A percentage code is taken from the tax-inclusive discounted total; a fixed code (for example $20) is that amount.
4. **Totals:** starting subtotal = base + add-ons − Platinum free add-on. Discounts are shown to the customer, but **they do not reduce the saved bill until an admin approves them**. Then taxable = starting subtotal − min(approved, starting subtotal), HST 13%, total = taxable + HST. The booking page shows the total and a "Total if approved" line.
5. **Deposit** = min($30, total), part of the price. **Balance** = total − payments collected.

- **Admin actions** (with the admin token): `POST /api/bookings/CL-XXXXXXXX/status` with `{"status":"completed"}` (also `new`, `confirmed`, `cancelled`) marks a clean completed, which is what cadence and loyalty count. `POST /api/bookings/CL-XXXXXXXX/approve-discount` approves the requested discount (or send `{"amountCents": 1500}` to approve a different amount). `GET /api/bookings` shows `discount_requested_cents`, `discount_status`, `loyalty_tier` and the full breakdown in `estimate_json`.
- **Tax**: `tax.rate` is Ontario HST (0.13).
- Commercial, carpet and specialty services are quoted by the team, without an online price.
- The older `calculate()` rules in the same file ($40 per cleaner-hour, crew of 2) are only used by the retired estimator's legacy `POST /api/bookings` route; nothing on the site shows them.

## Bookings and quotes

- `POST /api/bookings` validates and stores booking requests and quote requests. Set `requestType` to `booking` or `quote`. Bookings need a street address, preferred date and arrival window; quotes need only contact details and a postal code.
- The server **recalculates** the estimate from the selections and never trusts prices sent by the browser. It saves the full breakdown (`estimate_json`), crew, hours, subtotal, tax and total in cents, along with address, unit, city, access method and notes, pets, contact preference and an optional backup date.
- **Duplicate protection**: the browser sends a `clientKey` for each request. Repeating the same key (double-clicks, retries or a dropped connection) returns the original reference instead of creating a second row.
- A hidden honeypot field silently drops basic spam bots.
- Dates are validated in the business time zone (`America/Toronto`), so "today" works for evening customers.
- `GET /api/bookings` returns recent requests and requires an `ADMIN_TOKEN` bearer token.
- `GET /api/health` checks server and database availability.
- `BOOKING_RATE_LIMIT` sets how many booking submissions one IP can make per 15 minutes (default 8).

Requests are stored with a `new` status. The site does not send email or SMS and does not show live availability. The customer chooses a *preferred* date (plus an optional backup) and the confirmation screen says clearly that the team will confirm. Configure a notification provider and its credentials before enabling notifications.

## The previous estimator (no longer on the site)

The home page now shows service cards (`public/js/book-teaser.js`, `public/css/book-teaser.css`) that open the booking wizard at `/book.html` (see "Booking wizard" below). Older `?service=` names such as `standard` or `office` still open the matching service. The previous estimator's files are kept but not loaded by any page: `public/js/estimator.js`, `public/css/estimator.css` and `public/js/cleaning-scenes.js`. Its `/api/bookings` endpoint still works. You can delete those files once you're happy with the new flow.

The previous estimator asked one question per screen and gives each property type its own journey:

| Property type | Questions |
| --- | --- |
| Home / Residential | bedrooms, bathrooms, size, cleaning type (regular, deep, move in/out, carpet), focus areas, photos, frequency, date and arrival window |
| Airbnb / Short-term rental | bedrooms, bathrooms, size, turnover clean or deep reset, focus areas, photos, frequency, turnover date with guest checkout and next check-in (the estimator checks that the clean fits between them) |
| Office / Commercial | size or square footage, rooms, washrooms, recurring or one-time, focus areas, photos, frequency for recurring plans, date |
| Post-renovation | home or commercial space, rooms (homes only), project size, floors, focus areas, photos, date |

Every journey then shows a summary of the plan and asks for contact details and the address. Single-choice screens move on automatically when tapped. A live panel draws the space as a floor plan, shows crew time and an itemised receipt, and updates on every answer. On phones it becomes a bottom bar that expands into the full breakdown. Answers are kept in `sessionStorage`, so going back or refreshing loses nothing.

Categories, cleaning types, size ranges and focus areas are defined in `config/pricing.json` (`categories`, `propertySizes`, `focusAreas`).

The property-type and cleaning-type cards show small animated cleaning scenes instead of photos. They are hand-built SVG drawn by `public/js/cleaning-scenes.js` and animated with CSS (the "Animated cleaning scenes" section of `estimator.css`); no libraries are used. The scenes are a mop (regular), sponge (deep), helper with a bucket (move in/out), bed and towels (Airbnb), robot vacuum (office and carpet) and dust brush (post-renovation). The `CATEGORY_SCENE` and `SERVICE_SCENE` maps in `estimator.js` choose which scene each card shows. Scenes pause while off-screen, and they stay still for visitors with reduced motion turned on. If the scenes script fails to load, the cards fall back to the photos in `public/images/estimator/`.

Pricing rules are unchanged. Airbnb deep resets and residential post-renovation cleans use the existing deep and post-renovation rules. Office cleaning and commercial post-renovation projects are quote requests. Property size does not change the online price (`extraCleanerHours` is 0); it is saved for the team.

## Photo uploads

> **Switched off since 2026-12-10 (move to Replit):** the booking form has no photo step, and `/api/uploads` now answers 404. The code is kept; see `REPLIT.md`, "Not moved to Replit".

- `POST /api/uploads` takes one image as the raw request body (`Content-Type: image/jpeg`, `image/png` or `image/webp`, up to 10 MB). The server checks the file's bytes, not just its name, stores it in `data/uploads/` (beside the database; set `CLEANSE_UPLOADS_DIR` to change it), and returns an `id` and a private `token`.
- Before uploading, the browser resizes photos to at most 2560 px and re-encodes them as JPEG. This also removes location metadata. (The older homepage estimator form still allows 8 photos; the booking wizard has no small limit, see "Room-by-room photos" below.)
- `POST /api/bookings` accepts `photos: [{ id, token, caption }]`. The photos are linked to the booking in the same database transaction, so a failed link saves nothing. A photo can belong to only one booking, and only the uploader's token can attach or delete it.
- Photos are private. `GET /api/uploads/<id>` requires the `ADMIN_TOKEN`, or (before the booking is sent) the photo's own upload token in `X-Upload-Token`. `GET /api/bookings` lists each booking's photos with captions in the customer's order.
- `PUT /api/uploads/<id>/markup` (with `X-Upload-Token`, before booking only) saves `{ room, marks, note }` for a reference photo. The image itself is never changed.
- Photos that are never attached to a request are deleted after 24 hours.

"Copy a link to this estimate" shares the selections only (no personal details or photos) through an `?est=` URL.

## Booking wizard (`/book.html`)

The app-style booking flow: a Services page, then four steps (Property, Personalize, Schedule, Review & Pay) with a sticky estimate bar. The layout is a single column on every screen size. Code: `public/js/booking.js`, `public/js/booking-icons.js` (all illustrations and icons), `public/js/photo-upload.js`, `public/css/booking.css`, and `src/wizard.js` on the server.

- **Settings** are in the `wizard` section of `config/pricing.json`: services and descriptions, What's Included, rooms, add-on prices, time slots, routines, returning-customer discount tiers, and the deposit; the pricing formula is in `wizard.formula` (see Pricing rules above). Restart the server after editing.
- **Prices** come from `quoteWizard()` in `public/js/pricing-engine.js`. The browser shows it and the server recalculates it on submit. Returning-customer discounts are checked against the customer's past bookings (same email or phone).
- **Promo codes** are in `config/promo-codes.json`. That file is server-only and never sent to browsers; it starts empty.
- **Card payment (Stripe):** add `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` to `.env` and restart. A card is then required, the deposit is charged on submit, and the card is saved for the balance. Without the keys, priced bookings are saved as requests and the team collects the deposit; the page says so.
- **Remaining balance:** after the clean, charge it with `POST /api/bookings/CL-XXXXXXXX/charge-balance` and the admin token. With no body it charges the current total minus the deposit collected (approve any discount first); send `{"amountCents": 12057}` to charge a different amount. It can only be charged once.
- **Quote-only services** (Commercial, Carpet, specialty services) are sent as quote requests, without payment.
- **Combined services:** any booking can add one or more specialty services. Customers use "Add a Specialty Service" on the Property step or on Review & Pay. All specialty services can be added, plus any package marked `"addable": true` (Shampoo Carpet Cleaning). Added services are shown as "Quote on request" or "Custom quote", and the online estimate and $30 deposit cover only the main service. Everything is saved in one booking: the `extra_services` column, also shown by `GET /api/bookings`, lists every added service. The maximum number is `wizard.extras.maxCount` (8).
- **Address and service area:** the Street, City and Postal code fields suggest locations as the customer types (our 22 service areas, their neighbourhoods, postal-code prefixes, and a full address typed on one line). The postal code is optional and can be the full code or just the first three characters (`M5V`). A province other than ON, or a postal code outside Ontario's M/L areas, gets a clear "outside our service area" message on the page and is refused by the server too. Settings: `wizard.serviceArea` in `config/pricing.json` (`areas`, `neighbourhoods`, `fsa`). Shared logic: `public/js/service-area.js` (used by the page and the server); dropdown: `public/js/address-autocomplete.js`.
- **Additional Instructions (Optional):** a free-text box under the room photo sections on the Personalize step (up to `wizard.instructions.notesMaxLength` = 2000 characters). Customers can add photos, notes, both or neither. The text is saved in the booking's `focus_notes` column (also inside `wizard_json`), line breaks kept, and is returned by `GET /api/bookings` for the operations team.
- **Google street-address suggestions (optional):** create a Google Cloud browser API key with the **Maps JavaScript API** and **Places API (New)** enabled, restrict it to your website's domain (HTTP referrers), add `GOOGLE_MAPS_BROWSER_KEY=...` to `.env` and restart. Real Canadian street addresses, biased to the GTA, then appear at the top of the Street dropdown and fill every field when picked. Google bills per use beyond its free monthly allowance. Without the key, the built-in suggestions work on their own.
- **Not built yet:** customer accounts (saved properties and cards across devices) and confirmation emails. Rebook and the returning-customer preview use the customer's own device.

## Room-by-room photos and markup

There are two separate photo systems on every booking, both filed by room:

| | Customer reference photos | Cleaner Before & After photos |
| --- | --- | --- |
| Purpose | Show the cleaner what needs attention, before the clean | Document the actual work |
| Added by | The customer: booking wizard (Personalize step) and their booking page | The cleaner (or admin) on `/crew.html` |
| Stored in | `uploads` table (`room`, `marks_json`, `note`), files in `data/uploads/` | `job_photos` table (`area` = room id, `phase`), files in `data/uploads/live/` |
| Markup | The customer's marks and instructions, editable until the clean is finished | The customer marks a photo to send a feedback request |

**Rooms.** The sections come from the rooms chosen in the booking (`public/js/room-plan.js`, used by the browser and the server). One room of a type has no number ("Kitchen"); several are numbered ("Bedroom 1", "Bedroom 2", "Bedroom 3"). Each room has a fixed id (`kitchen-1`, `bedroom-2`, ...), so Bedroom 2 photos always stay in Bedroom 2. A last section, "Whole Home & Hallways" (`general`), covers spaces that aren't counted as rooms. The server refuses any room the booking does not have. If the customer lowers a room count after adding photos, those photos are flagged "Photos to move" and the booking can't be sent until they are moved or deleted.

**How many photos.** No small fixed limit. `wizard.photos.maxCount` (200 per booking) is only a safety ceiling. Photos upload two at a time with progress, retry automatically, and wait while the device is offline. Thumbnails are kept on the device in IndexedDB, so a refresh doesn't download everything again. Pages load photos only as they scroll into view.

**Markup editor** (`public/js/photo-markup.js`, `public/css/photo-markup.css`; the same editor everywhere):
- **Mark Area** (circle), **Draw** (freehand), **Highlight** and **Arrow**. Works with a finger, pen or mouse.
- **+ Add Comment** on each mark, an overall instruction, **Remove** for any mark, Undo, Clear, zoom (with **Move** to look around) and full screen.
- Marks are stored as data: positions relative to the photo (0 to 1), drawn as a layer over the untouched original, so they line up at any size or zoom.

**Customer:**
- In the wizard, each room has **Take a Photo** and **Upload a Photo**. On a phone, Take a Photo opens the phone's camera and then the editor. On a computer it opens a live camera panel.
- Tapping a photo opens it full screen to mark it, add instructions, move it to another room or delete it.
- After booking, the booking page (`/my-booking.html`) keeps the same rooms. The customer can add, edit and delete reference photos there until the cleaner finishes, and the cleaner sees each change live.

**Cleaner:**
- Sees the customer's reference photos by room. Opening one shows the original and the marked-up version, every comment and the instruction.
- Uploads Before and After photos with the room chosen in **Upload photos**, or with the **+ Before** / **+ After** buttons on each room.

**Customer gallery:** Before & After photos by room, with a Before/After switch per room, room filter chips, a compare slider, full-size view and upload times. Feedback on a photo is tied to that photo and its room. An updated photo the cleaner uploads for a request is always filed in the same room.

## Live Cleaning Feedback & Photo Markup

> **Switched off since 2026-12-10 (move to Replit):** `src/live.js` still uses the old SQLite database, so `src/server.js` answers every `/api/live/` address with 404, and `/my-booking.html`, `/crew.html` and `/admin.html` do not work. The features were shown on the site but not in use. Switching them back on means converting `src/live.js` to `src/db.js` first.

During a clean, the cleaner posts Before and After photos from their phone. The customer sees them live, circles anything that needs another look, adds a comment and sends it. The cleaner is alerted at once, responds and uploads an updated photo. Code: `src/live.js` (server), `public/js/live-core.js` (live updates, photos, markup, uploads), `public/js/live-app.js` (pages) and `public/css/live.css`.

**Pages and access.** There are no passwords. Each person gets a private link; only a hash of each key is stored.

| Page | Who | How they get in |
| --- | --- | --- |
| `/my-booking.html` | Customer | "Open my booking page" on the booking confirmation (the link is also saved on that device). The admin can make a new link for any booking. |
| `/crew.html` | Cleaner | Private link made by the admin. A cleaner sees only the bookings assigned to them. |
| `/admin.html` | Admin | The `ADMIN_TOKEN`, kept for that browser tab only. |

**Admin steps:**
1. Open `/admin.html`, go to **Cleaners** and add each cleaner. Send them the link shown; it is shown only once. **New private link** replaces it, and **Deactivate** locks the cleaner out.
2. Under **Bookings**, choose the cleaner for each booking.
3. Use **Customer link** to send a link to customers who booked by phone or lost theirs.

**Cleaner:** open the job and tap **Start cleaning**. Choose Before Cleaning or After Cleaning and the room (the booking's own rooms: Kitchen, Bedroom 1, Bedroom 2 …), then use **Take photo** or **Choose photos**.
- Photos are resized on the phone and uploaded with progress.
- A failed upload retries automatically and waits while the phone is offline, without making duplicates.
- New customer requests appear at the top marked **New**, with an alert.
- Opening a request shows the original photo and the customer's markup (side by side on larger screens, a switch on phones). That sets the status to **Viewed by Cleaner**.
- From there the cleaner uses **Acknowledge · I'm on it** (**Being Addressed**), **Upload updated photo** and **Mark as resolved** (**Resolved**), and can reply.

**Customer:** photos appear by room without refreshing.
- Each room has a Before/After switch and a compare slider, and any photo opens large.
- **Mark Area**, **Draw**, **Highlight** and **Arrow** mark the spot; **Add Comment** attaches a note to each mark. **Submit Feedback** sends it.
- Each request shows its status steps with times, the cleaner's updated photo (original-vs-updated slider) and the messages.
- A customer can send several requests in one appointment.

**Records and privacy:**
- Original photos are never changed: marks are saved separately, as positions relative to the photo, so they line up at any screen size.
- Every comment, status change, message and timestamp is kept (`feedback`, `feedback_marks`, `feedback_messages`, `live_events` tables). Photos are in `job_photos` and the `uploads/live/` folder; reference photos are in `uploads` (a deleted one is hidden but kept for the record).
- A photo that is part of a request can't be removed. A photo removed by mistake is hidden but kept.
- Photos are served only to that booking's customer, the assigned cleaner and the admin.
- Cleaners see the customer's first name, address, access details and instructions, but not their email or payment details. Customers see the cleaner's first name.

**Live updates and alerts:**
- Pages stay connected with Server-Sent Events (`GET /api/live/stream`). After a dropped connection they reconnect and catch up on anything missed.
- Alerts appear on the page. With **Turn on alerts**, they also appear as system notifications while the page is open in the background.
- Alerts when the browser is fully closed (Web Push), and email or SMS, are not built yet; they need a provider.
- The live connection runs inside this one server process, so run a single server instance.

Nothing here changes prices, deposits, payments or scheduling. The full API list is at the top of `src/live.js`.

## Chat assistant

The chat endpoint is `POST /api/chat`. Set `OPENAI_API_KEY` in the server environment to enable OpenAI replies; never put the key in frontend code or commit it. The model defaults to `gpt-4o-mini`; set `OPENAI_MODEL` to use another compatible chat-completions model. Chat messages are sent to OpenAI for replies and are not saved to the website database.

The website includes draft privacy and terms pages linked from the footer. Review and update their contents before relying on them as legal policies.

## Mobile overhaul: 2026-11-27

Made directly on the live site (there is one website now). Files from before are in
`backups/production-before-mobile-overhaul-2026-11-27/` (see RESTORE.md there). Tested at 360, 375 (667 tall),
390, 430, 768, 1024 and 1440 px wide: no page is wider than the screen anywhere, and the booking was completed end to
end on phones against a copy of the database.

- **Sideways wobble (all phones):** the leaning word band (`.marq`, skewed with the scroll) poked a few px past both
  edges and made the whole page wider than the screen. It now sits in `.marq-clip` (index.html, home.css).
- **Phone menu:** it opened inside the header while the header was sliding away or back (a moving element traps a
  fixed one), so the links floated over the page with no background. Opening the menu now puts the header back in
  place at once (`home.jsx`, nav hide-on-scroll).
- **Hero on 360-375px phones:** the two buttons ran past the screen edge (their type now scales with the width), and
  "Pause film" collided with the reviews badge (it now sits at the top corner of the film). `web/showcase/site.css`.
- **App showcase on small phones:** the chapter words ran into the phone and the photo note ran under the tap
  controls. The words' room is now measured (`aps-sizer` in `ApertureStepped.jsx`) and the print and note fit between
  the words and the controls; short screens (iPhone SE) get slightly tighter type (`stepped.css`).
- **No zoom on tap:** the map's address field and the chat box were under 16px, so iPhone Safari zoomed the page when
  they were tapped; they are 16px on phones. The map field's hint is shorter on phones ("Postal code or area") so it
  fits, and the map panel always reopens at its top (back button and arrows visible).
- **Booking:** address suggestions dropped over the Continue bar on short screens (the code looked for the old
  booking page's bar); they now stay above it (`public/js/address-autocomplete.js`). The bar's
  "Estimate · incl. tax" label stays on one line (`booking-guided.css`).
- **Smaller fixes:** footer links, the contact email and the "read them" link are ~40px tall on phones; the footer
  shows the brand name again on phones; the my-booking page's top bar has side margins and phone numbers never break
  across lines; the smallest labels were raised a little.
- **Videos on iPhone:** `src/server.js` now answers byte-range requests (206), which iPhone Safari needs to play the hero
  films and the showcase clips.
- **The camera video** (`messy-home.mp4`, frozen on the shutter and shown inside the phone) moved from the lab into the
  showcase (`web/showcase`).
