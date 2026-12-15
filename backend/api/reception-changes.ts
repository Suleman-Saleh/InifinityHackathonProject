import { z } from 'zod'
import { withRole } from '@/backend/auth/session'
import { changeAsStaff, isWalkIn, type StaffResult } from '@/backend/booking/staff'
import { when } from '@/backend/chat/replies'
import { offerFreedTime } from '@/backend/chat/waitlist-offers'
import { notifyPatient } from '@/backend/whatsapp/notify'
import { isValidStart } from '@/shared/dates'
import type { Problem } from '@/shared/types'

const doctorId = z.enum(['nadia', 'kashif', 'amna'])
const start = z.string().refine(isValidStart)
const reason = z.string().trim().max(200).optional()

const Change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('book'), patientId: z.string().min(1).max(60), doctorId, start, reason }),
  z.object({
    action: z.literal('book_walk_in'), name: z.string().trim().min(2).max(80),
    phone: z.string().trim().regex(/^\+?[\d\s-]{7,20}$/).optional(), doctorId, start, reason,
  }),
  z.object({ action: z.literal('move'), appointmentId: z.uuid(), start }),
  z.object({ action: z.literal('cancel'), appointmentId: z.uuid() }),
])

const PROBLEMS: Record<Problem, string> = {
  PAST: 'That time has already passed.',
  CLINIC_CLOSED: 'The clinic is closed on Saturdays and Sundays.',
  HOLIDAY: 'The clinic is closed for a holiday on that day.',
  DOCTOR_LEAVE: 'The doctor is on leave on that day.',
  DOCTOR_OFF: 'The doctor does not work on that day.',
  OUTSIDE_HOURS: "That time is outside the doctor's hours.",
  INVALID_SLOT: 'Appointments start on the hour or half hour.',
  SLOT_TAKEN: 'That time has just been booked. Please choose another.',
  SLOT_HELD: 'A patient is confirming that time right now. Try again in 2 minutes or choose another.',
  PATIENT_BUSY: 'This patient already has another appointment at that time.',
  NOT_FOUND: 'That patient or upcoming appointment was not found. It may have just changed.',
  NO_LONGER_PENDING: 'That appointment has just changed. Please check it and try again.',
}

function messageFor(r: Extract<StaffResult, { ok: true }>): string {
  if (!r.newStart) return `Reception has cancelled your appointment with ${r.doctorName} on ${when(r.oldStart!)}.`
  if (!r.oldStart) return `Reception has booked you an appointment with ${r.doctorName} on ${when(r.newStart)}.`
  return `Reception has moved your appointment with ${r.doctorName} from ${when(r.oldStart)} to ${when(r.newStart)}.`
}

/** Reception books, moves or cancels an appointment for a patient. */
export const POST = withRole('reception', async (user, request) => {
  const change = Change.safeParse(await request.json().catch(() => null))
  if (!change.success) {
    return Response.json({ error: 'Please check the name, phone number, doctor and time.' }, { status: 400 })
  }
  const result = await changeAsStaff(user.id, change.data)
  if (!result.ok) return Response.json({ error: PROBLEMS[result.problem] }, { status: 409 })

  // The change is saved. A failed message must not look like a failed change.
  if (!isWalkIn(result.patientId)) {
    await notifyPatient(result.patientId, messageFor(result)).catch((error) =>
      console.error('Patient not told about a reception change:', error))
  }
  if (result.oldStart) await offerFreedTime(result.doctorId, result.oldStart, result.patientId)
  return Response.json({ ok: true })
})
