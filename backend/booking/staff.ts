import { randomUUID } from 'node:crypto'
import { clinicNow } from '@/backend/booking/clinic-date'
import {
  BookingProblem, checkSlot, findOwnAppointment, getDoctor, lockSlot, problemOf,
} from '@/backend/booking/engine'
import { getDb, type Queryable } from '@/backend/database/db'
import type { Closure, DoctorId, Problem } from '@/shared/types'

// Changes made by reception. They follow the same rules as patient bookings,
// and the same unique indexes stop double booking.

export type StaffPatient = { id: string; name: string; phone: string | null }

export type StaffChange =
  | { action: 'book'; patientId: string; doctorId: DoctorId; start: string; reason?: string }
  | { action: 'book_walk_in'; name: string; phone?: string; doctorId: DoctorId; start: string; reason?: string }
  | { action: 'move'; appointmentId: string; start: string }
  | { action: 'cancel'; appointmentId: string }

export type StaffResult =
  | { ok: true; patientId: string; doctorId: DoctorId; doctorName: string; oldStart: string | null; newStart: string | null }
  | { ok: false; problem: Problem }

/** Walk-in patients have an account row but can never log in. */
export const isWalkIn = (patientId: string) => patientId.startsWith('walkin-')

export async function listPatients(): Promise<StaffPatient[]> {
  const db = await getDb()
  const { rows } = await db.query<StaffPatient>(
    `SELECT u.id, u.name, w.phone FROM users u LEFT JOIN walk_ins w ON w.user_id = u.id
     WHERE u.role = 'patient' ORDER BY u.name`,
  )
  return rows
}

async function addWalkIn(q: Queryable, name: string, phone: string | undefined): Promise<string> {
  const id = `walkin-${randomUUID()}`
  // An empty password hash never matches, so nobody can log in to this account.
  await q.query(
    `INSERT INTO users (id, email, name, password_hash, role) VALUES ($1, $2, $3, '', 'patient')`,
    [id, `${id}@no-login.invalid`, name],
  )
  await q.query('INSERT INTO walk_ins (user_id, phone) VALUES ($1, $2)', [id, phone ?? null])
  return id
}

async function ownerOf(q: Queryable, appointmentId: string): Promise<string> {
  const { rows } = await q.query<{ patientId: string }>(
    'SELECT patient_id AS "patientId" FROM appointments WHERE id = $1', [appointmentId],
  )
  if (!rows[0]) throw new BookingProblem('NOT_FOUND')
  return rows[0].patientId
}

/**
 * Closes the patient's open card and request, which may describe the old
 * situation. Done first, so this and a patient's Confirm take turns: both lock
 * the proposal before the appointment.
 */
async function closeOpenChat(q: Queryable, patientId: string) {
  await q.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [patientId])
  await q.query(`UPDATE proposals SET status = 'REPLACED' WHERE patient_id = $1 AND status = 'PENDING'`, [patientId])
  await q.query('DELETE FROM chat_state WHERE user_id = $1', [patientId])
}

/** Saves one change at once. Reception confirms on screen before calling this. */
export async function changeAsStaff(staffId: string, change: StaffChange): Promise<StaffResult> {
  const db = await getDb()
  try {
    return await db.tx(async (q): Promise<StaffResult> => {
      let patientId: string
      let appointmentId: string
      let doctorId: DoctorId
      let oldStart: string | null = null
      const newStart = change.action === 'cancel' ? null : change.start

      if (change.action === 'book' || change.action === 'book_walk_in') {
        doctorId = change.doctorId
        if (change.action === 'book') {
          const found = await q.query(`SELECT id FROM users WHERE id = $1 AND role = 'patient'`, [change.patientId])
          if (!found.rows[0]) throw new BookingProblem('NOT_FOUND')
          patientId = change.patientId
          await closeOpenChat(q, patientId)
        } else {
          patientId = await addWalkIn(q, change.name, change.phone)
        }
        await lockSlot(q, doctorId, change.start)
        await checkSlot(q, await getDoctor(doctorId, q), change.start, patientId, null)
        const { rows } = await q.query<{ id: string }>(
          `INSERT INTO appointments (doctor_id, patient_id, start_at, reason)
           VALUES ($1, $2, $3::timestamp, $4) RETURNING id`,
          [doctorId, patientId, change.start, change.reason ?? null],
        )
        appointmentId = rows[0].id
      } else {
        appointmentId = change.appointmentId
        patientId = await ownerOf(q, appointmentId)
        await closeOpenChat(q, patientId)
        await q.query('SELECT id FROM appointments WHERE id = $1 FOR UPDATE', [appointmentId])
        const current = await findOwnAppointment(q, patientId, appointmentId)
        doctorId = current.doctorId
        oldStart = current.start
        if (change.action === 'move') {
          await lockSlot(q, doctorId, change.start)
          await checkSlot(q, await getDoctor(doctorId, q), change.start, patientId, appointmentId)
          await q.query('UPDATE appointments SET start_at = $2::timestamp WHERE id = $1', [appointmentId, change.start])
        } else {
          await q.query(`UPDATE appointments SET status = 'CANCELLED' WHERE id = $1`, [appointmentId])
        }
      }

      const action = change.action === 'move' ? 'RESCHEDULE' : change.action === 'cancel' ? 'CANCEL' : 'BOOK'
      await q.query(
        `INSERT INTO change_log (appointment_id, action, old_start, new_start, changed_by)
         VALUES ($1, $2, $3::timestamp, $4::timestamp, $5)`,
        [appointmentId, action, oldStart, newStart, staffId],
      )
      const doctor = await getDoctor(doctorId, q)
      return { ok: true, patientId, doctorId, doctorName: doctor.name, oldStart, newStart }
    })
  } catch (error) {
    return { ok: false, problem: problemOf(error) }
  }
}

// ---------- Leave and holidays ----------

/** Current and future closures. doctorId is null when the whole clinic is closed. */
export async function listClosures(): Promise<Closure[]> {
  const db = await getDb()
  const { rows } = await db.query<Closure>(
    `SELECT c.id, c.doctor_id AS "doctorId", d.name AS "doctorName",
            to_char(c.from_date, 'YYYY-MM-DD') AS "from", to_char(c.to_date, 'YYYY-MM-DD') AS "to", c.reason
     FROM closures c LEFT JOIN doctors d ON d.id = c.doctor_id
     WHERE c.to_date >= $1::date ORDER BY c.from_date, d.name`,
    [clinicNow().slice(0, 10)],
  )
  return rows
}

/** Existing bookings are kept. Reception sees them marked and moves them one by one. */
export async function addClosure(closure: Pick<Closure, 'doctorId' | 'from' | 'to' | 'reason'>): Promise<void> {
  const db = await getDb()
  await db.query(
    'INSERT INTO closures (doctor_id, from_date, to_date, reason) VALUES ($1, $2::date, $3::date, $4)',
    [closure.doctorId, closure.from, closure.to, closure.reason],
  )
}

export async function removeClosure(id: string): Promise<void> {
  const db = await getDb()
  await db.query('DELETE FROM closures WHERE id = $1', [id])
}
