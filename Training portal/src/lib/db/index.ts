import 'server-only'
import path from 'node:path'
import fs from 'node:fs'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import * as schema from './schema'
import { DATA_DIR } from '../env'

/**
 * Database access.
 *
 * - Production: set DATABASE_URL to any PostgreSQL database (Supabase, Neon, RDS, ...).
 * - Local development: with no DATABASE_URL, an embedded PostgreSQL (PGlite) stores data in ./data/pglite.
 *
 * Both run the same schema and SQL migrations (./drizzle), applied automatically on first use.
 */

export type DB = NodePgDatabase<typeof schema>

type DbState = { db: DB; driver: 'postgres' | 'pglite'; close: () => Promise<void> }

const globalForDb = globalThis as unknown as { __cleanseDb?: Promise<DbState> }

async function create(): Promise<DbState> {
  const migrationsFolder = path.join(process.cwd(), 'drizzle')
  let state: DbState

  if (process.env.DATABASE_URL) {
    const { Pool } = await import('pg')
    const { drizzle } = await import('drizzle-orm/node-postgres')
    const { migrate } = await import('drizzle-orm/node-postgres/migrator')
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DATABASE_POOL_MAX || 10),
    })
    const db = drizzle(pool, { schema })
    await migrate(db, { migrationsFolder })
    state = { db, driver: 'postgres', close: () => pool.end() }
  } else {
    const { PGlite } = await import('@electric-sql/pglite')
    const { drizzle } = await import('drizzle-orm/pglite')
    const { migrate } = await import('drizzle-orm/pglite/migrator')
    const dir = path.join(DATA_DIR, 'pglite')
    fs.mkdirSync(dir, { recursive: true })
    const client = new PGlite(dir)
    await client.waitReady
    const db = drizzle(client, { schema })
    await migrate(db, { migrationsFolder })
    state = { db: db as unknown as DB, driver: 'pglite', close: () => client.close() }
  }

  const { seedDatabase } = await import('./seed')
  await seedDatabase(state.db)
  return state
}

export async function getDb(): Promise<DB> {
  if (!globalForDb.__cleanseDb) {
    globalForDb.__cleanseDb = create().catch((err) => {
      globalForDb.__cleanseDb = undefined
      throw err
    })
  }
  return (await globalForDb.__cleanseDb).db
}

export async function dbDriver(): Promise<'postgres' | 'pglite'> {
  await getDb()
  return (await globalForDb.__cleanseDb!).driver
}

export { schema }
