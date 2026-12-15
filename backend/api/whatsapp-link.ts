import { withRole } from '@/backend/auth/session'
import { createLinkCode, linkedPhone, unlinkPhone } from '@/backend/whatsapp/links'
import { clinicNumber, isWhatsAppOn } from '@/backend/whatsapp/twilio'

const off = () => Response.json({ error: 'WhatsApp is not set up.' }, { status: 404 })

export const GET = withRole('patient', async (user) =>
  isWhatsAppOn() ? Response.json({ phone: await linkedPhone(user.id) }) : off())

/** Gives the patient a code and a link that opens WhatsApp with it typed in. */
export const POST = withRole('patient', async (user) => {
  if (!isWhatsAppOn()) return off()
  const message = `LINK ${await createLinkCode(user.id)}`
  const chat = `https://wa.me/${clinicNumber().replace(/\D/g, '')}`
  return Response.json({
    message,
    url: `${chat}?text=${encodeURIComponent(message)}`,
    number: clinicNumber(),
    joinMessage: process.env.TWILIO_SANDBOX_JOIN || null, // only for Twilio's free test number
  })
})

export const DELETE = withRole('patient', async (user) => {
  await unlinkPhone(user.id)
  return Response.json({ phone: null })
})
