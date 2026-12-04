// Live mode (`npm run live`): runs the real site and puts every saved change on it, so two people can edit together
// (VS Code Live Share) and see the result on the published site straight away.
//   - the server restarts by itself when its code, config/pricing.json, config/promo-codes.json or the shared booking
//     scripts it loads change (a second's pause)
//   - web/src and web/showcase rebuild into public/v2 and public/v3 on save (a few seconds); everything else in public/
//     is read from disk on every request, so it is live on the next page load
//   - every 5 minutes, if anything changed, a snapshot is saved in the change history (git), so any change can be undone
//   - Cleanse Careers (the hiring and training portal in "Training portal/") runs alongside at /careers and is rebuilt
//     when it changes (tools/careers.mjs)
// `npm start` still runs the site the old way, without any of this (and without /careers).
import { spawn, execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { build } from 'vite';
import { startCareers } from './careers.mjs';

const root = resolve(import.meta.dirname, '..');
const log = (tag, msg) => console.log(`${new Date().toLocaleTimeString()} [${tag}] ${msg}`);

// 1. the server, restarted on change. Only these paths: the customer database, uploads and public/ are not watched.
// .env is read here and handed over, not with --env-file: in watch mode on Windows that makes Node watch the whole project
// folder, so every database write restarted the server (found 2026-12-01). As with --env-file, real environment wins.
const watch = ['src', 'config', 'public/js/pricing-engine.js', 'public/js/room-plan.js', 'public/js/service-area.js'];
const envFile = resolve(root, '.env');
const env = { ...(existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {}), ...process.env };
const server = spawn(process.execPath, [...watch.map((p) => `--watch-path=${p}`), 'src/server.js'], {
  cwd: root, stdio: 'inherit', env,
});
server.on('exit', (code) => { log('live', `server stopped (${code}); live mode ends`); careers.stop(); process.exit(code ?? 1); });

// 1b. Cleanse Careers at /careers: its own server, which the website forwards to (tools/careers.mjs)
const careers = startCareers({ root, env, log });

// 2. the two front-end bundles, rebuilt on save. The output folders are not emptied first (as a one-off build does),
// so visitors never meet a half-empty public/v2 or public/v3 during a rebuild.
for (const [name, config] of [['homepage', 'web/vite.config.mjs'], ['showcase', 'web/showcase.vite.config.mjs']]) {
  const watcher = await build({ configFile: resolve(root, config), logLevel: 'warn', build: { watch: {}, emptyOutDir: false } });
  watcher.on('event', (e) => {
    if (e.code === 'END') log(name, 'rebuilt: live');
    else if (e.code === 'ERROR') log(name, `build failed, the site keeps the last good version: ${e.error?.message || e.error}`);
    if (e.result?.close) e.result.close();
  });
}

// 3. change history: a snapshot every 5 minutes while something changed
const git = (...args) => new Promise((ok) => execFile('git', args, { cwd: root }, (err, out) => ok(err ? null : out)));
async function snapshot() {
  if (!existsSync(resolve(root, '.git'))) return;
  const changed = await git('status', '--porcelain');
  if (!changed?.trim()) return;
  await git('add', '-A');
  if (await git('commit', '-q', '-m', `Snapshot ${new Date().toLocaleString('en-CA')}`)) log('history', `snapshot saved (${changed.trim().split('\n').length} files)`);
}
setInterval(snapshot, 5 * 60 * 1000);

const stop = () => { careers.stop(); server.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
log('live', 'live mode on: saved changes go to the site by themselves');
