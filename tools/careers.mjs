// Cleanse Careers in live mode. The hiring and training portal in "Training portal/" (its own Next.js app) runs as a
// second server on 127.0.0.1:CAREERS_PORT (3123), and the website forwards every /careers address to it (src/server.js).
//   - it runs a production build kept in its own folder, .next-live, so `npm run dev`, `npm run build` and the portal's
//     tests in that folder never touch the copy the live site runs
//   - a saved change to the portal (src/, public/, next.config.ts, package.json, .env.local) is built next to the running
//     version, in about a minute, and swapped in only when the build succeeds: a failed build leaves the site as it was.
//     During the swap, /careers shows a "starting" page for a few seconds
//   - the portal writes its own full address into emails and calendar invites (APP_URL). It follows the public link in
//     tools/cloudflared-tunnel.log and restarts when that link changes. CAREERS_APP_URL in .env, once set, always wins
//     (for a permanent address such as https://cleansecleaning.ca/careers)
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, statSync, watch, watchFile } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const LIVE = '.next-live'; // the build the site runs
const BUILDING = '.next-live-build'; // the next one, while it is built
const PREVIOUS = '.next-live-old'; // the one before, kept until the next swap
const SOURCES = ['src', 'public', 'next.config.ts', 'package.json', '.env.local'];

