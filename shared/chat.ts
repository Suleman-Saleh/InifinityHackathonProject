// What the chat screen and the chat API send to each other.
import type { ChangeRequest, DoctorId } from './types'

export type ChatAction =
  | { type: 'message'; text: string }
  | { type: 'pick_slot'; start: string }
  | { type: 'pick_doctor'; doctorId: DoctorId }
  | { type: 'pick_appointment'; appointmentId: string }
  | { type: 'confirm'; proposalId: string }
  | { type: 'decline'; proposalId: string }
  | { type: 'join_waitlist'; doctorId: DoctorId; start: string; appointmentId: string | null }
  | { type: 'take_offer'; waitId: string }
  | { type: 'leave_waitlist'; waitId: string }

/** A button under a message. Pressing it does not use the AI. */
export type ChatOption = { label: string; action: ChatAction }

export type ProposalStatus = 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'REPLACED' | 'FAILED'

export type ProposalCard = {
  proposalId: string
  action: ChangeRequest['action']
  doctorName: string
  oldStart: string | null
  newStart: string | null
  status: ProposalStatus
}

export type ChatMessage = {
  id: number
  sender: 'patient' | 'assistant'
  content: string
  card: ProposalCard | null
  options: ChatOption[] | null
}

/** One line of the streamed reply. */
export type ChatEvent =
  | { type: 'status'; text: string }
  | { type: 'message'; message: ChatMessage }
  | { type: 'appointments_changed' }
  | { type: 'error'; text: string }
