import { z } from 'zod'
import { withRole } from '@/backend/auth/session'
import { getAvailableSlots } from '@/backend/booking/engine'
import { isValidDate } from '@/shared/dates'

const Query = z.object({
  doctor: z.enum(['nadia', 'kashif', 'amna']),
  date: z.string().refine(isValidDate),
  patient: z.string().optional(),
  appointment: z.uuid().optional(),
})

/** Free times for one doctor and day, for the reception booking form. */
export const GET = withRole('reception', async (_user, request) => {
  const query = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!query.success) return Response.json({ error: 'Please choose a doctor and a date.' }, { status: 400 })
  const { doctor, date, patient, appointment } = query.data
  const slots = await getAvailableSlots(doctor, date, { patientId: patient, appointmentId: appointment })
  return Response.json({ slots: slots.map((s) => s.start) })
})