export function startCareers({ root, env, log }) {
  const say = (msg) => log('careers', msg);
  const dir = resolve(root, 'Training portal');
  const nextBin = resolve(dir, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!existsSync(resolve(dir, 'package.json')) || !existsSync(nextBin)) {
    say('not started: "Training portal" or its node_modules folder is missing (run npm install in that folder)');
    return { stop() {} };
  }
  const at = (name) => resolve(dir, name);
  const port = String(env.CAREERS_PORT || 3123);
  const tunnelLog = resolve(root, 'tools', 'cloudflared-tunnel.log');
  // only the real environment and the portal's own settings (its .env.local): the website's .env is not passed on
  const childEnv = (extra) => ({ ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', ...extra });

  // Next runs its server and build workers as child processes, so a stop ends the whole process tree
  const killTree = (proc) => {
    if (!proc || proc.exitCode !== null) return;
    if (process.platform !== 'win32') return void proc.kill();
    try { execFileSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
  };
  const printLines = (stream, sink) => {
    let rest = '';
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop();
      for (const line of lines) if (line.trim()) sink(line);
    });
  };

  // the newest change to the portal's own files (its data, builds and node_modules don't count)
  const newest = (path) => {
    let info;
    try { info = statSync(path); } catch { return 0; }
    if (!info.isDirectory()) return info.mtimeMs;
    return readdirSync(path).reduce((max, name) => Math.max(max, newest(join(path, name))), info.mtimeMs);
  };
  const newestSource = () => Math.max(...SOURCES.map((p) => newest(at(p))));
  const builtAt = (name) => { try { return statSync(resolve(at(name), 'BUILD_ID')).mtimeMs; } catch { return 0; } };

  // the address the portal puts in emails and invites
  const publicLink = () => {
    try { return readFileSync(tunnelLog, 'utf8').match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g)?.pop() || null; } catch { return null; }
  };
  const appUrl = () => env.CAREERS_APP_URL || `${publicLink() || `http://localhost:${env.PORT || 3000}`}/careers`;

  // the server
  let server = null;
  let runningUrl = null;
  let restartTimer = null;
  let quickExits = 0;
  let stopping = false;
  function startServer() {
    clearTimeout(restartTimer);
    if (stopping || server || !builtAt(LIVE)) return;
    runningUrl = appUrl();
    const started = Date.now();
    const proc = spawn(process.execPath, [nextBin, 'start', '-p', port, '-H', '127.0.0.1'], {
      cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: childEnv({ NEXT_DIST_DIR: LIVE, APP_URL: runningUrl, PORT: port }),
    });
    server = proc;
    printLines(proc.stdout, say);
    printLines(proc.stderr, say);
    say(`running at /careers; emails and invites link to ${runningUrl}`);
    proc.on('exit', (code) => {
      if (server !== proc) return; // stopped on purpose
      server = null;
      if (stopping) return;
      quickExits = Date.now() - started < 60_000 ? quickExits + 1 : 0;
      const wait = quickExits > 2 ? 60 : 5;
      say(`stopped (${code}); starting again in ${wait} s`);
      restartTimer = setTimeout(startServer, wait * 1000);
    });
  }
  function stopServer() {
    clearTimeout(restartTimer);
    const proc = server;
    server = null;
    if (!proc || proc.exitCode !== null) return Promise.resolve();
    return new Promise((done) => {
      proc.once('exit', done);
      killTree(proc);
      setTimeout(done, 10_000);
    });
  }

  // one change of the running server at a time (a swap, a restart for a new public link)
  let queue = Promise.resolve();
  const serially = (task) => (queue = queue.then(task).catch((error) => say(`could not restart: ${error.message}`)));

  const retry = async (task) => {
    for (let attempt = 1; ; attempt++) {
      try { return task(); } catch (error) {
        if (attempt >= 10) throw error; // Windows can hold a folder for a moment after a process ends
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  };
  const swapIn = () => serially(async () => {
    await stopServer();
    try {
      await retry(() => rmSync(at(PREVIOUS), { recursive: true, force: true }));
      if (existsSync(at(LIVE))) await retry(() => renameSync(at(LIVE), at(PREVIOUS)));
      await retry(() => renameSync(at(BUILDING), at(LIVE)));
      say('the new version is live');
    } catch (error) {
      say(`could not put the new version in place (${error.message}); keeping the previous one`);
      if (!existsSync(at(LIVE)) && existsSync(at(PREVIOUS))) renameSync(at(PREVIOUS), at(LIVE));
    }
    startServer();
  });

  // builds: one at a time; changes saved during a build start another one after it. A change is a file whose modified
  // time is newer than the version built last: on Windows fs.watch also reports files being read (a build reads them all),
  // so its events alone would start build after build.
  let builder = null;
  let building = false;
  let buildAgain = false;
  let builtFrom = builtAt(LIVE); // the newest source time the last build (good or failed) was made from
  const hasChanges = () => newestSource() > builtFrom;
  const runBuild = () => new Promise((done) => {
    const tail = [];
    builder = spawn(process.execPath, [nextBin, 'build'], {
      cwd: dir, stdio: ['ignore', 'pipe', 'pipe'],
      // a build never opens the portal's real database: it gets an empty data folder of its own
      env: childEnv({ NEXT_DIST_DIR: BUILDING, NEXT_SKIP_TYPECHECK: '1', DATA_DIR: resolve(tmpdir(), 'cleanse-careers-build') }),
    });
    const keep = (line) => { tail.push(line); if (tail.length > 30) tail.shift(); };
    printLines(builder.stdout, keep);
    printLines(builder.stderr, keep);
    builder.on('error', () => done({ ok: false, tail }));
    builder.on('close', (code) => done({ ok: code === 0, tail }));
  });
  async function build() {
    if (stopping) return;
    if (building) { buildAgain = true; return; }
    building = true;
    try {
      do {
        buildAgain = false;
        const from = newestSource();
        say(server ? 'building the latest version (about a minute); the current one stays live meanwhile' : 'building the portal (about a minute)');
        rmSync(at(BUILDING), { recursive: true, force: true });
        const result = await runBuild();
        if (stopping) return;
        builtFrom = from;
        if (!result.ok) {
          say(`build failed; ${server ? 'the site keeps the last good version' : 'the portal stays off until a build works'}. The end of the build output:`);
          for (const line of result.tail) say(`  ${line}`);
          continue;
        }
        await swapIn();
      } while (buildAgain && hasChanges() && !stopping);
    } finally {
      building = false;
    }
  }

  // start: the last build at once, then a new one if the portal changed since
  startServer();
  if (!builtAt(LIVE) || hasChanges()) build();

  let changeTimer = null;
  const changed = () => {
    clearTimeout(changeTimer);
    changeTimer = setTimeout(() => { if (hasChanges()) build(); }, 3000);
  };
  const watchers = SOURCES.filter((p) => existsSync(at(p))).map((p) => watch(at(p), { recursive: true }, changed));

  // a new public link: restart, so emails and invites carry the new address
  watchFile(tunnelLog, { interval: 15_000 }, () => {
    if (!server || env.CAREERS_APP_URL || appUrl() === runningUrl) return;
    say(`the public link changed; restarting so emails and invites use ${appUrl()}`);
    serially(async () => { await stopServer(); startServer(); });
  });

  return {
    stop() {
      stopping = true;
      clearTimeout(changeTimer);
      clearTimeout(restartTimer);
      for (const w of watchers) w.close();
      killTree(builder);
      killTree(server);
    },
  };
}
