import { withRole } from '@/backend/auth/session'
import { isValidDate } from '@/shared/dates'
import { listAppointments } from '@/backend/reception/queries'

export const GET = withRole('reception', async (_user, request) => {
  const params = new URL(request.url).searchParams
  const date = params.get('date') || undefined
  if (date && !isValidDate(date)) return Response.json({ error: 'That date is not valid.' }, { status: 400 })
  return Response.json({
    appointments: await listAppointments({ doctorId: params.get('doctor') || undefined, date }),
  })
})
