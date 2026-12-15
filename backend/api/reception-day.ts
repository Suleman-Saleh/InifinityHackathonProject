import { withRole } from '@/backend/auth/session'
import { clinicToday } from '@/backend/booking/clinic-date'
import { isValidDate } from '@/shared/dates'
import { getDayBoard } from '@/backend/reception/queries'

export const GET = withRole('reception', async (_user, request) => {
  const date = new URL(request.url).searchParams.get('date') || clinicToday()
  if (!isValidDate(date)) return Response.json({ error: 'That date is not valid.' }, { status: 400 })
  return Response.json({ date, board: await getDayBoard(date) })
})
