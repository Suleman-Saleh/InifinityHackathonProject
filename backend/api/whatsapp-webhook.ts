import { after } from 'next/server'
import { handleWhatsApp } from '@/backend/whatsapp/handler'
import { isFromTwilio, isWhatsAppOn } from '@/backend/whatsapp/twilio'

/** Twilio calls this for every WhatsApp message a patient sends. */
export async function POST(request: Request) {
  if (!isWhatsAppOn()) return new Response('Not found', { status: 404 })
  const params = new URLSearchParams(await request.text())
  if (!isFromTwilio(request.headers.get('x-twilio-signature'), params)) {
    return new Response('Forbidden', { status: 403 })
  }
  const id = params.get('MessageSid')
  const phone = params.get('From')?.replace(/^whatsapp:/, '')
  if (!id || !phone) return new Response('Bad request', { status: 400 })

  // Twilio waits 15 seconds at most, and the AI can take longer. So accept the
  // message now and send the answer as a separate message.
  after(() => handleWhatsApp({ id, phone, text: params.get('Body') ?? '' }))
  return new Response('<Response/>', { headers: { 'Content-Type': 'text/xml' } })
}
