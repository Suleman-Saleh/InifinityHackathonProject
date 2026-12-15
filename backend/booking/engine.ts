import { clinicNow } from '@/backend/booking/clinic-date'
import { getDb, type Queryable } from '@/backend/database/db'
import { addDays, dateOf, timeOf, toMinutes } from '@/shared/dates'
import type { Appointment, ChangeRequest, DoctorId, Problem, Proposal, Result, Slot } from '@/shared/types'
import { checkRules, HOLD_MINUTES, slotsOn, type Doctor } from '@/backend/booking/rules'

const START = `'YYYY-MM-DD"T"HH24:MI'`
const SEARCH_DAYS = 28

// A patient who is looking at a confirmation card holds that time for a short
// while. It ends by itself, so nobody can block a time by walking away.
const IS_HELD = `status = 'PENDING' AND created_at > now() - interval '${HOLD_MINUTES} minutes'`

/** Thrown inside a transaction to cancel it and report why. */
export class BookingProblem extends Error {
  constructor(readonly problem: Problem) {
    super(problem)
  }
}

// ---------- Reading ----------

export async function listDoctors(q?: Queryable): Promise<Doctor[]> {
  const { rows } = await (q ?? (await getDb())).query<Doctor>(
    `SELECT id, name, speciality, working_days AS "workingDays",
            to_char(opens_at, 'HH24:MI') AS "opensAt", to_char(closes_at, 'HH24:MI') AS "closesAt",
            COALESCE((
              SELECT json_agg(json_build_object('from', c.from_date::text, 'to', c.to_date::text, 'holiday', c.doctor_id IS NULL))
              FROM closures c WHERE c.doctor_id = doctors.id OR c.doctor_id IS NULL
            ), '[]'::json) AS off
     FROM doctors ORDER BY array_position(ARRAY['nadia', 'kashif', 'amna'], id)`,
  )
  return rows
}

export async function getDoctor(id: string, q?: Queryable): Promise<Doctor> {
  const doctor = (await listDoctors(q)).find((d) => d.id === id)
  if (!doctor) throw new BookingProblem('NOT_FOUND')
  return doctor
}

export async function getMyAppointments(patientId: string): Promise<Appointment[]> {
  const db = await getDb()
  const { rows } = await db.query<Appointment>(
    `SELECT a.id, a.doctor_id AS "doctorId", d.name AS "doctorName",
            to_char(a.start_at, ${START}) AS start, a.status
     FROM appointments a JOIN doctors d ON d.id = a.doctor_id
     WHERE a.patient_id = $1 ORDER BY a.start_at`,
    [patientId],
  )
  return rows
}

type Exclude = { patientId?: string; appointmentId?: string }

/** Free slots for one doctor across a range of dates. */
async function freeSlots(doctor: Doctor, from: string, days: number, exclude: Exclude = {}): Promise<Slot[]> {
  const db = await getDb()
  // Busy: the doctor's bookings, this patient's own other bookings, and times
  // that another patient is confirming right now.
  const { rows } = await db.query<{ start: string }>(
    `SELECT to_char(start_at, ${START}) AS start FROM appointments
     WHERE status = 'BOOKED' AND start_at >= $1::timestamp AND start_at < $2::timestamp
       AND (doctor_id = $3 OR (patient_id = $4 AND id IS DISTINCT FROM $5::uuid))
     UNION
     SELECT to_char(new_start, ${START}) FROM proposals
     WHERE ${IS_HELD} AND doctor_id = $3 AND patient_id IS DISTINCT FROM $4
       AND new_start >= $1::timestamp AND new_start < $2::timestamp`,
    [from, addDays(from, days), doctor.id, exclude.patientId ?? null, exclude.appointmentId ?? null],
  )
  const busy = new Set(rows.map((r) => r.start))
  const now = clinicNow()
  const slots: Slot[] = []
  for (let i = 0; i < days; i++) {
    for (const start of slotsOn(doctor, addDays(from, i))) {
      if (start > now && !busy.has(start)) slots.push({ doctorId: doctor.id, start })
    }
  }
  return slots
}

export async function getAvailableSlots(doctorId: DoctorId, date: string, exclude?: Exclude): Promise<Slot[]> {
  return freeSlots(await getDoctor(doctorId), date, 1, exclude)
}

