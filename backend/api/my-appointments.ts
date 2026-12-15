import { withRole } from '@/backend/auth/session'
import { getMyAppointments } from '@/backend/booking/engine'
import { getMyWaiting } from '@/backend/booking/waitlist'
import type { WaitEntry } from '@/shared/types'

export const GET = withRole('patient', async (user) => {
  const [appointments, entries] = await Promise.all([getMyAppointments(user.id), getMyWaiting(user.id)])
  const waiting: WaitEntry[] = entries.map(({ id, doctorId, doctorName, start }) => ({ id, doctorId, doctorName, start }))
  // patientId lets the screen notice that another account has logged in.
  return Response.json({ patientId: user.id, appointments, waiting })
})
