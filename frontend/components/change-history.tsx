import type { HistoryEntry } from '@/frontend/reception-types'
import { shortDate, timeOf } from '@/shared/dates'

const when = (start: string | null) => (start ? `${shortDate(start)} ${timeOf(start)}` : '')

function describe(entry: HistoryEntry): string {
  if (entry.action === 'RESCHEDULE') {
    return `Rescheduled from ${when(entry.oldStart)} to ${when(entry.newStart)} by ${entry.changedBy}`
  }
  if (entry.action === 'CANCEL') return `Cancelled ${when(entry.oldStart)} by ${entry.changedBy}`
  return `Booked ${when(entry.newStart)} by ${entry.changedBy}`
}

export function ChangeHistory({ history }: { history: HistoryEntry[] }) {
  if (history.length === 0) {
    return <p className="text-sm text-muted">No changes yet. New bookings, moves and cancellations appear here.</p>
  }
  return (
    <ol className="max-h-96 divide-y divide-line overflow-y-auto">
      {history.map((entry) => (
        <li key={entry.id} className="py-2.5 text-sm">
          <p className="font-medium text-ink">{describe(entry)}</p>
          <p className="text-muted">{entry.patientName} with {entry.doctorName}</p>
        </li>
      ))}
    </ol>
  )
}
