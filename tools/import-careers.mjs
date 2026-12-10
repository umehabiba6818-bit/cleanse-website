// One-time copy of the careers portal's data from the laptop (embedded database, "Training portal/data/pglite") into
// the PostgreSQL database the published site uses (Replit's built-in PostgreSQL). 2026-12-10, for the move to Replit.
//
//   1. Publish once, so the careers portal has made its tables in the new database (it also adds starter content).
//   2. Stop live mode on the laptop (the careers portal must not be running while its data is read).
//   3. DATABASE_URL="<the production database URL from Replit>" node tools/import-careers.mjs
//      It shows what it will copy and asks you to run it again with --replace, which replaces the starter content.
//
// Copied: the admin account, training modules, questions, scenarios, email templates, settings, candidates and their
// progress, interviews, notes and history. Not copied (temporary, and copying could resend emails or keep old logins):
// login sessions, password links, spam counters, the job queue and the email queue.
// Files (resumes, videos) are copied separately: tools/import-careers-files.mjs (only needed once there are any).
// Testing: --target-pglite <folder> copies into another embedded database instead of DATABASE_URL.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import net from 'node:net';

const root = resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const sourceDir = resolve(option('--source') || resolve(root, 'Training portal', 'data', 'pglite'));
const targetPglite = option('--target-pglite');
const SKIP = new Set(['sessions', 'auth_tokens', 'rate_limits', 'jobs', 'email_outbox']);

const fail = (text) => { console.error(`\nNot copied: ${text}\n`); process.exit(1); };
if (!existsSync(sourceDir)) fail(`no careers data at ${sourceDir}`);
if (!targetPglite && !process.env.DATABASE_URL) fail('set DATABASE_URL to the production database URL from Replit.');
const portInUse = await new Promise((done) => {
  const s = net.connect(Number(process.env.CAREERS_PORT || 3123), '127.0.0.1');
  s.once('connect', () => { s.destroy(); done(true); });
  s.once('error', () => done(false));
});
if (portInUse && !option('--source')) fail('the careers portal is running on this laptop. Stop live mode first.');

const { PGlite } = await import('@electric-sql/pglite');
const source = new PGlite(sourceDir);
await source.waitReady;

let target;
if (targetPglite) {
  const t = new PGlite(resolve(targetPglite));
  await t.waitReady;
  target = { label: `embedded database ${targetPglite}`, query: (sql, params) => t.query(sql, params), close: () => t.close(), tx: (fn) => t.transaction((x) => fn({ query: (s, p) => x.query(s, p) })) };
} else {
  const { Client } = require('pg');
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  target = {
    label: `PostgreSQL at ${new URL(process.env.DATABASE_URL).hostname}`,
    query: (sql, params) => c.query(sql, params),
    close: () => c.end(),
    async tx(fn) {
      await c.query('BEGIN');
      try { const out = await fn({ query: (s, p) => c.query(s, p) }); await c.query('COMMIT'); return out; }
      catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
    },
  };
}

const tablesOf = async (db) => (await db.query(
  "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'",
)).rows.map((r) => r.table_name);
const allSourceTables = await tablesOf(source);
const sourceTables = allSourceTables.filter((t) => !SKIP.has(t));
const targetTables = new Set(await tablesOf(target));
// emptied together (the temporary tables too: they point at the admin and candidate tables)
const emptied = allSourceTables.filter((t) => targetTables.has(t));
const missing = sourceTables.filter((t) => !targetTables.has(t));
if (missing.length) fail(`the new database has no careers tables yet (${missing.slice(0, 4).join(', ')}...). Publish once first, so the careers portal makes them.`);

// parents before children (foreign keys)
const fks = (await source.query(`
  SELECT tc.table_name AS child, ccu.table_name AS parent
  FROM information_schema.table_constraints tc
  JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
  WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = current_schema()`)).rows;
const order = [];
const visit = (t, path = new Set()) => {
  if (order.includes(t) || path.has(t)) return;
  path.add(t);
  for (const { parent } of fks.filter((f) => f.child === t && f.parent !== t)) if (sourceTables.includes(parent)) visit(parent, path);
  order.push(t);
};
sourceTables.forEach((t) => visit(t));

const counts = {};
for (const t of order) counts[t] = (await source.query(`SELECT COUNT(*)::int AS n FROM "${t}"`)).rows[0].n;
const targetCandidates = (await target.query('SELECT COUNT(*)::int AS n FROM candidates')).rows[0].n;
console.log(`From: ${sourceDir}\nTo:   ${target.label}\n`);
for (const t of order) if (counts[t]) console.log(`  ${t.padEnd(22)} ${counts[t]}`);
if (targetCandidates > 0 && !flag('--force')) fail(`the new database already has ${targetCandidates} candidates; nothing was changed. (--force replaces them too.)`);
if (!flag('--replace')) {
  console.log('\nThis replaces the careers content in the new database (the starter content the portal added) with the above.');
  console.log('Run again with --replace to copy.\n');
  await source.close(); await target.close();
  process.exit(0);
}

const jsonColumns = async (db, t) => new Set((await db.query(
  "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND data_type IN ('json', 'jsonb')", [t],
)).rows.map((r) => r.column_name));
const targetColumns = async (db, t) => new Set((await db.query(
  'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1', [t],
)).rows.map((r) => r.column_name));

await target.tx(async (db) => {
  await db.query(`TRUNCATE ${emptied.map((t) => `"${t}"`).join(', ')}`);
  for (const t of order) {
    if (!counts[t]) continue;
    const rows = (await source.query(`SELECT * FROM "${t}"`)).rows;
    const have = await targetColumns(db, t);
    const json = await jsonColumns(db, t);
    const cols = Object.keys(rows[0]).filter((c) => have.has(c));
    for (const row of rows) {
      const values = cols.map((c) => (json.has(c) && row[c] !== null ? JSON.stringify(row[c]) : row[c]));
      await db.query(`INSERT INTO "${t}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, values);
    }
  }
});
for (const t of order) {
  if (!counts[t]) continue;
  const n = (await target.query(`SELECT COUNT(*)::int AS n FROM "${t}"`)).rows[0].n;
  if (n !== counts[t]) fail(`${t}: copied ${n} of ${counts[t]} rows`);
}
console.log('\nCopied, and the counts match.\n');
await source.close();
await target.close();
