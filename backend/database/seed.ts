import type { Database, Queryable } from '@/backend/database/db'
import { hashPassword } from '@/backend/auth/password'
import { SCHEMA_SQL } from '@/backend/database/schema'

const DEMO_PASSWORD = 'Demo123!' // fixed by the challenge pack, not a secret

export const DOCTORS = [
  { id: 'nadia', name: 'Dr. Nadia Rehman', speciality: 'General Physician', days: [1, 2, 3, 4, 5], opens: '10:00', closes: '13:00' },
  { id: 'kashif', name: 'Dr. Kashif Mir', speciality: 'Dentist', days: [1, 3, 5], opens: '15:00', closes: '18:00' },
  { id: 'amna', name: 'Dr. Amna Farooq', speciality: 'Paediatrician', days: [2, 4], opens: '11:00', closes: '14:00' },
] as const

export const USERS = [
  { id: 'reception', name: 'Reception', role: 'reception', doctorId: null },
  { id: 'bilal', name: 'Bilal Hassan', role: 'patient', doctorId: null },
  { id: 'usama', name: 'Usama Tariq', role: 'patient', doctorId: null },
  { id: 'rabia', name: 'Rabia Anwar', role: 'patient', doctorId: null },
  { id: 'hira', name: 'Hira Siddiqui', role: 'patient', doctorId: null },
  { id: 'nadia', name: 'Dr. Nadia Rehman', role: 'doctor', doctorId: 'nadia' },
  { id: 'kashif', name: 'Dr. Kashif Mir', role: 'doctor', doctorId: 'kashif' },
  { id: 'amna', name: 'Dr. Amna Farooq', role: 'doctor', doctorId: 'amna' },
] as const

export const SEED_APPOINTMENTS = [
  { patientId: 'bilal', doctorId: 'nadia', start: '2026-12-17T11:00', reason: null },
  { patientId: 'usama', doctorId: 'kashif', start: '2026-12-16T16:00', reason: null },
  { patientId: 'rabia', doctorId: 'amna', start: '2026-12-17T11:00', reason: 'For her child' },
] as const

async function restoreAppointments(q: Queryable) {
  // Order matters: rows that point to other rows are deleted first.
  await q.exec(`
    DELETE FROM messages;
    DELETE FROM chat_state;
    DELETE FROM waitlist;
    DELETE FROM change_log;
    DELETE FROM proposals;
    DELETE FROM appointments;
    DELETE FROM closures;
    DELETE FROM walk_ins;
    DELETE FROM demo_phone_messages;
    DELETE FROM whatsapp_links WHERE phone LIKE 'demo:%';
    DELETE FROM users WHERE id LIKE 'walkin-%';
  `)
  for (const a of SEED_APPOINTMENTS) {
    await q.query(
      `INSERT INTO appointments (patient_id, doctor_id, start_at, reason)
       VALUES ($1, $2, $3::timestamp, $4)`,
      [a.patientId, a.doctorId, a.start, a.reason],
    )
  }
}

// Stops setup and reset from running at the same time on two servers.
const lock = (q: Queryable) => q.query('SELECT pg_advisory_xact_lock(20261215)')

/** Creates the tables, and adds demo data only if the database is new. */
export async function setupDatabase(db: Database) {
  await db.tx(async (q) => {
    await lock(q)
    await q.exec(SCHEMA_SQL)

    const { rows } = await q.query('SELECT id FROM users LIMIT 1')
    if (rows.length > 0) return

    for (const d of DOCTORS) {
      await q.query(
        `INSERT INTO doctors (id, name, speciality, working_days, opens_at, closes_at)
         VALUES ($1, $2, $3, $4::int[], $5::time, $6::time)`,
        [d.id, d.name, d.speciality, [...d.days], d.opens, d.closes],
      )
    }
    for (const u of USERS) {
      await q.query(
        `INSERT INTO users (id, email, name, password_hash, role, doctor_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [u.id, `${u.id}@shifacare.example`, u.name, hashPassword(DEMO_PASSWORD), u.role, u.doctorId],
      )
    }
    await restoreAppointments(q)
  })
}

/** The reception "Reset demo data" button. Logins are kept. */
export async function resetDemoData(db: Database) {
  await db.tx(async (q) => {
    await lock(q)
    await restoreAppointments(q)
  })
}
