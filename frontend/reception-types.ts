// What the reception API returns.
export type ReceptionAppointment = {
  id: string
  patientName: string
  doctorId: string
  doctorName: string
  start: string
  status: 'BOOKED' | 'CANCELLED'
  reason: string | null
}

export type HistoryEntry = {
  id: number
  patientName: string
  doctorName: string
  action: 'BOOK' | 'RESCHEDULE' | 'CANCEL'
  oldStart: string | null
  newStart: string | null
  changedBy: string
}

export type DoctorDay = {
  doctorId: string
  doctorName: string
  speciality: string
  slots: { start: string; state: 'free' | 'booked' | 'past'; patientName: string | null }[]
}

export type WaitingPatient = { id: string; patientName: string; doctorName: string; start: string }
