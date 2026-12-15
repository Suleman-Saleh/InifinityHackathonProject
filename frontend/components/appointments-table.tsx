import type { ReceptionAppointment } from '@/frontend/reception-types'
import { StatusBadge } from '@/frontend/components/status-badge'
import { shortDate, timeOf } from '@/shared/dates'

type Props = {
  appointments: ReceptionAppointment[]
  /** Reception only. Without these, the table is read-only. */
  onMove?: (appointment: ReceptionAppointment) => void
  onCancel?: (appointment: ReceptionAppointment) => void
}

export function AppointmentsTable({ appointments, onMove, onCancel }: Props) {
  const canEdit = Boolean(onMove && onCancel)
  if (appointments.length === 0) {
    return <p className="px-4 py-8 text-center text-sm text-muted">No appointments found.</p>
  }
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="border-b border-line bg-page text-muted">
          <tr>
            {['Patient', 'Doctor', 'Date', 'Time', 'Status'].map((h) => (
              <th key={h} scope="col" className="px-4 py-2.5 font-semibold">{h}</th>
            ))}
            {canEdit && <th scope="col" className="px-4 py-2.5"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {appointments.map((a) => (
            <tr key={a.id} className={a.status === 'CANCELLED' ? 'text-muted' : 'text-ink'}>
              <td className="px-4 py-3">
                <span className="font-medium">{a.patientName}</span>
                {a.phone && <span className="block text-xs text-muted">{a.phone}</span>}
                {a.reason && <span className="block text-xs text-muted">{a.reason}</span>}
              </td>
              <td className="px-4 py-3">{a.doctorName}</td>
              <td className="whitespace-nowrap px-4 py-3">{shortDate(a.start)} {a.start.slice(0, 4)}</td>
              <td className="px-4 py-3 tabular-nums">{timeOf(a.start)}</td>
              <td className="px-4 py-3"><StatusBadge status={a.status} />
                {a.needsNewTime && <span className="mt-1 block text-xs font-semibold text-wait">Away that day: needs a new time</span>}
              </td>
              {canEdit && (
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {a.canChange && (
                    <>
                      <button
                        type="button" onClick={() => onMove!(a)} aria-label={`Move ${a.patientName}'s appointment`}
                        className="rounded-md px-2 py-1 font-semibold text-brand hover:bg-brand-soft"
                      >
                        Move
                      </button>
                      <button
                        type="button" onClick={() => onCancel!(a)} aria-label={`Cancel ${a.patientName}'s appointment`}
                        className="rounded-md px-2 py-1 font-semibold text-danger hover:bg-danger-soft"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
