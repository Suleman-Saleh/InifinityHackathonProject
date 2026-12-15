import { withRole } from '@/backend/auth/session'
import { sendReminders } from '@/backend/whatsapp/reminders'

export const POST = withRole('reception', async () => Response.json(await sendReminders()))
