import type { ReceptionAppointment } from '@/frontend/reception-types'
import { addDays, dateOf, shortDate, timeOf, weekday, weekdayName } from '@/shared/dates'

/** The Monday of the week that contains this date. */
export const mondayOf = (date: string) => addDays(date, 1 - weekday(date))

const TINTS: Record<string, string> = {
  nadia: 'bg-brand-soft',
  kashif: 'bg-wait-soft',
  amna: 'bg-page',
}

type Props = { monday: string; clinicDate: string; appointments: ReceptionAppointment[] }

/** Booked appointments from Monday to Friday. The clinic is closed at weekends. */
export function WeekCalendar({ monday, clinicDate, appointments }: Props) {
  const booked = appointments.filter((a) => a.status === 'BOOKED')
  return (
    <ol className="grid divide-y divide-line md:grid-cols-5 md:divide-x md:divide-y-0">
      {[0, 1, 2, 3, 4].map((offset) => {
        const date = addDays(monday, offset)
        const today = date === clinicDate
        const list = booked.filter((a) => dateOf(a.start) === date)
        return (
          <li key={date} className="min-w-0 p-3 md:min-h-56">
            <p className={`text-sm ${today ? 'text-brand' : 'text-ink'}`}>
              <span className="font-semibold">{weekdayName(date)}</span>{' '}
              <span className="whitespace-nowrap">{shortDate(date).split(' ').slice(1).join(' ')}</span>
              {today && <span className="font-semibold"> (today)</span>}
            </p>
            {list.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No appointments</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {list.map((a) => (
                  <li key={a.id} className={`rounded-md border border-line px-2.5 py-2 text-sm ${TINTS[a.doctorId] ?? ''}`}>
                    <p className="font-semibold tabular-nums">{timeOf(a.start)}</p>
                    <p className="[overflow-wrap:anywhere]">{a.patientName}</p>
                    <p className="text-xs text-muted">{a.doctorName}</p>
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ol>
  )
}
