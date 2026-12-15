import { clinicNow } from '@/backend/booking/clinic-date'
import { getDb } from '@/backend/database/db'
import type { Language } from '@/backend/ai/understanding'
import type { DoctorId, WaitEntry } from '@/shared/types'

// Patients who want a time that is already booked. Being on the list books
// nothing: when the time becomes free, the patient still has to confirm it.

export type Waiting = WaitEntry & {
  patientId: string
  /** The appointment to move, or null to book a new one. */
  appointmentId: string | null
  reason: string | null
  language: Language
}

const COLUMNS = `w.id, w.patient_id AS "patientId", w.doctor_id AS "doctorId", d.name AS "doctorName",
  to_char(w.start_at, 'YYYY-MM-DD"T"HH24:MI') AS start,
  w.appointment_id AS "appointmentId", w.reason, w.language`

export async function joinWaitlist(entry: Omit<Waiting, 'id' | 'doctorName'>): Promise<void> {
  const db = await getDb()
  await db.query(
    `INSERT INTO waitlist (patient_id, doctor_id, start_at, appointment_id, reason, language)
     VALUES ($1, $2, $3::timestamp, $4, $5, $6)
     ON CONFLICT (patient_id, doctor_id, start_at)
     DO UPDATE SET appointment_id = EXCLUDED.appointment_id, reason = EXCLUDED.reason, language = EXCLUDED.language`,
    [entry.patientId, entry.doctorId, entry.start, entry.appointmentId, entry.reason, entry.language],
  )
}

/** The patient's own entries. Times that have passed are left out. */
export async function getMyWaiting(patientId: string): Promise<Waiting[]> {
  const db = await getDb()
  const { rows } = await db.query<Waiting>(
    `SELECT ${COLUMNS} FROM waitlist w JOIN doctors d ON d.id = w.doctor_id
     WHERE w.patient_id = $1 AND w.start_at > $2::timestamp ORDER BY w.start_at`,
    [patientId, clinicNow()],
  )
  return rows
}

/** Everyone waiting for one time, except the patient who just gave it up. */
export async function whoIsWaitingFor(doctorId: DoctorId, start: string, exceptPatientId: string): Promise<Waiting[]> {
  const db = await getDb()
  const { rows } = await db.query<Waiting>(
    `SELECT ${COLUMNS} FROM waitlist w JOIN doctors d ON d.id = w.doctor_id
     WHERE w.doctor_id = $1 AND w.start_at = $2::timestamp AND w.patient_id <> $3 ORDER BY w.created_at`,
    [doctorId, start, exceptPatientId],
  )
  return rows
}

export async function leaveWaitlist(patientId: string, id: string): Promise<void> {
  const db = await getDb()
  await db.query('DELETE FROM waitlist WHERE id = $1 AND patient_id = $2', [id, patientId])
}

/** Once the patient has the time, there is nothing left to wait for. */
export async function stopWaitingFor(patientId: string, doctorId: DoctorId, start: string): Promise<void> {
  const db = await getDb()
  await db.query(
    'DELETE FROM waitlist WHERE patient_id = $1 AND doctor_id = $2 AND start_at = $3::timestamp',
    [patientId, doctorId, start],
  )
}
