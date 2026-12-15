import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { withRole } from '@/backend/auth/session'
import { demoPhone, isDemoPhoneOn, loadDemoPhone, saveOnDemoPhone } from '@/backend/whatsapp/demo-phone'
import { handleWhatsApp } from '@/backend/whatsapp/handler'

const Body = z.object({ text: z.string().trim().min(1).max(500) })

const off = () => Response.json({ error: 'The demo phone is not available.' }, { status: 404 })
const messages = async (userId: string) => Response.json({ messages: await loadDemoPhone(userId) })

export const GET = withRole('patient', async (user) => (isDemoPhoneOn() ? messages(user.id) : off()))

/** Sends one message from the patient's own demo phone and waits for the answer. */
export const POST = withRole('patient', async (user, request) => {
  if (!isDemoPhoneOn()) return off()
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'Type a message of up to 500 characters.' }, { status: 400 })
  const phone = demoPhone(user.id)
  await saveOnDemoPhone(phone, true, body.data.text)
  await handleWhatsApp({ id: randomUUID(), phone, text: body.data.text })
  return messages(user.id)
})
