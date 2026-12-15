import { setupDatabase } from '@/backend/database/seed'

export interface Queryable {
  /** Always pass values through params ($1, $2), never inside the SQL text. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>
  /** Runs several statements at once. Only for our own fixed SQL. */
  exec(sql: string): Promise<void>
}

export interface Database extends Queryable {
  /** Everything inside fn is saved together, or not at all. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>
  close(): Promise<void>
}

/** Hosted PostgreSQL (Neon or Supabase). */
async function openPostgres(connectionString: string): Promise<Database> {
  const { Pool } = await import('pg')
  const url = new URL(connectionString)
  const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname)
  const isSupabase = /\.supabase\.(com|co)$/.test(url.hostname)
  // SSL is set below, so URL options must not override it.
  url.searchParams.delete('sslmode')
  url.searchParams.delete('channel_binding')

  const pool = new Pool({
    connectionString: url.toString(),
    // Supabase signs its certificate with its own CA, which Node does not know.
    // The connection is still encrypted.
    ssl: isLocal ? false : { rejectUnauthorized: !isSupabase },
    max: 5,
    connectionTimeoutMillis: 10_000,
  })
  pool.on('error', (error) => console.error('Idle database connection failed:', error.message))

  return {
    query: async <T>(sql: string, params?: unknown[]) => {
      const result = await pool.query(sql, params)
      return { rows: result.rows as T[] }
    },
    exec: async (sql) => {
      await pool.query(sql)
    },
    tx: async (fn) => {
      const client = await pool.connect()
      let broken: Error | undefined
      try {
        await client.query('BEGIN')
        const result = await fn({
          query: async <T>(sql: string, params?: unknown[]) => {
            const r = await client.query(sql, params)
            return { rows: r.rows as T[] }
          },
          exec: async (sql) => {
            await client.query(sql)
          },
        })
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK').catch((e: Error) => {
          broken = e
        })
        throw error
      } finally {
        client.release(broken)
      }
    },
    close: () => pool.end(),
  }
}

/** Real PostgreSQL running inside Node, for local work and tests. */
export async function openLocal(dataDir: string): Promise<Database> {
  const { PGlite } = await import('@electric-sql/pglite')
  if (!dataDir.startsWith('memory://')) {
    const { mkdirSync } = await import('node:fs')
    mkdirSync(dataDir, { recursive: true })
  }
  const db = await PGlite.create(dataDir)
  return {
    query: async <T>(sql: string, params?: unknown[]) => {
      const result = await db.query<T>(sql, params)
      return { rows: result.rows }
    },
    exec: async (sql) => {
      await db.exec(sql)
    },
    tx: (fn) =>
      db.transaction((t) =>
        fn({
          query: async <T>(sql: string, params?: unknown[]) => {
            const r = await t.query<T>(sql, params)
            return { rows: r.rows }
          },
          exec: async (sql) => {
            await t.exec(sql)
          },
        }),
      ),
    close: () => db.close(),
  }
}

async function open(): Promise<Database> {
  const url = process.env.DATABASE_URL
  if (!url && process.env.VERCEL) {
    throw new Error('DATABASE_URL is missing. Add it in Vercel > Settings > Environment Variables.')
  }
  const db = url ? await openPostgres(url) : await openLocal('.data/pglite')
  try {
    await setupDatabase(db)
  } catch (error) {
    await db.close().catch(() => {})
    throw error
  }
  return db
}

// Kept on globalThis so hot reload does not open a new connection each time.
const store = globalThis as unknown as { clinicDb?: Promise<Database> }

/** The shared database. Creates tables and demo data on first use. */
export function getDb(): Promise<Database> {
  store.clinicDb ??= open().catch((error) => {
    store.clinicDb = undefined // allow a retry
    throw error
  })
  return store.clinicDb
}
