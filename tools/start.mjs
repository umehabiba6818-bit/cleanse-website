// Starts the site on the server (Replit, 2026-12-10): the careers portal, then the website in front of it.
//   node tools/start.mjs        (the run command in .replit)
//
// - Careers portal ("Training portal/", Next.js): its production build (.next, made by the build command in .replit)
//   on 127.0.0.1:CAREERS_PORT (3123). Only the website reaches it; visitors get it through /careers.
// - Website (src/server.js): on 0.0.0.0:PORT (3122), the address Replit sends visitors to.
// Either one is started again if it stops (after 2 s, then longer if it keeps failing). A stop from Replit stops both.
// Settings come from Replit Secrets (environment variables). On the laptop, use `npm run live` instead.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const portal = resolve(root, 'Training portal');
const PORT = process.env.PORT || '3122';
const CAREERS_PORT = process.env.CAREERS_PORT || '3123';
const children = new Set();
let stopping = false;

const say = (name, text) => console.log(`[${new Date().toISOString()}] ${name}: ${text}`);

// On a published Replit site the disk is wiped at every publish, so without DATABASE_URL bookings and applications
// would be kept in a folder that disappears. Refuse to start instead (Replit sets REPLIT_DEPLOYMENT when published).
if (process.env.REPLIT_DEPLOYMENT && !process.env.DATABASE_URL) {
  say('start', 'DATABASE_URL is not set: add Replit\'s built-in PostgreSQL database to this app; not starting, so no booking is lost (see REPLIT.md)');
  process.exit(1);
}
if (process.env.REPLIT_DEPLOYMENT && (process.env.STORAGE_DRIVER || 'local').toLowerCase() === 'local') {
  say('careers', 'warning: STORAGE_DRIVER is not "replit", so files uploaded in /careers (training videos too) are lost at the next publish. Add App Storage in Tools and the secret STORAGE_DRIVER=replit (see REPLIT.md)');
}

function keepRunning(name, command, args, options) {
  let failures = 0;
  const start = () => {
    const startedAt = Date.now();
    const child = spawn(command, args, { stdio: 'inherit', ...options });
    children.add(child);
    child.on('exit', (code, signal) => {
      children.delete(child);
      if (stopping) return;
      failures = Date.now() - startedAt > 60_000 ? 1 : failures + 1; // a long good run resets the count
      const wait = Math.min(60_000, 2_000 * 2 ** (failures - 1));
      say(name, `stopped (${signal || `code ${code}`}); starting again in ${Math.round(wait / 1000)} s`);
      setTimeout(start, wait);
    });
  };
  start();
}

if (existsSync(resolve(portal, '.next', 'BUILD_ID'))) {
  keepRunning('careers', process.execPath, [resolve(portal, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', CAREERS_PORT, '-H', '127.0.0.1'], {
    cwd: portal,
    env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', PORT: CAREERS_PORT },
  });
} else {
  say('careers', 'not started: there is no build in "Training portal/.next" (the build command makes it)');
}

keepRunning('website', process.execPath, [resolve(root, 'src', 'server.js')], {
  cwd: root,
  env: { ...process.env, HOST: process.env.HOST || '0.0.0.0', PORT, CAREERS_PORT },
});

function stop(signal) {
  if (stopping) return;
  stopping = true;
  say('start', `${signal}: stopping`);
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(0), 10_000).unref();
  const check = setInterval(() => { if (!children.size) { clearInterval(check); process.exit(0); } }, 200);
}
process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
