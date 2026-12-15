// The contract between the chat (Ali) and the booking engine (Suleman).
// Tell each other before changing this file.

export type DoctorId = 'nadia' | 'kashif' | 'amna'

/** start is clinic local time, for example "2026-12-18T11:00". */
export type Slot = { doctorId: DoctorId; start: string }

export type Appointment = {
  id: string
  doctorId: DoctorId
  doctorName: string
  start: string
  status: 'BOOKED' | 'CANCELLED'
}

export type ChangeRequest =
  | { action: 'BOOK'; doctorId: DoctorId; start: string; reason?: string }
  | { action: 'RESCHEDULE'; appointmentId: string; start: string }
  | { action: 'CANCEL'; appointmentId: string }

export type Problem =
  | 'PAST'
  | 'CLINIC_CLOSED'
  | 'HOLIDAY'
  | 'DOCTOR_OFF'
  | 'DOCTOR_LEAVE'
  | 'OUTSIDE_HOURS'
  | 'INVALID_SLOT'
  | 'SLOT_TAKEN'
  | 'SLOT_HELD'
  | 'PATIENT_BUSY'
  | 'NOT_FOUND'
  | 'NO_LONGER_PENDING'

export type Proposal = {
  id: string
  action: ChangeRequest['action']
  doctorName: string
  oldStart: string | null
  newStart: string | null
}

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; problem: Problem; alternatives: Slot[] }

/** A booked time that a patient is waiting for. */
export type WaitEntry = { id: string; doctorId: DoctorId; doctorName: string; start: string }

/** Doctor leave, or a clinic holiday when doctorId is null. Both dates are included. */
export type Closure = {
  id: string; doctorId: DoctorId | null; doctorName: string | null
  from: string; to: string; reason: string | null
}

/** What happened when reception sent WhatsApp reminders. */
export type ReminderResult = { sent: number; failed: number; notConnected: number }
