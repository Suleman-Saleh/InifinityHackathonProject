import { openLocal, type Database } from '@/backend/database/db'
import { setupDatabase } from '@/backend/database/seed'

/** Gives the app a fresh in-memory database instead of the real one. */
export async function useTestDatabase(): Promise<Database> {
  const db = await openLocal('memory://')
  await setupDatabase(db)
  ;(globalThis as unknown as { clinicDb: Promise<Database> }).clinicDb = Promise.resolve(db)
  return db
}
