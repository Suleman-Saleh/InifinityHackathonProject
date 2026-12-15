import { withRole } from '@/backend/auth/session'
import { isDemoPhoneOn } from '@/backend/whatsapp/demo-phone'
import { createLinkCode, linkedPhone, unlinkPhone } from '@/backend/whatsapp/links'
import { clinicNumber } from '@/backend/whatsapp/twilio'

export const GET = withRole('patient', async (user) =>
  Response.json({ phone: await linkedPhone(user.id), demo: isDemoPhoneOn() }))

/** Gives the patient a code and a link that opens WhatsApp with it typed in. */
export const POST = withRole('patient', async (user) => {
  const message = `LINK ${await createLinkCode(user.id)}`
  if (isDemoPhoneOn()) return Response.json({ message, url: null, number: null, joinMessage: null })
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
