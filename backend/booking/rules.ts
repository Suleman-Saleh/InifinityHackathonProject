import { dateOf, isValidStart, timeOf, toMinutes, toTime, weekday } from '@/shared/dates'
import type { DoctorId, Problem } from '@/shared/types'

export const SLOT_MINUTES = 30

/** How long an open confirmation card keeps its time away from other patients. */
export const HOLD_MINUTES = 2

export type Doctor = {
  id: DoctorId
  name: string
  speciality: string
  workingDays: number[]
  opensAt: string
  closesAt: string
  /** Leave and clinic holidays. Both dates are included. */
  off: { from: string; to: string; holiday: boolean }[]
}

export const isWeekend = (date: string) => weekday(date) >= 6

/** Why the doctor is away on this date, or null. A clinic holiday comes first. */
export function closureOn(doctor: Doctor, date: string): 'HOLIDAY' | 'DOCTOR_LEAVE' | null {
  const days = doctor.off.filter((c) => c.from <= date && date <= c.to)
  if (days.length === 0) return null
  return days.some((c) => c.holiday) ? 'HOLIDAY' : 'DOCTOR_LEAVE'
}

/** Every slot the doctor works on this date, booked or not. */
export function slotsOn(doctor: Doctor, date: string): string[] {
  if (isWeekend(date) || !doctor.workingDays.includes(weekday(date)) || closureOn(doctor, date)) return []
  const slots: string[] = []
  const lastSlot = toMinutes(doctor.closesAt) - SLOT_MINUTES
  for (let m = toMinutes(doctor.opensAt); m <= lastSlot; m += SLOT_MINUTES) {
    slots.push(`${date}T${toTime(m)}`)
  }
  return slots
}

/** Checks the clinic rules. Whether the slot is free is checked in the database. */
export function checkRules(doctor: Doctor, start: string, now: string): Problem | null {
  if (!isValidStart(start)) return 'INVALID_SLOT'
  if (start <= now) return 'PAST'
  const date = dateOf(start)
  if (isWeekend(date)) return 'CLINIC_CLOSED'
  if (!doctor.workingDays.includes(weekday(date))) return 'DOCTOR_OFF'
  const closure = closureOn(doctor, date)
  if (closure) return closure
  const minutes = toMinutes(timeOf(start))
  if (minutes < toMinutes(doctor.opensAt) || minutes > toMinutes(doctor.closesAt) - SLOT_MINUTES) {
    return 'OUTSIDE_HOURS'
  }
  if (minutes % SLOT_MINUTES !== 0) return 'INVALID_SLOT'
  return null
}
