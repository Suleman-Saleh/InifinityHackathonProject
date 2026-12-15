import { getDb } from '@/backend/database/db'
import { isWhatsAppOn, sendWhatsApp } from './twilio'

// A phone drawn on the website, so WhatsApp can be tried before a Twilio
// account is set up. Only the delivery is replaced: codes, the assistant and
// the booking rules are the same. It disappears when Twilio is set up.

const PREFIX = 'demo:'

export type PhoneMessage = { id: string; mine: boolean; text: string }

export const isDemoPhoneOn = () => !isWhatsAppOn()
/** Each account has its own demo phone. */
export const demoPhone = (userId: string) => PREFIX + userId
export const isDemoPhone = (phone: string) => phone.startsWith(PREFIX)

/** SQL that keeps only the phones that can be reached right now. */
export const reachable = (column: string) => `${column} ${isDemoPhoneOn() ? '' : 'NOT '}LIKE '${PREFIX}%'`

/** Sends a message through Twilio, or to the demo phone. */
export const sendToPhone = (phone: string, text: string) =>
  isDemoPhone(phone) ? saveOnDemoPhone(phone, false, text) : sendWhatsApp(phone, text)

export async function saveOnDemoPhone(phone: string, mine: boolean, text: string): Promise<void> {
  const db = await getDb()
  await db.query('INSERT INTO demo_phone_messages (phone, mine, content) VALUES ($1, $2, $3)', [phone, mine, text])
}

export async function loadDemoPhone(userId: string): Promise<PhoneMessage[]> {
  const db = await getDb()
  const { rows } = await db.query<PhoneMessage>(
    `SELECT id::text AS id, mine, content AS text FROM demo_phone_messages WHERE phone = $1 ORDER BY demo_phone_messages.id DESC LIMIT 40`,
    [demoPhone(userId)],
  )
  return rows.reverse()
}
