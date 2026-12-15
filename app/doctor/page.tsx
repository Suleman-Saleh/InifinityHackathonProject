import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/backend/auth/session'
import { clinicToday } from '@/backend/booking/clinic-date'
import { listAppointments } from '@/backend/reception/queries'
import { AppHeader } from '@/frontend/components/app-header'
import { AppointmentsTable } from '@/frontend/components/appointments-table'

/** Read-only: a doctor sees only their own appointments. */
export default async function DoctorPage() {
  const user = await getCurrentUser()
  if (user?.role !== 'doctor' || !user.doctorId) redirect('/')
  const appointments = await listAppointments({ doctorId: user.doctorId })
  return (
    <div className="min-h-dvh bg-page text-ink">
      <AppHeader name={user.name} clinicDate={clinicToday()} />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <h1 className="mb-4 text-2xl font-bold">My schedule</h1>
        <div className="rounded-xl border border-line bg-surface">
          <AppointmentsTable appointments={appointments} />
        </div>
      </main>
    </div>
  )
}
