// npm run db:check - creates the database if needed and prints what is in it.
import { getDb } from '@/backend/database/db'

async function main() {
  const db = await getDb()
  console.log(process.env.DATABASE_URL ? 'Using hosted PostgreSQL' : 'Using local database (.data/pglite)')
  const users = await db.query('SELECT email, role FROM users ORDER BY role, email')
  console.table(users.rows)
  const appointments = await db.query(`
    SELECT u.name AS patient, d.name AS doctor,
           to_char(a.start_at, 'Dy DD Mon YYYY HH24:MI') AS start, a.status
    FROM appointments a
    JOIN users u ON u.id = a.patient_id
    JOIN doctors d ON d.id = a.doctor_id
    ORDER BY a.start_at, d.name`)
  console.table(appointments.rows)
  await db.close()
}

main().catch((error: Error) => {
  console.error('Database check failed:', error.message)
  process.exit(1)
})
