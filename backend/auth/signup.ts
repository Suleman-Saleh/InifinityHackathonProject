import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { hashPassword } from '@/backend/auth/password'
import { getDb } from '@/backend/database/db'

// Clinic and walk-in accounts use these, so nobody can sign up as one of them.
const RESERVED = /@(.+\.)?(shifacare\.example|no-login\.invalid)$/

/** The messages are shown to the patient. */
export const NewPatient = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(80, 'Use a name of up to 80 characters.')
    .regex(/^[^\p{C}]+$/u, 'Enter your name without special characters.'),
  email: z.string().trim().toLowerCase().max(254, 'This email is too long.').pipe(z.email('Enter a valid email address.'))
    .refine((email) => !RESERVED.test(email), 'This email belongs to the clinic. Use your own email.'),
  password: z.string().min(8, 'Use a password with at least 8 characters.').max(128, 'Use a password of up to 128 characters.'),
})

/** Returns the new patient's id, or null if the email is already used. The role is always patient. */
export async function createPatient({ name, email, password }: z.infer<typeof NewPatient>): Promise<string | null> {
  const db = await getDb()
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, 'patient')
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [`patient-${randomUUID()}`, email, name, hashPassword(password)],
  )
  return rows[0]?.id ?? null
}
