import { withRole } from '@/backend/auth/session'
import { getDb } from '@/backend/database/db'
import { resetDemoData } from '@/backend/database/seed'

export const POST = withRole('reception', async () => {
  await resetDemoData(await getDb())
  return Response.json({ ok: true })
})
