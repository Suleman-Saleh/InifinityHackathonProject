import { withRole } from '@/backend/auth/session'
import { listHistory } from '@/backend/reception/queries'

export const GET = withRole('reception', async () => Response.json({ history: await listHistory() }))
