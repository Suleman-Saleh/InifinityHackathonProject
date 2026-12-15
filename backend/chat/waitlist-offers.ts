import { getAvailableSlots } from '@/backend/booking/engine'
import { whoIsWaitingFor } from '@/backend/booking/waitlist'
import { notifyPatient } from '@/backend/whatsapp/notify'
import { dateOf } from '@/shared/dates'
import type { DoctorId } from '@/shared/types'
import { repliesFor } from './replies'

/**
 * Tells everyone waiting that a time is free. It is not held for anyone: the
 * first patient to confirm gets it. Never throws, because the change that
 * freed the time is already saved.
 */
export async function offerFreedTime(doctorId: DoctorId, start: string, freedBy: string): Promise<void> {
  try {
    const free = await getAvailableSlots(doctorId, dateOf(start))
    if (!free.some((slot) => slot.start === start)) return
    const waiting = await whoIsWaitingFor(doctorId, start, freedBy)
    const results = await Promise.allSettled(waiting.map((w) => {
      const r = repliesFor(w.language)
      return notifyPatient(w.patientId, r.waitOffer(w.doctorName, start), [
        { label: r.waitTake, action: { type: 'take_offer', waitId: w.id } },
        { label: r.waitLeave, action: { type: 'leave_waitlist', waitId: w.id } },
      ])
    }))
    for (const result of results) {
      if (result.status === 'rejected') console.error('Waiting list offer not delivered:', result.reason)
    }
  } catch (error) {
    console.error('Waiting list offers failed:', error)
  }
}