/** Up to four free slots: closest times on the same day, then the next working days. */
export async function findNearestSlots(doctorId: DoctorId, start: string, exclude?: Exclude): Promise<Slot[]> {
  const today = dateOf(clinicNow())
  const date = dateOf(start) < today ? today : dateOf(start)
  const wanted = toMinutes(timeOf(start) || '00:00')
  const distance = (s: Slot) => Math.abs(toMinutes(timeOf(s.start)) - wanted)
  const byCloseness = (a: Slot, b: Slot) => distance(a) - distance(b) || a.start.localeCompare(b.start)

  const all = await freeSlots(await getDoctor(doctorId), date, SEARCH_DAYS, exclude)
  const sameDay = all.filter((s) => dateOf(s.start) === date).sort(byCloseness).slice(0, 3)
  const laterDays = [...new Set(all.map((s) => dateOf(s.start)))].filter((d) => d !== date).slice(0, 2)
  const later = laterDays.flatMap((day) =>
    all.filter((s) => dateOf(s.start) === day).sort(byCloseness).slice(0, 2),
  )
  return [...sameDay, ...later].slice(0, 4).sort((a, b) => a.start.localeCompare(b.start))
}

// ---------- Proposing (never changes an appointment) ----------

export async function findOwnAppointment(q: Queryable, patientId: string, id: string) {
  const { rows } = await q.query<{ doctorId: DoctorId; start: string; status: string }>(
    `SELECT doctor_id AS "doctorId", to_char(start_at, ${START}) AS start, status
     FROM appointments WHERE id = $1 AND patient_id = $2`,
    [id, patientId],
  )
  if (rows[0]?.status !== 'BOOKED' || rows[0].start <= clinicNow()) throw new BookingProblem('NOT_FOUND')
  return rows[0]
}

/** Makes two people asking for the same time go one after the other. */
export const lockSlot = (q: Queryable, doctorId: string, start: string) =>
  q.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [doctorId, start])

/** All checks for one slot: clinic rules, bookings, then other patients' holds. */
export async function checkSlot(q: Queryable, doctor: Doctor, start: string, patientId: string, movingId: string | null) {
  const broken = checkRules(doctor, start, clinicNow())
  if (broken) throw new BookingProblem(broken)
  const { rows } = await q.query<{ doctorId: string }>(
    `SELECT doctor_id AS "doctorId" FROM appointments
     WHERE status = 'BOOKED' AND start_at = $1::timestamp
       AND (doctor_id = $2 OR (patient_id = $3 AND id IS DISTINCT FROM $4::uuid))`,
    [start, doctor.id, patientId, movingId],
  )
  if (rows.some((r) => r.doctorId === doctor.id)) throw new BookingProblem('SLOT_TAKEN')
  if (rows.length > 0) throw new BookingProblem('PATIENT_BUSY')
  const held = await q.query(
    `SELECT id FROM proposals
     WHERE ${IS_HELD} AND doctor_id = $1 AND new_start = $2::timestamp AND patient_id <> $3 LIMIT 1`,
    [doctor.id, start, patientId],
  )
  if (held.rows.length > 0) throw new BookingProblem('SLOT_HELD')
}

export async function proposeChange(patientId: string, request: ChangeRequest): Promise<Result<Proposal>> {
  const db = await getDb()
  let doctorId: DoctorId | null = request.action === 'BOOK' ? request.doctorId : null
  const appointmentId = request.action === 'BOOK' ? null : request.appointmentId
  const newStart = request.action === 'CANCEL' ? null : request.start
  try {
    const data = await db.tx(async (q) => {
      // One proposal at a time per patient, even from two open tabs.
      await q.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [patientId])
      const current = appointmentId ? await findOwnAppointment(q, patientId, appointmentId) : null
      const doctor = await getDoctor(current?.doctorId ?? doctorId!, q)
      doctorId = doctor.id
      if (newStart) {
        // If two patients ask at the same moment, the second waits here and then
        // sees the first one's hold.
        await lockSlot(q, doctor.id, newStart)
        await checkSlot(q, doctor, newStart, patientId, appointmentId)
      }

      await q.query(`UPDATE proposals SET status = 'REPLACED' WHERE patient_id = $1 AND status = 'PENDING'`, [patientId])
      const { rows } = await q.query<{ id: string }>(
        `INSERT INTO proposals (patient_id, action, appointment_id, doctor_id, old_start, new_start, reason)
         VALUES ($1, $2, $3, $4, $5::timestamp, $6::timestamp, $7) RETURNING id`,
        [patientId, request.action, appointmentId, doctor.id, current?.start ?? null, newStart,
         request.action === 'BOOK' ? (request.reason ?? null) : null],
      )
      return {
        id: rows[0].id, action: request.action, doctorName: doctor.name,
        oldStart: current?.start ?? null, newStart,
      }
    })
    return { ok: true, data }
  } catch (error) {
    return explain(error, doctorId, newStart, { patientId, appointmentId: appointmentId ?? undefined })
  }
}

// ---------- Confirming (the only way a patient can change appointments) ----------

type ProposalRow = {
  action: ChangeRequest['action']
  appointmentId: string | null
  doctorId: DoctorId
  oldStart: string | null
  newStart: string | null
  reason: string | null
  status: string
}

