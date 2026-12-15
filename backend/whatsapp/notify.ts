import { saveMessage } from '@/backend/chat/store'
import { getDb } from '@/backend/database/db'
import type { ChatOption } from '@/shared/chat'
import { isWhatsAppOn, sendWhatsApp } from './twilio'

/** WhatsApp has no buttons here, so choices become a numbered list. */
export const withNumbers = (text: string, options: ChatOption[]) =>
  options.length === 0 ? text : `${text}\n\nReply with a number:\n${options.map((o, i) => `${i + 1}. ${o.label}`).join('\n')}`

/** Puts a message in the patient's chat, and on WhatsApp if it is connected. */
export async function notifyPatient(userId: string, text: string, options: ChatOption[] = []): Promise<void> {
  await saveMessage(userId, 'assistant', text, { options })
  if (!isWhatsAppOn()) return
  const db = await getDb()
  const { rows } = await db.query<{ phone: string }>('SELECT phone FROM whatsapp_links WHERE user_id = $1', [userId])
  if (rows[0]) await sendWhatsApp(rows[0].phone, withNumbers(text, options))
}
