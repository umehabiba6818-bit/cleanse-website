// One-time copy of the bookings from the old SQLite file (data/cleanse.sqlite, used until 2026-12-10) into the new
// bookings database: the PostgreSQL database in DATABASE_URL (Replit's built-in PostgreSQL), or, without it, the laptop's embedded one
// (data/pglite-site). Reads the old file without changing it; bookings already copied are skipped, so running it
// twice is harmless.
//   1. Start the site once against the new database, so the tables exist.
//   2. DATABASE_URL="<the production database URL from Replit>" node tools/import-sqlite.mjs      (or without it: the laptop)
// Options: --source <file> (default data/cleanse.sqlite).
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const root = resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const { createDb } = require('../src/db.js');
const i = process.argv.indexOf('--source');
const sourceFile = resolve(i > 0 ? process.argv[i + 1] : resolve(root, 'data', 'cleanse.sqlite'));
if (!existsSync(sourceFile)) { console.error(`No old bookings file at ${sourceFile}`); process.exit(1); }

const source = new DatabaseSync(sourceFile, { readOnly: true });
const db = createDb({
  url: process.env.DATABASE_URL,
  pgliteDir: resolve(process.env.CLEANSE_PGLITE_DIR || resolve(root, 'data', 'pglite-site')),
  schema: process.env.DATABASE_SCHEMA || undefined,
});
await db.ready;

for (const table of ['bookings', 'uploads']) {
  const exists = await db.prepare('SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = ?').get(table);
  if (!exists) { console.error(`The new database has no "${table}" table yet: start the site once against it first.`); process.exit(1); }
  const have = new Set((await db.prepare('SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?').all(table)).map((r) => r.column_name));
  if (!source.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)) {
    console.log(`${table}: not in the old file`);
    continue;
  }
  const rows = source.prepare(`SELECT * FROM ${table}`).all();
  let added = 0;
  for (const row of rows) {
    const cols = Object.keys(row).filter((c) => have.has(c));
    const result = await db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT (id) DO NOTHING`)
      .run(...cols.map((c) => row[c]));
    added += result.changes;
  }
  const lost = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((c) => !have.has(c));
  console.log(`${table}: ${rows.length} in the old file, ${added} copied now, ${rows.length - added} already there${lost.length ? ` (columns not in the new table, left out: ${lost.join(', ')})` : ''}`);
}
console.log(`Into: ${db.label}`);
source.close();
await db.close();