export async function confirmProposal(patientId: string, proposalId: string): Promise<Result<Appointment>> {
  const db = await getDb()
  let proposal: ProposalRow | undefined
  try {
    const data = await db.tx(async (q) => {
      // FOR UPDATE makes a second Confirm press wait, then see it is finished.
      const { rows } = await q.query<ProposalRow>(
        `SELECT action, appointment_id AS "appointmentId", doctor_id AS "doctorId",
                to_char(old_start, ${START}) AS "oldStart", to_char(new_start, ${START}) AS "newStart",
                reason, status
         FROM proposals WHERE id = $1 AND patient_id = $2 FOR UPDATE`,
        [proposalId, patientId],
      )
      proposal = rows[0]
      if (proposal?.status !== 'PENDING') throw new BookingProblem('NO_LONGER_PENDING')

      const doctor = await getDoctor(proposal.doctorId, q)
      if (proposal.newStart) {
        await checkSlot(q, doctor, proposal.newStart, patientId, proposal.appointmentId)
      }

      let id = proposal.appointmentId
      if (proposal.action === 'BOOK') {
        const inserted = await q.query<{ id: string }>(
          `INSERT INTO appointments (doctor_id, patient_id, start_at, reason)
           VALUES ($1, $2, $3::timestamp, $4) RETURNING id`,
          [proposal.doctorId, patientId, proposal.newStart, proposal.reason],
        )
        id = inserted.rows[0].id
      } else {
        // old_start must still match, in case the appointment moved meanwhile.
        const updated = await q.query(
          `UPDATE appointments
           SET start_at = COALESCE($4::timestamp, start_at), status = $5
           WHERE id = $1 AND patient_id = $2 AND status = 'BOOKED' AND start_at = $3::timestamp
           RETURNING id`,
          [id, patientId, proposal.oldStart, proposal.newStart,
           proposal.action === 'CANCEL' ? 'CANCELLED' : 'BOOKED'],
        )
        if (updated.rows.length === 0) throw new BookingProblem('NOT_FOUND')
      }

      await q.query(
        `INSERT INTO change_log (appointment_id, action, old_start, new_start, changed_by)
         VALUES ($1, $2, $3::timestamp, $4::timestamp, $5)`,
        [id, proposal.action, proposal.oldStart, proposal.newStart, patientId],
      )
      await q.query(`UPDATE proposals SET status = 'CONFIRMED' WHERE id = $1`, [proposalId])
      return {
        id: id!, doctorId: proposal.doctorId, doctorName: doctor.name,
        start: proposal.newStart ?? proposal.oldStart!,
        status: proposal.action === 'CANCEL' ? ('CANCELLED' as const) : ('BOOKED' as const),
      }
    })
    return { ok: true, data }
  } catch (error) {
    const result = await explain(error, proposal?.doctorId ?? null, proposal?.newStart ?? null, {
      patientId, appointmentId: proposal?.appointmentId ?? undefined,
    })
    await db.query(
      `UPDATE proposals SET status = 'FAILED' WHERE id = $1 AND patient_id = $2 AND status = 'PENDING'`,
      [proposalId, patientId],
    )
    return result
  }
}

export async function declineProposal(patientId: string, proposalId: string): Promise<void> {
  const db = await getDb()
  await db.query(
    `UPDATE proposals SET status = 'DECLINED' WHERE id = $1 AND patient_id = $2 AND status = 'PENDING'`,
    [proposalId, patientId],
  )
}

/** Closes any open card, so a later "yes" cannot confirm an older request. Changes no appointment. */
export async function closeOpenProposal(patientId: string): Promise<void> {
  const db = await getDb()
  await db.query(`UPDATE proposals SET status = 'REPLACED' WHERE patient_id = $1 AND status = 'PENDING'`, [patientId])
}

// ---------- Errors ----------

/** The reason a change failed. Unknown errors are rethrown. */
export function problemOf(error: unknown): Problem {
  if (error instanceof BookingProblem) return error.problem
  const db = error as { code?: string; constraint?: string; message?: string }
  if (db.code !== '23505') throw error
  // The unique index stopped two bookings at the same moment.
  const detail = `${db.constraint ?? ''} ${db.message ?? ''}`
  return detail.includes('one_booking_per_patient_slot') ? 'PATIENT_BUSY' : 'SLOT_TAKEN'
}

/** Turns a failure into a reason and real free alternatives. */
async function explain(
  error: unknown, doctorId: DoctorId | null, start: string | null, exclude: Exclude,
): Promise<{ ok: false; problem: Problem; alternatives: Slot[] }> {
  const problem = problemOf(error)
  const wantsAlternatives = doctorId && start && !['NOT_FOUND', 'NO_LONGER_PENDING'].includes(problem)
  return { ok: false, problem, alternatives: wantsAlternatives ? await findNearestSlots(doctorId, start, exclude) : [] }
}
