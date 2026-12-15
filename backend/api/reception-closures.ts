import { z } from 'zod'
import { withRole } from '@/backend/auth/session'
import { addClosure, listClosures, removeClosure } from '@/backend/booking/staff'
import { clinicToday } from '@/backend/booking/clinic-date'
import { isValidDate } from '@/shared/dates'

const date = z.string().refine(isValidDate)
const NewClosure = z.object({
  doctorId: z.enum(['nadia', 'kashif', 'amna']).nullable(), from: date, to: date,
  reason: z.string().trim().max(100).transform((r) => r || null).nullable(),
})

export const GET = withRole('reception', async () => Response.json({ closures: await listClosures() }))

export const POST = withRole('reception', async (_user, request) => {
  const closure = NewClosure.safeParse(await request.json().catch(() => null))
  if (!closure.success) return Response.json({ error: 'Please choose both dates.' }, { status: 400 })
  const { from, to } = closure.data
  if (to < from) return Response.json({ error: 'The last day cannot be before the first day.' }, { status: 400 })
  if (to < clinicToday()) return Response.json({ error: 'These dates have already passed.' }, { status: 400 })
  await addClosure(closure.data)
  return Response.json({ ok: true })
})

export const DELETE = withRole('reception', async (_user, request) => {
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get('id'))
  if (!id.success) return Response.json({ error: 'This entry was not found.' }, { status: 400 })
  await removeClosure(id.data)
  return Response.json({ ok: true })
})
