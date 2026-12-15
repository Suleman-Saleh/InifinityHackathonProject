import { redirect } from 'next/navigation'
import { getCurrentUser, homeFor } from '@/backend/auth/session'
import { clinicToday } from '@/backend/booking/clinic-date'
import { LoginScreen } from '@/frontend/screens/login-screen'

export default async function LoginPage() {
  const user = await getCurrentUser()
  if (user) redirect(homeFor(user.role))
  return <LoginScreen clinicDate={clinicToday()} />
}
