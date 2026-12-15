import { clinicNow, clinicToday } from '@/backend/booking/clinic-date'
import { closeOpenProposal } from '@/backend/booking/engine'
import { when } from '@/backend/chat/replies'
import { loadRequest, saveMessage, saveRequest } from '@/backend/chat/store'
import { getDb } from '@/backend/database/db'
import { addDays } from '@/shared/dates'
import type { DoctorId, ReminderResult } from '@/shared/types'
import { reachable, sendToPhone } from './demo-phone'

type Due = { id: string; userId: string; name: string; doctorId: DoctorId; doctorName: string; start: string; phone: string | null }

/** Reminds patients about appointments later today and tomorrow. Safe to run again. */
export async function sendReminders(): Promise<ReminderResult> {
  const db = await getDb()
  const { rows } = await db.query<Due>(
    `SELECT a.id, u.id AS "userId", u.name, d.id AS "doctorId", d.name AS "doctorName", l.phone,
            to_char(a.start_at, 'YYYY-MM-DD"T"HH24:MI') AS start
     FROM appointments a
     JOIN users u ON u.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     LEFT JOIN whatsapp_links l ON l.user_id = u.id AND ${reachable('l.phone')}
     WHERE a.status = 'BOOKED' AND a.start_at > $1::timestamp AND a.start_at < $2::timestamp
       AND NOT EXISTS (SELECT 1 FROM reminders r WHERE r.appointment_id = a.id AND r.start_at = a.start_at)
     ORDER BY a.start_at`,
    [clinicNow(), `${addDays(clinicToday(), 2)}T00:00`],
  )

  const result: ReminderResult = { sent: 0, failed: 0, notConnected: 0 }
  for (const due of rows) {
    if (!due.phone) {
      result.notConnected++
      continue
    }
    // Claim it first, so pressing the button twice cannot send it twice.
    const claim = await db.query(
      `INSERT INTO reminders (appointment_id, start_at) VALUES ($1, $2::timestamp)
       ON CONFLICT DO NOTHING RETURNING appointment_id`,
      [due.id, due.start],
    )
    if (claim.rows.length === 0) continue
    const text = `Reminder from ShifaCare: ${due.name}, you have an appointment with ${due.doctorName} on ${when(due.start)}. Can't come? Reply here to move or cancel it.`
    try {
      await sendToPhone(due.phone, text)
      result.sent++
    } catch (error) {
      console.error('Reminder not sent:', error)
      await db.query('DELETE FROM reminders WHERE appointment_id = $1 AND start_at = $2::timestamp', [due.id, due.start])
      result.failed++
      continue
    }
    // Closes any older card, so a "yes" to the reminder cannot confirm it.
    await closeOpenProposal(due.userId)
    await saveMessage(due.userId, 'assistant', text)
    // So "what is free on Friday?" moves this appointment instead of booking a
    // second one. A request the patient has already started is kept.
    if (!(await loadRequest(due.userId))) {
      await saveRequest(due.userId, {
        goal: 'reschedule', doctorId: due.doctorId, appointmentId: due.id, currentDate: null,
        date: null, time: null, sameTime: false, reason: null, language: 'en',
      })
    }
  }
  return result
}
