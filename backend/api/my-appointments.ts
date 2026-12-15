import { withRole } from '@/backend/auth/session'
import { getMyAppointments } from '@/backend/booking/engine'

export const GET = withRole('patient', async (user) =>
  Response.json({ appointments: await getMyAppointments(user.id) }),
)
