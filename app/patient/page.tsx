import { redirect } from 'next/navigation'
import { getCurrentUser, homeFor } from '@/backend/auth/session'
import { clinicToday } from '@/backend/booking/clinic-date'
import { isWhatsAppOn } from '@/backend/whatsapp/twilio'
import { PatientScreen } from '@/frontend/screens/patient-screen'

export default async function Page() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.role !== 'patient') redirect(homeFor(user.role))
  return <PatientScreen patientId={user.id} name={user.name} clinicDate={clinicToday()} whatsApp={isWhatsAppOn()} />
}
