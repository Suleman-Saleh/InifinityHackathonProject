import type { DoctorDay } from '@/frontend/reception-types'
import { timeOf } from '@/shared/dates'

const STYLES = {
  booked: 'border-brand bg-brand text-white',
  free: 'border-line bg-surface text-ink',
  past: 'border-line bg-page text-muted',
}

const AWAY = { HOLIDAY: 'Clinic holiday.', DOCTOR_LEAVE: 'On leave.' }

export function DayBoard({ board }: { board: DoctorDay[] }) {
  if (board.every((d) => d.slots.length === 0 && !d.closure)) {
    return <p className="text-sm text-muted">The clinic is closed on this day.</p>
  }
  return (
    <div className="space-y-4">
      {board.map((d) => (
        <div key={d.doctorId}>
          <p className="text-sm font-semibold text-ink">
            {d.doctorName} <span className="font-normal text-muted">{d.speciality}</span>
          </p>
          {d.slots.length === 0 ? (
            <p className="mt-1 text-sm text-muted">{d.closure ? AWAY[d.closure] : 'Not working on this day.'}</p>
          ) : (
            <ul className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {d.slots.map((s) => (
                <li key={s.start} className={`rounded-md border px-2.5 py-1.5 text-sm ${STYLES[s.state]}`}>
                  <span className="block font-semibold tabular-nums">{timeOf(s.start)}</span>
                  <span className="block truncate text-xs">
                    {s.patientName ?? (s.state === 'past' ? 'Past' : 'Free')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  )
}
