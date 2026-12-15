import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openLocal, type Database } from '@/backend/database/db'
import { verifyPassword } from '@/backend/auth/password'
import { resetDemoData, setupDatabase } from '@/backend/database/seed'

let db: Database

const book = (patient: string, doctor: string, start: string) =>
  db.query<{ id: string }>(
    `INSERT INTO appointments (patient_id, doctor_id, start_at)
     VALUES ($1, $2, $3::timestamp) RETURNING id`,
    [patient, doctor, start],
  )

const listAppointments = async () =>
  (
    await db.query(`
      SELECT patient_id, doctor_id, to_char(start_at, 'YYYY-MM-DD"T"HH24:MI') AS start, status
      FROM appointments ORDER BY patient_id`)
  ).rows

const SEED = [
  { patient_id: 'bilal', doctor_id: 'nadia', start: '2026-12-17T11:00', status: 'BOOKED' },
  { patient_id: 'rabia', doctor_id: 'amna', start: '2026-12-17T11:00', status: 'BOOKED' },
  { patient_id: 'usama', doctor_id: 'kashif', start: '2026-12-16T16:00', status: 'BOOKED' },
]

beforeAll(async () => {
  db = await openLocal('memory://')
  await setupDatabase(db)
})
beforeEach(() => resetDemoData(db))
afterAll(() => db.close())

describe('demo data', () => {
  it('creates all eight logins with the required password, stored as a hash', async () => {
    const { rows } = await db.query<{ email: string; password_hash: string }>(
      'SELECT email, password_hash FROM users ORDER BY email',
    )
    expect(rows.map((r) => r.email)).toEqual(
      ['amna', 'bilal', 'hira', 'kashif', 'nadia', 'rabia', 'reception', 'usama'].map(
        (n) => `${n}@shifacare.example`,
      ),
    )
    for (const row of rows) {
      expect(row.password_hash).not.toContain('Demo123!')
      expect(verifyPassword('Demo123!', row.password_hash)).toBe(true)
      expect(verifyPassword('demo123!', row.password_hash)).toBe(false)
    }
  })

  it('starts with exactly the three seeded appointments', async () => {
    expect(await listAppointments()).toEqual(SEED)
  })

  it('keeps existing bookings when the server restarts', async () => {
    await book('hira', 'nadia', '2026-12-18T11:00')
    await setupDatabase(db)
    expect(await listAppointments()).toHaveLength(4)
  })
})

describe('double booking', () => {
  it('rejects a second patient in the same doctor slot', async () => {
    await expect(book('hira', 'nadia', '2026-12-17T11:00')).rejects.toThrow('one_booking_per_doctor_slot')
    expect(await listAppointments()).toEqual(SEED)
  })

  it('lets only one of two simultaneous bookings through', async () => {
    const results = await Promise.allSettled([
      book('hira', 'nadia', '2026-12-18T11:00'),
      book('usama', 'nadia', '2026-12-18T11:00'),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  })

  it('allows a cancelled slot to be booked again', async () => {
    await db.query(`UPDATE appointments SET status = 'CANCELLED' WHERE patient_id = 'bilal'`)
    await expect(book('hira', 'nadia', '2026-12-17T11:00')).resolves.toBeDefined()
  })

  it('frees the old slot when an appointment moves', async () => {
    await db.query(`UPDATE appointments SET start_at = '2026-12-18T11:00' WHERE patient_id = 'bilal'`)
    await expect(book('hira', 'nadia', '2026-12-17T11:00')).resolves.toBeDefined()
    await expect(book('usama', 'nadia', '2026-12-18T11:00')).rejects.toThrow('one_booking_per_doctor_slot')
  })

  it('stops one patient holding two appointments at the same time', async () => {
    await expect(book('bilal', 'amna', '2026-12-17T11:00')).rejects.toThrow()
    await expect(book('rabia', 'nadia', '2026-12-17T11:30')).resolves.toBeDefined()
    await expect(book('rabia', 'amna', '2026-12-17T11:30')).rejects.toThrow('one_booking_per_patient_slot')
  })

  it('rejects times that are not on a 30-minute slot', async () => {
    await expect(book('hira', 'nadia', '2026-12-18T11:15')).rejects.toThrow()
  })
})

describe('proposals', () => {
  const propose = () =>
    db.query(
      `INSERT INTO proposals (patient_id, action, doctor_id, new_start)
       VALUES ('hira', 'BOOK', 'nadia', '2026-12-18T11:00')`,
    )

  it('allows one pending proposal per patient and changes no appointment', async () => {
    await propose()
    await expect(propose()).rejects.toThrow('one_pending_proposal_per_patient')
    expect(await listAppointments()).toEqual(SEED)
  })
})

describe('reset', () => {
  it('clears chats, proposals and history, then restores the seed data', async () => {
    const { rows } = await book('hira', 'nadia', '2026-12-18T11:00')
    const id = rows[0].id
    await db.query(
      `INSERT INTO change_log (appointment_id, action, new_start, changed_by)
       VALUES ($1, 'BOOK', '2026-12-18T11:00', 'hira')`,
      [id],
    )
    await db.query(
      `INSERT INTO proposals (patient_id, action, appointment_id, doctor_id, old_start)
       VALUES ('hira', 'CANCEL', $1, 'nadia', '2026-12-18T11:00')`,
      [id],
    )
    await db.query(`INSERT INTO messages (user_id, sender, content) VALUES ('hira', 'patient', 'Hello')`)
    await db.query(`INSERT INTO chat_state (user_id, request) VALUES ('hira', $1::jsonb)`, [
      JSON.stringify({ intent: 'book' }),
    ])

    await resetDemoData(db)

    expect(await listAppointments()).toEqual(SEED)
    for (const table of ['messages', 'chat_state', 'change_log', 'proposals']) {
      expect((await db.query(`SELECT 1 FROM ${table}`)).rows).toHaveLength(0)
    }
  })

  it('undoes everything if a transaction fails halfway', async () => {
    await expect(
      db.tx(async (q) => {
        await q.query('DELETE FROM appointments')
        throw new Error('stop')
      }),
    ).rejects.toThrow('stop')
    expect(await listAppointments()).toEqual(SEED)
  })
})
