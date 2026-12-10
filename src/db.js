// The bookings database (2026-12-10, for the move to Replit).
//
// - On the server (Replit): set DATABASE_URL to a PostgreSQL database (Supabase). Replit wipes files on every
//   publish, so the bookings must live in a real database, not in a file.
// - On the laptop: with no DATABASE_URL, an embedded PostgreSQL (PGlite) keeps the data in data/pglite-site, so
//   nothing has to be installed. It is the same database engine, so what works here works on the server.
// - DATABASE_SCHEMA (optional) keeps these tables in their own schema, for a database shared with another app. It
//   needs a connection that keeps session settings (Supabase: the session pooler on port 5432 or a direct
//   connection, not the transaction pooler on port 6543).
//
// The interface keeps the shape the code had with SQLite, but every call is async:
//   const stmt = db.prepare('SELECT * FROM bookings WHERE id = ?');
//   await stmt.get(id)  -> first row or undefined
//   await stmt.all(id)  -> rows
//   await stmt.run(id)  -> { changes }
//   await db.exec(sql)  -> runs one or more statements (schema changes)
//   await db.transaction(async () => { ... })  -> every statement inside runs in one transaction
// "?" placeholders are turned into PostgreSQL's $1, $2 ... (a "?" inside a quoted string is left alone).
const { AsyncLocalStorage } = require('node:async_hooks');
const fs = require('node:fs');

function toPostgres(sql) {
  let n = 0;
  let quoted = false;
  let out = '';
  for (const ch of sql) {
    if (ch === "'") quoted = !quoted;
    out += ch === '?' && !quoted ? `$${++n}` : ch;
  }
  return out;
}

// SQLite took 1/0 for true/false and treated undefined as a missing value; PostgreSQL is stricter.
const param = (value) => (value === undefined ? null : typeof value === 'boolean' ? Number(value) : value);

const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

function createDb({ url, pgliteDir, schema, log = console.log } = {}) {
  const tx = new AsyncLocalStorage();
  let base = null; // { query(sql, params) -> { rows, changes }, exec(sql), transaction(fn), close(), label }

  const ready = (async () => {
    if (url) {
      const { Pool } = require('pg');
      const pool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX || 5) });
      pool.on('error', (error) => console.error('Database connection error:', error.message));
      if (schema) {
        await pool.query(`CREATE SCHEMA IF NOT EXISTS ${quoteIdent(schema)}`);
        // every new connection works in this schema (queued before any other query on that connection)
        pool.on('connect', (client) => { client.query(`SET search_path TO ${quoteIdent(schema)}`).catch(() => {}); });
      }
      const run = async (q, sql, params) => {
        const result = await q.query(sql, params);
        return { rows: result.rows || [], changes: result.rowCount || 0 };
      };
      base = {
        label: `PostgreSQL (${new URL(url).hostname}${schema ? `, schema ${schema}` : ''})`,
        query: (sql, params) => run(pool, sql, params),
        exec: (sql) => pool.query(sql),
        async transaction(fn) {
          const client = await pool.connect();
          try {
            await client.query('BEGIN');
            const out = await tx.run({ query: (sql, params) => run(client, sql, params) }, fn);
            await client.query('COMMIT');
            return out;
          } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            throw error;
          } finally {
            client.release();
          }
        },
        close: () => pool.end(),
      };
      if (schema) {
        const { rows } = await base.query('SELECT current_schema() AS s');
        if (rows[0]?.s !== schema) {
          throw new Error(`The database did not keep the "${schema}" schema (got "${rows[0]?.s}"). Use Supabase's session pooler (port 5432) or a direct connection, not the transaction pooler.`);
        }
      }
    } else {
      fs.mkdirSync(pgliteDir, { recursive: true });
      const { PGlite } = await import('@electric-sql/pglite');
      const pg = new PGlite(pgliteDir);
      await pg.waitReady;
      if (schema) await pg.exec(`CREATE SCHEMA IF NOT EXISTS ${quoteIdent(schema)}; SET search_path TO ${quoteIdent(schema)}`);
      const run = async (q, sql, params) => {
        const result = await q.query(sql, params);
        return { rows: result.rows || [], changes: result.affectedRows || 0 };
      };
      base = {
        label: `embedded PostgreSQL (${pgliteDir})`,
        query: (sql, params) => run(pg, sql, params),
        exec: (sql) => pg.exec(sql),
        transaction: (fn) => pg.transaction((t) => tx.run({ query: (sql, params) => run(t, sql, params) }, fn)),
        close: () => pg.close(),
      };
    }
    log(`Bookings database: ${base.label}`);
  })();

  async function query(sql, params = []) {
    await ready;
    const inTx = tx.getStore();
    return (inTx || base).query(toPostgres(sql), params.map(param));
  }

  return {
    ready,
    prepare(sql) {
      return {
        get: async (...params) => (await query(sql, params)).rows[0],
        all: async (...params) => (await query(sql, params)).rows,
        run: async (...params) => ({ changes: (await query(sql, params)).changes }),
      };
    },
    async exec(sql) {
      await ready;
      if (tx.getStore()) throw new Error('db.exec is for schema changes, outside transactions.');
      await base.exec(sql);
    },
    async transaction(fn) {
      await ready;
      if (tx.getStore()) return fn(); // already inside one
      return base.transaction(fn);
    },
    async close() {
      await ready.catch(() => {});
      if (base) await base.close();
    },
    get label() { return base?.label || 'starting'; },
  };
}

module.exports = { createDb, toPostgres };
