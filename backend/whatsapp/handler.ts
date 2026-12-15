import { isEmergency } from '@/backend/ai/emergency'
import { detectLanguage } from '@/backend/ai/local-parser'
import { handleChat } from '@/backend/chat/handler'
import { repliesFor } from '@/backend/chat/replies'
import { loadMessages, loadPending } from '@/backend/chat/store'
import { getDb } from '@/backend/database/db'
import type { ChatAction, ChatOption } from '@/shared/chat'
import { withNumbers } from './notify'
import { findPatient, linkPhone, readLinkCode } from './links'
import { sendToPhone } from './demo-phone'
import { website } from './twilio'

// WhatsApp uses the same assistant as the website. Only the buttons differ:
// choices become a numbered list, and Confirm becomes "reply YES".

export type Incoming = { id: string; phone: string; text: string }

const MAX_LENGTH = 500

/** Answers one WhatsApp message. Never throws, because nobody is waiting for the result. */
export async function handleWhatsApp(message: Incoming): Promise<void> {
  try {
    if (!(await isNew(message.id))) return
    let reply: string
    try {
      reply = await answer(message.phone, message.text.trim())
    } catch (error) {
      console.error('WhatsApp chat error:', error)
      reply = 'Something went wrong. Please ask "What are my appointments?" before trying again.'
    }
    await sendToPhone(message.phone, reply)
  } catch (error) {
    console.error('WhatsApp reply not sent:', error)
  }
}

async function isNew(id: string): Promise<boolean> {
  const db = await getDb()
  const { rows } = await db.query('INSERT INTO whatsapp_received (id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id', [id])
  return rows.length > 0
}

async function answer(phone: string, text: string): Promise<string> {
  const code = readLinkCode(text)
  if (code) {
    const name = await linkPhone(phone, code)
    return name
      ? `Connected. Hello ${name}, you can now book, move or cancel appointments here. What do you need?`
      : `This code is wrong or has expired. Get a new one at ${website()}`
  }

  const userId = await findPatient(phone)
  if (!userId) {
    // Safety advice must never wait for a login.
    if (isEmergency(text)) return repliesFor(detectLanguage(text)).emergency
    return `Welcome to ShifaCare Family Clinic. To use WhatsApp, log in at ${website()} and press "Connect WhatsApp".`
  }
  if (!text) return 'Sorry, I can only read text messages. Please type your request.'
  if (text.length > MAX_LENGTH) return `Please send a shorter message, up to ${MAX_LENGTH} characters.`

  const parts: string[] = []
  let options: ChatOption[] = []
  for await (const event of handleChat(userId, await toAction(userId, text))) {
    if (event.type === 'error') parts.push(event.text)
    if (event.type !== 'message') continue
    parts.push(event.message.content)
    options = event.message.options ?? []
  }
  if (options.length > 0) return withNumbers(parts.join('\n\n'), options)
  if (await loadPending(userId)) {
    parts.push('Reply *YES* to confirm or *NO* to leave it.')
  }
  return parts.join('\n\n')
}

/** "2" picks the second choice in the last message. Anything else is normal text. */
async function toAction(userId: string, text: string): Promise<ChatAction> {
  const [last] = await loadMessages(userId, 1)
  const chosen = /^\d{1,2}$/.test(text) && last?.sender === 'assistant' ? last.options?.[Number(text) - 1] : undefined
  return chosen?.action ?? { type: 'message', text }
}
