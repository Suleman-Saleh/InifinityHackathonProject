import { withRole } from '@/backend/auth/session'
import { sendReminders } from '@/backend/whatsapp/reminders'
import { isWhatsAppOn } from '@/backend/whatsapp/twilio'

export const POST = withRole('reception', async () =>
  isWhatsAppOn()
    ? Response.json(await sendReminders())
    : Response.json({ error: 'WhatsApp is not set up.' }, { status: 404 }))
