import { withRole } from '@/backend/auth/session'
import { listWaiting } from '@/backend/reception/queries'

export const GET = withRole('reception', async () => Response.json({ waiting: await listWaiting() }))
