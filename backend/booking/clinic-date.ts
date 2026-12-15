import { isValidDate } from '@/shared/dates'

// The only file that decides what "today" is. Never use new Date() for this:
// the server runs in UTC and on the real date.

export function clinicToday(): string {
  const today = process.env.CLINIC_TODAY || '2026-12-15'
  if (!isValidDate(today)) throw new Error('CLINIC_TODAY must look like 2026-12-15')
  return today
}

/** The challenge pack fixes the clinic time at 09:00, Asia/Karachi. */
export const clinicNow = () => `${clinicToday()}T09:00`
