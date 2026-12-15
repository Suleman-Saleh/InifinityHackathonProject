// What the reception API returns.
export type ReceptionAppointment = {
  id: string
  patientName: string
  doctorId: string
  doctorName: string
  start: string
  status: 'BOOKED' | 'CANCELLED'
  reason: string | null
  patientId: string
  phone: string | null
  canChange: boolean
  needsNewTime: boolean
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
  closure: 'HOLIDAY' | 'DOCTOR_LEAVE' | null
  slots: { start: string; state: 'free' | 'booked' | 'past'; patientName: string | null }[]
}

export type WaitingPatient = { id: string; patientName: string; doctorName: string; start: string }

export type StaffPatient = { id: string; name: string; phone: string | null }
