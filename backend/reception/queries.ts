import { listDoctors } from '@/backend/booking/engine'
import { closureOn, slotsOn } from '@/backend/booking/rules'
import { clinicNow } from '@/backend/booking/clinic-date'
import { getDb } from '@/backend/database/db'
import { dateOf } from '@/shared/dates'

const START = `'YYYY-MM-DD"T"HH24:MI'`

export type ReceptionAppointment = {
  id: string; patientName: string; doctorId: string; doctorName: string
  start: string; status: 'BOOKED' | 'CANCELLED'; reason: string | null
  patientId: string; phone: string | null
  /** Still ahead, so reception can move or cancel it. */
  canChange: boolean
  /** Booked on a day of leave or a holiday. */
  needsNewTime: boolean
}
export type HistoryEntry = {
  id: number; patientName: string; doctorName: string; action: 'BOOK' | 'RESCHEDULE' | 'CANCEL'
  oldStart: string | null; newStart: string | null; changedBy: string
}
export type WaitingPatient = { id: string; patientName: string; doctorName: string; start: string }
export type DayBoard = {
  doctorId: string; doctorName: string; speciality: string
  closure: 'HOLIDAY' | 'DOCTOR_LEAVE' | null
  slots: { start: string; state: 'free' | 'booked' | 'past'; patientName: string | null }[]
}[]

export async function listAppointments(filter: { doctorId?: string; date?: string } = {}) {
  const db = await getDb()
  const { rows } = await db.query<ReceptionAppointment>(
    `SELECT a.id, u.name AS "patientName", a.doctor_id AS "doctorId", d.name AS "doctorName",
            to_char(a.start_at, ${START}) AS start, a.status, a.reason,
            a.patient_id AS "patientId", w.phone,
            (a.status = 'BOOKED' AND a.start_at > $3::timestamp) AS "canChange",
            (a.status = 'BOOKED' AND a.start_at > $3::timestamp AND EXISTS (
              SELECT 1 FROM closures c WHERE (c.doctor_id = a.doctor_id OR c.doctor_id IS NULL)
                AND a.start_at::date BETWEEN c.from_date AND c.to_date)) AS "needsNewTime"
     FROM appointments a
     LEFT JOIN walk_ins w ON w.user_id = a.patient_id
     JOIN users u ON u.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     WHERE ($1::text IS NULL OR a.doctor_id = $1) AND ($2::date IS NULL OR a.start_at::date = $2::date)
     ORDER BY a.start_at, d.name, a.created_at`,
    [filter.doctorId ?? null, filter.date ?? null, clinicNow()],
  )
  return rows
}

export async function listHistory() {
  const db = await getDb()
  const { rows } = await db.query<HistoryEntry>(
    `SELECT c.id::int AS id, p.name AS "patientName", d.name AS "doctorName", c.action,
            to_char(c.old_start, ${START}) AS "oldStart", to_char(c.new_start, ${START}) AS "newStart",
            b.role AS "changedBy"
     FROM change_log c
     JOIN appointments a ON a.id = c.appointment_id
     JOIN users p ON p.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     JOIN users b ON b.id = c.changed_by
     ORDER BY c.id DESC LIMIT 50`,
  )
  return rows
}

export async function listWaiting() {
  const db = await getDb()
  const { rows } = await db.query<WaitingPatient>(
    `SELECT w.id, u.name AS "patientName", d.name AS "doctorName", to_char(w.start_at, ${START}) AS start
     FROM waitlist w
     JOIN users u ON u.id = w.patient_id
     JOIN doctors d ON d.id = w.doctor_id
     WHERE w.start_at > $1::timestamp ORDER BY w.start_at, w.created_at`,
    [clinicNow()],
  )
  return rows
}

export async function getDayBoard(date: string): Promise<DayBoard> {
  const [doctors, appointments] = await Promise.all([listDoctors(), listAppointments({ date })])
  const booked = new Map(
    appointments.filter((a) => a.status === 'BOOKED').map((a) => [`${a.doctorId} ${a.start}`, a.patientName]),
  )
  return doctors.map((d) => ({
    doctorId: d.id, doctorName: d.name, speciality: d.speciality, closure: closureOn(d, dateOf(date)),
    slots: slotsOn(d, dateOf(date)).map((start) => {
      const patientName = booked.get(`${d.id} ${start}`) ?? null
      return { start, patientName, state: patientName ? 'booked' : start <= clinicNow() ? 'past' : 'free' }
    }),
  }))
}
