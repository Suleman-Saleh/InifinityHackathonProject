import { getDb } from '@/backend/database/db'
import type { ChatMessage, ChatOption, ProposalCard } from '@/shared/chat'
import type { DoctorId } from '@/shared/types'
import type { Language } from '@/backend/ai/understanding'

/** The unfinished request, so a follow-up can fill in what is missing. */
export type OpenRequest = {
  goal: 'book' | 'reschedule' | 'cancel'
  doctorId: DoctorId | null
  appointmentId: string | null
  currentDate: string | null
  date: string | null
  time: string | null
  sameTime: boolean
  reason: string | null
  language: Language
}

const START = `'YYYY-MM-DD"T"HH24:MI'`

export async function loadMessages(userId: string, limit = 100): Promise<ChatMessage[]> {
  const db = await getDb()
  const { rows } = await db.query<Omit<ChatMessage, 'card'> & ProposalCard>(
    `SELECT m.id::int AS id, m.sender, m.content, m.options,
            p.id AS "proposalId", p.action, d.name AS "doctorName", p.status,
            to_char(p.old_start, ${START}) AS "oldStart", to_char(p.new_start, ${START}) AS "newStart"
     FROM messages m
     LEFT JOIN proposals p ON p.id = m.proposal_id
     LEFT JOIN doctors d ON d.id = p.doctor_id
     WHERE m.user_id = $1 ORDER BY m.id DESC LIMIT $2`,
    [userId, limit],
  )
  return rows.reverse().map(({ id, sender, content, options, ...card }) => ({
    id, sender, content, options, card: card.proposalId ? card : null,
  }))
}

export async function saveMessage(
  userId: string, sender: ChatMessage['sender'], content: string,
  extra: { card?: ProposalCard; options?: ChatOption[] } = {},
): Promise<ChatMessage> {
  const db = await getDb()
  const options = extra.options?.length ? extra.options : null
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO messages (user_id, sender, content, proposal_id, options)
     VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING id::int AS id`,
    [userId, sender, content, extra.card?.proposalId ?? null, options && JSON.stringify(options)],
  )
  return { id: rows[0].id, sender, content, card: extra.card ?? null, options }
}

export async function loadRequest(userId: string): Promise<OpenRequest | null> {
  const db = await getDb()
  const { rows } = await db.query<{ request: OpenRequest }>('SELECT request FROM chat_state WHERE user_id = $1', [userId])
  return rows[0]?.request ?? null
}

export async function saveRequest(userId: string, request: OpenRequest | null): Promise<void> {
  const db = await getDb()
  if (!request) {
    await db.query('DELETE FROM chat_state WHERE user_id = $1', [userId])
    return
  }
  await db.query(
    `INSERT INTO chat_state (user_id, request) VALUES ($1, $2::jsonb)
     ON CONFLICT (user_id) DO UPDATE SET request = EXCLUDED.request`,
    [userId, JSON.stringify(request)],
  )
}

export async function loadPending(userId: string): Promise<Pick<ProposalCard, 'proposalId' | 'action'> | null> {
  const db = await getDb()
  const { rows } = await db.query<Pick<ProposalCard, 'proposalId' | 'action'>>(
    `SELECT id AS "proposalId", action FROM proposals WHERE patient_id = $1 AND status = 'PENDING'`, [userId],
  )
  return rows[0] ?? null
}

export async function countRecentMessages(userId: string): Promise<number> {
  const db = await getDb()
  const { rows } = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM messages
     WHERE user_id = $1 AND sender = 'patient' AND created_at > now() - interval '1 minute'`, [userId],
  )
  return rows[0].count
}
