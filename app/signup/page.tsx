import { redirect } from 'next/navigation'
import { getCurrentUser, homeFor } from '@/backend/auth/session'
import { SignupScreen } from '@/frontend/screens/signup-screen'

export default async function SignupPage() {
  const user = await getCurrentUser()
  if (user) redirect(homeFor(user.role))
  return <SignupScreen />
}
