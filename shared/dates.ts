// Plain date helpers. Dates are text ("2026-12-18", "2026-12-18T11:00") in
// clinic local time, so no timezone can ever shift an appointment.

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const toUtc = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00Z`)

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const d = toUtc(date)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(date)
}

export const isValidStart = (start: string) =>
  /T([01]\d|2[0-3]):[0-5]\d$/.test(start) && start.length === 16 && isValidDate(start.slice(0, 10))

export function addDays(date: string, days: number): string {
  const d = toUtc(date)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** 1 = Monday ... 7 = Sunday */
export const weekday = (date: string) => toUtc(date).getUTCDay() || 7
export const weekdayName = (date: string) => DAYS[weekday(date) - 1]

export const dateOf = (start: string) => start.slice(0, 10)
export const timeOf = (start: string) => start.slice(11, 16)

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}
export const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** "Friday 18 December 2026" */
export const longDate = (date: string) =>
  `${weekdayName(date)} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`

/** "Fri 18 Dec" */
export const shortDate = (date: string) =>
  `${weekdayName(date).slice(0, 3)} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3)}`
