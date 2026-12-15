import { endSession } from '@/backend/auth/session'

export async function POST() {
  await endSession()
  return Response.json({ ok: true })
}
