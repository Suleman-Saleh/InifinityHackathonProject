import type { WaitingPatient } from '@/frontend/reception-types'
import { shortDate, timeOf } from '@/shared/dates'

export function WaitingList({ waiting }: { waiting: WaitingPatient[] }) {
  if (waiting.length === 0) {
    return <p className="text-sm text-muted">Nobody is waiting. Patients can join when the time they want is booked.</p>
  }
  return (
    <ol className="max-h-72 divide-y divide-line overflow-y-auto">
      {waiting.map((w) => (
        <li key={w.id} className="py-2.5 text-sm">
          <p className="font-medium text-ink">{w.patientName}</p>
          <p className="text-muted">{w.doctorName}, {shortDate(w.start)} {timeOf(w.start)}</p>
        </li>
      ))}
    </ol>
  )
}
