# Publishing the website (DigitalOcean server)

The website and Cleanse Careers run on one DigitalOcean server: Ubuntu 24.04 in Toronto, 2 GB. The domain stays at
HostGator; only its DNS records point to the server. Email (Google Workspace) is not affected.

## Day to day

Work on this computer as usual (live mode is the private preview). When a change is ready:

| Command | What it does |
|---|---|
| `node tools/publish.mjs` | Saves the current work as a version and publishes it (about 10 seconds; about 1–2 minutes when Careers changed). |
| `node tools/publish.mjs --status` | Shows which version the server runs and the last publishes. |
| `node tools/publish.mjs --rollback` | Puts back the version published before the current one. |

Publishing sends only the website's files. Customer data on the server (bookings, photos, Careers applications) is never
touched. If the new version does not start, the server puts the previous one back by itself.

## On the server

| Path | What it is |
|---|---|
| `/srv/cleanse/app` | the published website (replaced on each publish) |
| `/srv/cleanse/data` | bookings database and booking photos |
| `/srv/cleanse/careers-data` | the Careers database and videos |
| `/srv/cleanse/env/web.env` | the website's settings (the laptop's `.env`) |
| `/srv/cleanse/app/Training portal/.env.local` | the Careers settings (the laptop's copy) |
| `/srv/cleanse/env/careers.env` | `APP_URL`, the Careers address used in its emails |
| `/srv/cleanse/backups` | nightly backups: bookings 30 days, Careers 14 days, photos weekly for 4 weeks |
| `/srv/cleanse/deploys.log` | every publish |

- **Services:** `cleanse-web` (port 3122) and `cleanse-careers` (port 3123). Logs: `journalctl -u cleanse-web`.
- **Caddy:** in front on ports 80 and 443, with automatic HTTPS (`/etc/caddy/Caddyfile`).
- **Firewall:** only SSH, 80 and 443 are open. Security updates install automatically.
- **Logins:** SSH keys only. The key is `~/.ssh/cleanse_do` on this computer. The account is `cleanse` (or `root` for admin work).

## First-time setup (done once)

1. `scp -r deploy root@SERVER:/root/` then `ssh root@SERVER "cd /root/deploy && NODE_VERSION=v26.13.0 bash setup-server.sh"`.
2. Put the server's address in `deploy/server.json` and run `node tools/publish.mjs`.
3. Copy the settings: `.env` to `/srv/cleanse/env/web.env`, and `Training portal/.env.local` to the same place in the app.
4. Copy the data (see "The switch", step 2).
5. At HostGator, add an **A record** `new` pointing to the server. The preview is then at https://new.cleansecleaning.ca

## The switch (old site to new)

1. A day before, lower the TTL of the `@` A record at HostGator (for example to 300 seconds).
2. Copy the latest data from the laptop to the server: the bookings database (a safe copy), `data/uploads`, and
   `Training portal/data`, with Careers stopped while it is copied.
3. Add `cleansecleaning.ca` to the Caddyfile (and the `www` redirect), reload Caddy, and set `APP_URL` in
   `careers.env` to `https://cleansecleaning.ca/careers`.
4. At HostGator, change the `@` A record from Replit's address (34.111.179.208) to the server's address. Leave the
   MX, TXT and `www` records alone.
5. Check the site, HTTPS, a test booking, Careers and email. Keep the old Replit site running for about a week as a
   fallback: going back only means changing the A record back.
