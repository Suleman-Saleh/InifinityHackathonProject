import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/backend/auth/session'
import { clinicToday } from '@/backend/booking/clinic-date'
import { listDoctors } from '@/backend/booking/engine'
import { isWhatsAppOn } from '@/backend/whatsapp/twilio'
import { ReceptionScreen } from '@/frontend/screens/reception-screen'

export default async function ReceptionPage() {
  const user = await getCurrentUser()
  if (user?.role !== 'reception') redirect('/')
  const doctors = (await listDoctors()).map(({ id, name }) => ({ id, name }))
  return <ReceptionScreen name={user.name} clinicDate={clinicToday()} doctors={doctors} whatsApp={isWhatsAppOn()} />
}
