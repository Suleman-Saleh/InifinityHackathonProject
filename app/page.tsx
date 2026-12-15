import { redirect } from 'next/navigation'
import { getCurrentUser, homeFor } from '@/backend/auth/session'

export default async function Home() {
  const user = await getCurrentUser()
  redirect(user ? homeFor(user.role) : '/login')
}
