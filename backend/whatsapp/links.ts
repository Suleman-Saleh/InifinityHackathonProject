import { randomInt } from 'node:crypto'
import { getDb } from '@/backend/database/db'
import { isDemoPhone, reachable } from './demo-phone'

// Connects a WhatsApp number to a patient. The patient must be logged in to
// get a code, and must send it from the phone, so both are proven.

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O or 1/I/L, which look alike
const CODE = /^\s*link\s+([a-z0-9]{8})\s*$/i

/** Creates a code that works once, for 10 minutes. */
export async function createLinkCode(userId: string): Promise<string> {
  const code = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
  const db = await getDb()
  await db.query(
    `INSERT INTO whatsapp_codes (user_id, code, expires_at) VALUES ($1, $2, now() + interval '10 minutes')
     ON CONFLICT (user_id) DO UPDATE SET code = EXCLUDED.code, expires_at = EXCLUDED.expires_at`,
    [userId, code],
  )
  return code
}

/** The code in "LINK ABCD2345", or null for any other message. */
export const readLinkCode = (text: string) => CODE.exec(text)?.[1].toUpperCase() ?? null

/** Uses up the code. Returns the patient's name, or null if it is wrong or too old. */
export async function linkPhone(phone: string, code: string): Promise<string | null> {
  const db = await getDb()
  return db.tx(async (q) => {
    const { rows } = await q.query<{ userId: string; name: string }>(
      `DELETE FROM whatsapp_codes c USING users u
       WHERE u.id = c.user_id AND c.code = $1 AND c.expires_at > now()
       RETURNING u.id AS "userId", u.name`,
      [code],
    )
    if (!rows[0]) return null
    await q.query('DELETE FROM whatsapp_links WHERE phone = $1 OR user_id = $2', [phone, rows[0].userId])
    await q.query('INSERT INTO whatsapp_links (phone, user_id) VALUES ($1, $2)', [phone, rows[0].userId])
    return rows[0].name
  })
}

export async function findPatient(phone: string): Promise<string | null> {
  const db = await getDb()
  const { rows } = await db.query<{ userId: string }>(
    'SELECT user_id AS "userId" FROM whatsapp_links WHERE phone = $1', [phone],
  )
  return rows[0]?.userId ?? null
}

/** Only the last digits, because demo accounts are shared. */
export async function linkedPhone(userId: string): Promise<string | null> {
  const db = await getDb()
  const { rows } = await db.query<{ phone: string }>(`SELECT phone FROM whatsapp_links WHERE user_id = $1 AND ${reachable('phone')}`, [userId])
  if (rows[0] && isDemoPhone(rows[0].phone)) return 'the demo phone'
  return rows[0] ? `•••• ${rows[0].phone.slice(-3)}` : null
}

export async function unlinkPhone(userId: string): Promise<void> {
  const db = await getDb()
  await db.query('DELETE FROM whatsapp_links WHERE user_id = $1', [userId])
}
