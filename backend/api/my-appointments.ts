import { withRole } from '@/backend/auth/session'
import { getMyAppointments } from '@/backend/booking/engine'

export const GET = withRole('patient', async (user) =>
  // patientId lets the screen notice that another account has logged in.
  Response.json({ patientId: user.id, appointments: await getMyAppointments(user.id) }),
)
