# Cleanse Cleaning website: project history and how we work

For anyone joining the project. It covers what the site is, what has been built and changed so far, the rules we
work by, and how a saved change reaches the live site. The technical details of each part are in `README.md`.
Last updated 2026-12-10.

## What the site is

The public website for Cleanse Cleaning, a home cleaning service in the Greater Toronto Area (22 service areas).
Visitors can:

- see the services, the app showcase, real before and after photos and the coverage map;
- get an instant estimate from the chat assistant;
- book a clean on `/book.html`, one question per screen, with the price worked out from `config/pricing.json`.

These private pages were built for customers, cleaners and the admin. They are **switched off since 2026-12-10** (not in use; see the timeline):

| Page | Who | What it does |
|---|---|---|
| `/my-booking.html` | Customer | The booking and reference photos; live Before and After photos during the clean; feedback on any photo |
| `/crew.html` | Cleaner | Assigned jobs; uploads Before and After photos; answers feedback |
| `/admin.html` | Admin | Bookings, cleaners, private links, discount approvals |

**How it runs:**
- One Node.js server (`src/server.js`). Bookings are kept in PostgreSQL (`src/db.js`): Replit's built-in PostgreSQL on the published site (no Supabase), an embedded copy (`data/pglite-site`) on the laptop. Until 2026-12-10 it was a SQLite file (`data/cleanse.sqlite`).
- The pages are plain files in `public/`.
- The homepage's design and animations are built from `web/` into `public/v2` and `public/v3`.

## Where it runs

- **The live site runs on the owner's PC.** It runs in a minimized window titled "Cleanse website (live mode)" (`npm run live`). The PC has to stay on.
- **The public link is a Cloudflare quick tunnel** (a `trycloudflare.com` address). It changes every time the tunnel is restarted, so ask the owner for the current one.
- **Moving to Replit (from 2026-12-10):** the code goes to a private GitHub repository, Replit runs it as a Reserved VM, and Supabase keeps the data. Step by step: `REPLIT.md`. Until the domain points at Replit, the laptop and its tunnel stay live.

## How we work together

- **You edit through VS Code Live Share**, in the same files the live site runs from, at the same time as the owner.
- **A saved change goes live by itself:**

  | You save… | It is live… |
  |---|---|
  | anything in `public/` | on the next page load |
  | `web/src/` or `web/showcase/` | after a rebuild of about 2 seconds |
  | `src/`, `config/`, or `public/js/pricing-engine.js`, `room-plan.js`, `service-area.js` | after a server restart of about a second |

