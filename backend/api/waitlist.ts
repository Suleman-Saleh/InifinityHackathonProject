import { z } from 'zod'
import { withRole } from '@/backend/auth/session'
import { leaveWaitlist } from '@/backend/booking/waitlist'

export const DELETE = withRole('patient', async (user, request) => {
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get('id'))
  if (!id.success) return Response.json({ error: 'This waiting list entry was not found.' }, { status: 400 })
  await leaveWaitlist(user.id, id.data)
  return Response.json({ ok: true })
})
