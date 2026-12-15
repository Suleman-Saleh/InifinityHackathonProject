import { withRole } from '@/backend/auth/session'
import { listPatients } from '@/backend/booking/staff'

export const GET = withRole('reception', async () => Response.json({ patients: await listPatients() }))