- **Mistakes go live too.** A failed rebuild keeps the last good version. A server file that crashes keeps the site down until it is fixed and saved again.
- **There is a change history.** A snapshot is saved every 5 minutes (git, on the owner's PC only), so any change can be undone.
- **Cleanse Careers changes go live too:** a saved change in `Training portal/` is live after a rebuild of about a minute. A failed build keeps the last good version.
- **Some files are not shared with Live Share guests:** `.env` and `.env.local` (passwords and keys), every `data/` folder (customers and their photos; careers candidates, résumés and recordings), `backups/` and `labs/scroll-world-ba`.
- **The owner's conversations with Claude are not visible to you.** They are kept in Claude's own folder on the owner's PC. This document is their summary.

## The rules we work by

1. **There is one website.** Work on the real site directly. Do not start a separate experimental copy or a new version of the site. The folders listed under "Side folders" below are older, finished experiments.
2. **Do not change prices, the booking steps, business rules or integrations** (payments, chat, address lookup) without the owner agreeing first. The price a customer sees is the price the server saves, so `config/pricing.json` and `public/js/pricing-engine.js` matter most.
3. **Never submit test bookings on the live site.** They become real bookings. Test against a throwaway database: set `CLEANSE_PGLITE_DIR` (and `CLEANSE_UPLOADS_DIR`) to a test folder, on another port, with no `DATABASE_URL`.
4. **Keep customer data and keys private.** Never paste `.env` values, customer details or booking photos anywhere outside this PC.
5. **Do not remove sections, features or animations** unless the owner asks for it.
6. **`labs/scroll-world-ba` is frozen.** Do not change, delete or merge it.
7. **Ask the owner first before using paid services** (video or image generation, paid API usage).
8. **Make big changes carefully.** The change history covers undo. For a large change, also copy the files you are about to edit into `backups/<what>-<date>/` first, as earlier changes did.

## Timeline

**Up to 2026-11-18: the platform.**
- **Homepage and booking:** the original homepage, and the booking wizard on `/book.html` with its pricing.
- **Booking photos:** room-by-room reference photos with a markup editor (circle, draw, highlight, arrow, comments).
- **Other booking features:** an Additional Instructions box, specialty services that can be added to any booking, and address suggestions for the 22 service areas.
- **Live Cleaning Feedback:**
  - cleaners post Before and After photos during the clean;
  - customers mark anything that needs another look;
  - the cleaner is alerted, responds and uploads an updated photo.
- **Separate pages** for the customer, the cleaner and the admin.
- **Backup:** a copy of the site as it was (pages, server, config) is in `backups/original-before-v2-2026-11-19/`.

**2026-11-18 to 2026-11-25: the new design and its experiments.**
- **New look:** "Porcelain & Ink" (`web/src`). It covers the homepage and every other page (booking, my booking, cleaner, admin, privacy, terms).
- **New coverage map:** real Ontario geography, a network that grows as you scroll, a card for every community and an "Is your address covered?" check. The files from before are in `backups/before-new-map-2026-11-19/` and `backups/before-map-tour-2026-11-19/`.
- **Prototypes:** alternative designs were built and reviewed as separate copies (`studio/`, `experimental/`, `v2/`, `enhanced/`) and in `labs/` (map, Before & After, app showcase, scroll-world). None of them is the live site.

**2026-11-26: the new site went live.**
- **Homepage:** the app showcase "Show us what needs attention" (one scene per scroll on a computer, tap to continue on phones), the Before & After "reveal" and the closing app section. They were built in `labs/app-showcase` and moved into `web/showcase`.
- **Booking:** the guided booking, one question per screen (rooms, kind of clean, extras, date and time, how often, address, contact, review). The fields, prices, deposit and server request are the same as before.
- **Chat assistant:** instant estimates from the booking's own pricing, and a "Book this clean" hand-off.
- **Backups:** the files from before are in `backups/production-before-experimental-2026-11-26/`.

**2026-11-27: mobile overhaul (the one-website rule starts here).**
- **Tested sizes:** 360, 375, 390 and 430 px phones, tablet and desktop. No page is wider than the screen any more.
- **Fixed:**
  - the phone menu;
  - hero buttons;
  - overlaps in the app showcase;
  - map panel;
  - iPhone zoom on tap;
  - booking address suggestions;
  - small tap targets.
- **Videos on iPhone:** the server now answers byte-range requests, which iPhone Safari needs to play videos.
- **Details and backups:** see the "Mobile overhaul" section in `README.md`. The files from before are in `backups/production-before-mobile-overhaul-2026-11-27/`.

**2026-11-27 to 2026-12-01: the camera video.**
- **What it does:** the "Show us what needs attention" section plays a real cleaning video (`web/showcase/media/messy-home.mp4`) behind the camera. At the snap it freezes on that exact frame, which becomes the photo inside the phone, and then carries on.
- **Speed:** slowed to 0.5x and then to 0.3x at the owner's request. The setting is `MESSY_RATE` in `web/showcase/ApertureStepped.jsx`.

**2026-12-01: working together.**
- **Live mode:** `tools/live.mjs` rebuilds and restarts the site on every save.
- **Live Share:** set up for a partner (`.vsls.json` keeps the private files out).
- **Change history:** git, with automatic snapshots.

**2026-12-04: Cleanse Careers joined the website.**
- **What it is:** the hiring and training portal for sales reps, built separately in `Training portal/`. It covers applying with a video intro, training modules, a quiz, roleplays, interview booking, and an admin area for the hiring team.
- **Where:** it is now served at `/careers` on the website. **Careers** is in the top menu (after FAQ) and in the footer. Before, the footer link only opened an email.
- **Logins:** the careers header has both **Candidate login** (`/careers/login`) and **Team login** (`/careers/admin/login`). On phones, Team login is in the careers footer.
- **How:** live mode runs it as a second server and the website forwards `/careers` to it. Details are in the "Cleanse Careers" section of `README.md`.
- **Backups:** the files from before are in `backups/careers-on-website-2026-12-04/`.

**2026-12-04 (evening): the application got stricter and the intro video got a studio.**
- **Required fields:** every field is required except LinkedIn: résumé, languages and "how did you hear about us" joined the list. Continue stays locked, with a "Still needed: …" line, until the step is complete. The server checks the same fields.
- **Intro video:** one video of up to 3 minutes, with no minimum (it was 1 to 3 minutes). Video only, recorded on the page.
  - It is recorded in a dark "studio" that starts with a briefing and a camera check showing a framing guide and a microphone meter.
  - While recording, the questions appear one at a time, with next and back buttons.
  - The questions are: tell us about yourself, education, previous work experience, other interests (marketing, web development, app testing), and why join Cleanse Co.
  - Both the length and the questions can be changed in Admin → Settings.
- **Backup:** `backups/careers-apply-video-2026-12-04/`.

**2026-12-04 (night): "Join as a cleaner" joined Careers.**
- **Careers home:** `/careers` used to go straight to the sales rep page. It is now a careers home listing both roles.
- **The cleaner page:** `/careers/cleaner` has the same content as cleansecleaning.ca/join-as-cleaner, in the Careers look:
  - the $20–$30/hr hero with the photo;
  - the 5 steps;
  - 4 reasons to join;
  - the earnings slider;
  - the 7 services with pay and how each unlocks;
  - App Store and Google Play buttons.
- **How cleaners apply:** in the app, as before; the owner chose this. The page has no form.
- **Earnings slider:** it copies the original's numbers ($22/hr, 4.33 weeks a month), although its note says "$24/hr avg". The owner was told about the mismatch.
- **Backup:** `backups/careers-cleaner-page-2026-12-04/`.

**2026-12-04 (late night): the cleaner page became interactive.** The owner asked for it to be "very interactive and fun". The copy, links and numbers are unchanged:
- **Hero:** a foggy window over the photo. Visitors wipe it with the mouse or a finger, or tap "Or clean it for me". Then it shows "Spotless in X seconds" and "Now imagine getting paid $20–$30/hr for it."
- **How it works:** a phone acts out each of the 5 steps. On wide screens it follows the scroll; on phones it plays on its own until tapped.
- **Why Cleanse:** each reason card has a small live demo. The schedule card has days you can tap.
- **Earnings:** presets (Side gig, Part-time, Full-time), rolling totals, and "What a month could cover" example bills, with confetti at full-time.
- **Career path:** drag or play "jobs done" (0–20) and the 7 services unlock with their real rules. The top rate climbs to $30/hr.
- **Closing section:** soap bubbles you can pop, with a counter.
- **Code:** `Training portal/src/app/cleaner/` (one file per piece, plus `cleaner.module.css`). It respects reduced motion.
- **Backup:** `backups/careers-cleaner-interactive-2026-12-04/`.

**2026-12-04 (late night): team sign-up for Careers.** The owner asked for a sign-up option on the team login.
- **Sign-up page:** `/careers/admin/signup`, linked as "Create an account" on the team login page.
- **Approval:** new accounts have no access until an Owner approves them on *Team* → **Access requests** and picks Reviewer or Owner. Declining deletes the account. Owners get a bell notification.
- **Why approval:** without it, anyone on the internet could see applicants' details and videos.
- **Database:** new `requested_at` column on `admin_users` (migration `0002_team_signup.sql`, applied automatically).
- **Backup:** `backups/careers-team-signup-2026-12-04/`.

**2026-12-04 (late night): homepage film and bubbles always on.** The owner asked for this.
- **Removed:** the "Pause film" button on the hero, and the "Bubbles on/off" switch at the bottom left.
- **Bubbles:** now on for every visitor, phones too. Before, they were off unless a visitor switched them on. An old "off" choice saved in a browser is ignored.
- **Film:** always plays. If a phone blocks autoplay (for example, iPhone Low Power Mode), it starts on the first tap.
- **Reduced motion:** devices set to reduce motion still see both at rest.
- **Code:** `web/src/home.jsx`, `home.css`, `web/showcase/site.css`, `public/index.html`.
- **Backup:** `backups/homepage-always-on-2026-12-04/`.

**2026-12-05: the website is faster on the public link.** The owner said the site was slow.
- **Why it was slow:** every byte reaches visitors over the laptop's home upload, about 0.5 MB/s, and Cloudflare's quick tunnel caches nothing. The server also sent scripts uncompressed and without cache headers, so every visit re-downloaded everything. On top of that, the page fetched 2 hero clips, the showcase camera video and 1.3 MB of showcase photos at the same time as the first clip.
- **Server (`src/server.js`):**
  - Pages, scripts and styles now leave compressed (brotli or gzip, kept in memory per file version). `home.js` goes from 476 KB to 133 KB.
  - Every file carries an ETag and `Cache-Control: no-cache`, so a returning browser gets a tiny "unchanged" (304), and a saved change still shows on the next load.
- **Homepage (`public/index.html`, `web/src/home.jsx`):** hero clips 2 and 3 now load while the previous clip plays, not with the page.
- **App showcase (`web/showcase/near.js`, `ApertureStepped.jsx`, `LiveStage.jsx`, `PhoneApp.jsx`):** its camera film and photos load once the visitor scrolls within about a screen and a half of it.
- **Result on the public link:**

  | | Before | After |
  |---|---|---|
  | Page ready | 6.3 s | 2.5–3 s |
  | Fully loaded | 12.4 s | 5 s |
  | Hero film moving | 5.3–7.5 s | about 4.8 s, as the intro lifts |
  | Returning visit | everything again | about 7 KB |

  Nothing looks different.
- **Not done (the owner's call):**
  - Hero clip 1 and the showcase's `messy-home.mp4` each carry about 1 MB of empty padding next to a Google C2PA content credential (the "made with Google AI" label inside the file). Removing the padding starts the film about 0.7 s sooner. It would leave the picture untouched, but the label would no longer verify.
  - Re-encoding the videos smaller, and a permanent address on the company's own domain (Cloudflare could then cache files near visitors), would help more.
- **Backup:** `backups/site-speed-2026-12-05/`.

**2026-12-07: the app section moved up, with four feature tiles, and the iPhone showcase got slower and easier to follow.** The owner's brief: put the app directly under the hero video, show four key features, make every button look and act like a button, and slow the transitions down, especially on phones.
- **Homepage order (`public/index.html`):** hero video, then the app section (`#personalize`), then the app store bar, then Services (`#estimate`) and the rest, as before.
- **The app section, top to bottom:**
  - **Intro:** "More control. More clarity. A better clean."
  - **Four feature tiles:** 01 Photos, 02 Notes & special instructions, 03 Before & after, 04 Live markup & corrections. Each has a small looping demo made from the real app screens and the project's own photos, which plays only while on screen. Each also has a "Watch the demo" button that scrolls to the iPhone showcase and plays that feature. On phones the tiles become one row you swipe through.
  - **The iPhone showcase (`ApertureStepped.jsx`):**
    - Now 13 scenes grouped into the same four features, and each scene shows one thing.
    - The words arrive first and the motion follows.
    - Phones play at the same pace as computers.
    - New buttons: Back, Next (it names the next scene), the four features (each with its own progress line), "Skip the demo" and Replay.
    - In feature 04 a label says whose app is on screen (yours or your cleaner's). The fix note now reads "Could you clean this area again?".
  - **"Also in the app":** eight smaller cards: live cleaner tracking, in-app chat, before & after records, special instructions, live photo gallery, one-time or recurring, multiple properties, add-on services.
- **Left out on purpose:** anonymous calling, anonymous messaging, verified cleaning equipment, and cleaner information or booking updates were in the brief, but nothing in the app, its App Store listing or its screenshots shows them. They can be added once the owner confirms they exist.
- **Fixed along the way:**
  - The nav's Services and How it works links (now past the showcase) were caught by it. The showcase now only takes hold of the visitor's own scrolling.
  - "Skip the demo" now lands on the "Also in the app" heading.
- **Tested** in Chrome at 1440, 1280 and 1024 px wide; on tablets (1024 and 768) and phones (390 and 360); and with reduced motion:
  - no sideways overflow and no script errors;
  - every button works.
- **Code:** `public/index.html`, `web/showcase/features.css` and `features.js` (new), `ApertureStepped.jsx`, `LiveApp.jsx`, `stepped.css`, `aperture.css`, `live.css`, `site.css`, `main.jsx`, `public/images/app-features/` (new).
- **Backup:** `backups/app-showcase-overhaul-2026-12-07/` (with `RESTORE.md`).

**2026-12-07 (later the same day): one showcase, with live tracking, chat and calls inside it.** The owner did not want separate sections: the hero first, then the app as the one scrollable iPhone showcase, with live tracking and the other features shown inside it the same way as "Show us what needs attention".
- **Removed:** the four feature tiles and the "Also in the app" cards. `features.css` and `features.js` moved to `backups/app-showcase-overhaul-2026-12-07/removed/`. `public/images/app-features/` is no longer used (left in place).
- **Homepage order:** hero, then the showcase (`#personalize`). The app store bar and Services now rise over the showcase's last frame as one sheet (`.ax-sheet` in `web/showcase/site.css`).
- **The showcase now has 18 scenes in five features:** 01 Photos, 02 Notes, 03 Before & after, **04 Live tracking & updates (new)**, 05 Fixes. The new part runs between "See the difference" and the live room gallery:
  - **Your cleaner, confirmed:** a "Booking confirmed" notification and the cleaner card on a new "Today's clean" screen.
  - **Watch them arrive:** the cleaner's marker drives along the route on the phone's map, with an arrival time that counts down. A large night map behind the phone follows the same route.
  - **Message our team:** you tap "Message our team" on the cleaner's card. A chat with the "Cleanse team" opens, and they pass your message on ("Done! We've let your cleaner know."). This changed the same day: the owner explained that cleaners cannot message clients. The cleaner's card no longer has a chat button either.
  - **Or call our team:** you call the Cleanse team and they let your cleaner know. This changed the same day: the owner explained that cleaners and clients never contact each other directly, and Cleanse is always in the middle. A "Call Cleanse" button in the chat opens a call with "Cleanse team". The cleaner's card no longer has a call button.
  - **Arrived, equipment checked:** an arrival notification, home lights up, and the equipment is verified (Vacuum, Mop, Supplies).
  - The room-by-room live gallery then counts in feature 04, and the markup and fixes are feature 05.
- **Screens are illustrations in the app's style.** No recordings or screenshots of these screens existed, so the cleaner is "Your cleaner" with no name or photo. The screens can be matched to the real app once the owner sends screenshots.
- **Code:** `web/showcase/TrackApp.jsx` (new: the phone screen), `DayStage.jsx` (new: the stage around the phone), `day.css` (new), `ApertureStepped.jsx` (timeline: old story 0–0.47, the day 0.47–0.65, the live part 0.65–0.87, finale), `stepped.css` (five feature buttons on phones), `site.css`, `main.jsx`, `public/index.html`.
- **Tested** at 1440, 1280 and 1024 px wide; on tablets (1024, 768) and phones (390, 360); with reduced motion and the dark theme; and with a mouse wheel from the hero through every scene:
  - no sideways overflow and no script errors;
  - feature buttons, Next, Back and Skip all work;
  - Skip lands with the sheet at the top of the screen.

**2026-12-07: Google Ads tracking through Google Tag Manager.** These are the ads manager's instructions.
- **Tag Manager container `GTM-P46W4W45`:** on every customer page (`index.html`, `book.html`, `my-booking.html`, `privacy.html`, `terms.html`). It uses Google's current one-part snippet, placed at the top of `<head>`.
- **Left out on purpose:** the staff pages (`admin.html`, `crew.html`), the lab copy (`experimental/`) and the Careers portal.
- **The Google Ads tag (`AW-11112771236`) loads only from the container.** The old site's hard-coded Ads snippets were not copied over. Never hard-code a Google Ads or gtag snippet on a page.
- **The conversion:**
  - After a booking or quote request is created, the booking page opens a new page load at `/booking-confirmed?type=booking` (or `?type=quote`). Google Ads counts a conversion when an address containing "booking-confirmed" loads.
  - The server sends that address the booking page, marked noindex (`src/server.js`). The page shows the confirmation saved on that device (`public/js/booking-guided.js`).
  - Refreshing shows the confirmation again. Back skips the finished form. Opening the address with nothing to confirm goes to `/book.html`.
  - If a browser blocks storage, the confirmation shows in place as before, with no new page load.
- **Tested:**
  - On a separate test copy with a throwaway database, no payments, and Google blocked so no test conversions were sent: a booking on desktop and a quote on a phone.
  - On the running site: the container loads on every page, and the Ads tag loads once, from the container.
- **Backup:** `backups/google-tag-manager-2026-12-07/` (with `RESTORE.md`).

**2026-12-07: getting ready to publish on DigitalOcean.**
- **`deploy/`:** the server setup (Ubuntu 24.04 in Toronto, Node 26.13.0 like the laptop, Caddy with automatic HTTPS, two services, nightly backups, firewall). How it works is in `deploy/README.md`.
- **`tools/publish.mjs`:** publishes from this computer with a git push. It can also show the status or roll back. Only the website's files are sent; customer data on the server is never touched.
- **SSH key:** `~/.ssh/cleanse_do`, made for the server.
- **Fixed in `src/server.js`:** the booking limit (8 per window) used the address of whatever connected. Behind a proxy (Cloudflare's tunnel now, Caddy later), every visitor looked like one, so a busy day could block real bookings. `clientIp()` now reads the proxy's X-Forwarded-For, and only when the connection comes from this machine.
  - Tested on a separate test copy: each visitor gets their own limit, and a faked header doesn't get around it.
- **Found:** the website's `.env` has no `ADMIN_TOKEN` and no Stripe keys, so the admin page and card payments are off. That's for the owner to decide.

**2026-12-10: moving to Replit, with Supabase for the data.**
- **Why:** the company already pays for Replit, and Supabase is connected to it. Replit wipes an app's disk at every publish, so the data had to move off the disk.
- **Bookings database:** `src/server.js` and `src/wizard.js` now use PostgreSQL through `src/db.js` (Supabase via `DATABASE_URL`; on the laptop an embedded copy in `data/pglite-site`). Prices, booking steps and pages are unchanged.
  - Tested on a throwaway database: a booking and a quote, `/booking-confirmed` (reload, Back, direct), the returning-customer discount, a repeated booking, an admin status change.
  - The one booking in the old `data/cleanse.sqlite` was copied into the laptop's new database (`tools/import-sqlite.mjs`). The old file is kept, unchanged.
- **Switched off:** the live job pages (`src/live.js`: `/my-booking.html`, `/crew.html`, `/admin.html`) and photo uploads. They were shown but not in use; the code is kept.
- **Cleanse Careers:** already worked with PostgreSQL and S3 storage. Presigned browser uploads now also work with Supabase Storage (`Training portal/src/lib/storage.ts`).
- **Replit:** `.replit` (Reserved VM, build and run commands), `tools/start.mjs` (starts both apps and restarts either if it stops; refuses to start without `DATABASE_URL` when published). Steps: `REPLIT.md`.
- **Fixed:** `.gitignore` had a `v2/` line meant for the old review copy, which also hid `public/v2/` (the homepage scripts) from git. It now only matches the top-level `/v2/`.
- **Checked before GitHub:** no `.env`, database, backup or key file is tracked, and no key appears in any of the 50 snapshots.
- **Backup:** `backups/replit-move-2026-12-10/`.

**2026-12-10 (evening): pre-publication pass on phones (the owner's brief). Nothing was published.**
- **Showcase on phones and tablets:** the scenes now follow the scroll (`useSwipeDriver` in `web/showcase/ApertureStepped.jsx`) instead of taps. Each scene gets its own stretch of scroll and a minimum play time, so a fast swipe plays every scene in order. Far from the story it rests; coming back from a jump it cuts to the right scene instead of rewinding. Desktop (one scene per wheel gesture) is unchanged. All 18 scenes in 5 features are kept.
- **Intro above the showcase** (`public/index.html`, `.ax-intro`): "Your clean. Your control. All in one app." plus the owner's paragraph and one button per feature. Headlines changed to the owner's: "Show us exactly what needs attention." (with the owner's line under it), "Every detail matters. Tell us more.", "See the difference. Every time.", "Spot something? Mark it.", "Get it fixed."
- **Fixed:** the noscript text said clients could message or call the cleaner directly. It now says the Cleanse team passes messages on.
- **Speed on phones** (390px, CPU slowed 4x, against the backup): layout shift 0.99 to 0.025; showcase about twice the frame rate. Causes found and fixed:
  - the marquee forced a whole-page style pass on every frame;
  - the service illustrations' SVG loops re-laid out every frame (they now hold while a finger scrolls);
  - the map camera and its ticker ran during scrolling (they now hold, then carry on);
  - several scroll handlers forced layouts (they now share framer's once-a-frame measurement);
  - layer containment on the map and the stage;
  - far sections are not drawn;
  - the bubbles canvas only runs over sections that show it.
- **Buttons:** press states added where missing (Services trigger, review badge, nav call, map regions, contact links, FAQ); contact links and the footer logo are 44px tall on phones.
- **Still open:** on a slowed phone the largest paint is the hero video's first frame (about 13 s at 4x CPU in tests; the text paints at about 5 s). Worth a poster or a smaller first video before publishing.
- **Backup:** `backups/mobile-scroll-perf-2026-12-10/`.

**2026-12-12: the app demo on phones, second pass.** Nothing was published. Checkpoint: git tag `pre-mobile-overhaul-2026-12-12`.
- **Bigger phone:** on a 390 px phone the mockup is about 240 px wide (it was about 170). The words above it start with the headline (the feature's name moved into the bar), and the phone no longer shrinks between chapters.
- **One slim bar at the bottom** replaces the wide Next button, Skip and the five feature pills (128 px of the screen): a segmented progress bar that names the current feature (tap a segment to jump to it) and a "Skip App Demo" button that lands on Services (`#estimate`) with its heading focused. The story is scrolled; there is no Next on touch. The site's chat button steps aside while the demo is on screen.
- **Reading:** headlines on touch arrive as whole phrases, not word by word. "Ask for proof" now waits for the special-instructions quote to leave (they overlapped on phones).
- **Map, speed:** its line widths are rewritten only when the zoom changes; the distance ring's ticks crawl only while it is shown; on touch its CSS and SVG loops and its camera frames hold while a finger scrolls. Still open: the map's tour zooms the camera, and each zoom frame re-lays out the whole drawing (a deeper rewrite would draw the camera with a CSS transform).
- **Tests:** all 18 scenes in order with ordinary swipes; segment jump; Skip; no overflow and no console errors at 360, 375, 390, 430, 768, 1024 and 1440; desktop wheel steps one scene per gesture; reduced motion; dark theme; booking pages load with prices. Booking, pricing, payments and careers files were not changed.

## Where things are

| Folder or file | What it is |
|---|---|
| `public/` | The live pages, booking scripts and styles, images and videos. Served as they are. |
| `web/src/` | Homepage design, motion and coverage map; builds to `public/v2/` |
| `web/showcase/` | App showcase, the reveal, the closing phone, the camera video; builds to `public/v3/` |
| `src/` | The server: bookings, database layer (`db.js`), booking wizard (`wizard.js`), chat (`chat-assistant.mjs`); live feedback (`live.js`, switched off) |
| `config/pricing.json` | Prices, services, rooms, add-ons, time slots, discounts, service areas |
| `config/promo-codes.json` | Promo codes (server only, never sent to browsers) |
| `tools/live.mjs` | Live mode |
| `Training portal/` | Cleanse Careers, the hiring and training portal at `/careers` (its own Next.js app; see its `README.md`) |
| `tools/careers.mjs` | Runs and rebuilds Cleanse Careers in live mode |
| `REPLIT.md`, `.replit`, `tools/start.mjs` | Publishing on Replit: the steps, Replit's settings, and the start-up script for both apps |
| `tools/import-careers.mjs`, `tools/import-sqlite.mjs` | One-time copies of the laptop's careers data and old bookings into Supabase |
| `README.md` | How every part works, in detail |

**Side folders:** not part of the live site, and kept out of the change history.

| Folder | What it is |
|---|---|
| `labs/app-showcase` | Where the showcase and reveal were developed (now live from `web/showcase`) |
| `labs/before-after`, `labs/gta-map` | Earlier prototypes for the Before & After section and the map |
| `labs/scroll-world-ba` | A scroll-through Before & After film page. **Frozen.** |
| `v2/`, `enhanced/`, `studio/`, `experimental/` | Earlier review copies of the whole site or homepage. They are not live. |
| `Cleanse-Marketing-Video/` | A separate marketing video project |
| `Pictures/`, `video demo app feature/` | Source photos and videos supplied by the owner |
| `backups/` | Copies taken before each big change, with restore notes |

## Not built yet

- Customer accounts that work across devices (saved properties and cards).
- Confirmation emails and SMS, and alerts when the browser is fully closed. These need a provider.
- Referral tracking. Loyalty tiers count referrals as 0.
- **Card payments (Stripe):** the code is ready, but the keys aren't in `.env`. Until they are, the team collects the deposit.
- **Google street-address suggestions:** optional. They need a Google Maps key; without it the built-in suggestions work.
- **Privacy and terms pages:** drafts that need a legal review.
- **A permanent public address:** being set up on Replit (`REPLIT.md`). Until then the link changes when the tunnel is restarted.
