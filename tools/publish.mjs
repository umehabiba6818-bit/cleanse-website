// Publish the website from this computer to the server (deploy/README.md).
//   node tools/publish.mjs              publish what is on this computer now
//   node tools/publish.mjs --status     which version the server runs, and the last publishes
//   node tools/publish.mjs --rollback   put back the version published before the current one
// Only the website's files are sent. Customer data on the server (bookings, photos, careers) is never touched.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const cfg = JSON.parse(readFileSync(resolve(root, 'deploy', 'server.json'), 'utf8'));
const key = (cfg.key || '~/.ssh/cleanse_do').replace(/^~/, homedir()).replaceAll('\\', '/');
const target = `${cfg.user || 'cleanse'}@${cfg.host}`;
const sshArgs = ['-i', key, '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=15'];
const env = { ...process.env, GIT_SSH_COMMAND: `ssh ${sshArgs.map((a) => `"${a}"`).join(' ')}` };
const remote = `ssh://${target}/srv/cleanse/repo.git`;

const git = (args, opts = {}) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8', ...opts });
const ssh = (command) => execFileSync('ssh', [...sshArgs, target, command], { encoding: 'utf8' });
const push = (rev, force = false) => {
  const r = spawnSync('git', ['push', ...(force ? ['--force'] : []), remote, `${rev}:refs/heads/main`], { cwd: root, env, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
};
// the last publishes on the server, newest last: "date commit"
const history = () => ssh('tail -n 10 /srv/cleanse/deploys.log 2>/dev/null || true').trim().split('\n').filter(Boolean)
  .map((line) => { const [date, commit] = line.split(' '); return { date, commit }; });
const describe = (commit) => { try { return git(['log', '-1', '--format=%s (%ad)', '--date=format:%Y-%m-%d %H:%M', commit]).trim(); } catch { return ''; } };

const mode = process.argv[2] || '';
if (mode === '--status') {
  const h = history();
  if (!h.length) console.log('Nothing has been published yet.');
  for (const [i, { date, commit }] of h.entries()) console.log(`${i === h.length - 1 ? 'now ' : '    '} ${date}  ${commit.slice(0, 7)}  ${describe(commit)}`);
} else if (mode === '--rollback') {
  const h = history();
  if (h.length < 2) { console.log('There is no earlier published version to go back to.'); process.exit(1); }
  const { commit } = h[h.length - 2];
  console.log(`Putting back ${commit.slice(0, 7)} ${describe(commit)} ...`);
  push(commit, true);
} else if (!mode) {
  // save everything on this computer as a version first (live mode does the same every few minutes)
  const changed = git(['status', '--porcelain']).trim();
  if (changed) {
    const stamp = new Date().toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' });
    for (let i = 0; ; i++) {
      try { git(['add', '-A']); git(['commit', '-q', '-m', `Publish ${stamp}`]); break; }
      catch (e) { if (i >= 4 || !String(e.stderr || e.message).includes('index.lock')) throw e; await new Promise((r) => setTimeout(r, 1500)); }
    }
  }
  console.log(`Publishing ${git(['rev-parse', '--short', 'HEAD']).trim()} to ${cfg.host} ...`);
  push('HEAD');
} else {
  console.log('Use: node tools/publish.mjs [--status | --rollback]');
  process.exit(1);
}
