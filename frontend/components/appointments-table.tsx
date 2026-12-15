import type { ReceptionAppointment } from '@/frontend/reception-types'
import { StatusBadge } from '@/frontend/components/status-badge'
import { shortDate, timeOf } from '@/shared/dates'

export function AppointmentsTable({ appointments }: { appointments: ReceptionAppointment[] }) {
  if (appointments.length === 0) {
    return <p className="px-4 py-8 text-center text-sm text-muted">No appointments found.</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="border-b border-line bg-page text-muted">
          <tr>
            {['Patient', 'Doctor', 'Date', 'Time', 'Status'].map((h) => (
              <th key={h} scope="col" className="px-4 py-2.5 font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {appointments.map((a) => (
            <tr key={a.id} className={a.status === 'CANCELLED' ? 'text-muted' : 'text-ink'}>
              <td className="px-4 py-3">
                <span className="font-medium">{a.patientName}</span>
                {a.reason && <span className="block text-xs text-muted">{a.reason}</span>}
              </td>
              <td className="px-4 py-3">{a.doctorName}</td>
              <td className="whitespace-nowrap px-4 py-3">{shortDate(a.start)} {a.start.slice(0, 4)}</td>
              <td className="px-4 py-3 tabular-nums">{timeOf(a.start)}</td>
              <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
