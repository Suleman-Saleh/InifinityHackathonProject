import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { getDb } from '@/backend/database/db'
import { hashPassword, verifyPassword } from '@/backend/auth/password'

export type Role = 'patient' | 'reception' | 'doctor'
export type User = { id: string; email: string; name: string; role: Role; doctorId: string | null }

const COOKIE = 'clinic_session'
const SESSION_SECONDS = 12 * 60 * 60

function secret(): string {
  const value = process.env.SESSION_SECRET
  if (value && value.length >= 32) return value
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET must have at least 32 characters')
  return 'development-only-secret-not-for-production'
}
const sign = (text: string) => createHmac('sha256', secret()).update(text).digest('base64url')

export function createToken(userId: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ userId, expires: now + SESSION_SECONDS * 1000 })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

/** Returns the user id, or null if the token was changed or has expired. */
export function readToken(token: string, now = Date.now()): string | null {
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  const expected = Buffer.from(sign(payload))
  const actual = Buffer.from(signature)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
  const { userId, expires } = JSON.parse(Buffer.from(payload, 'base64url').toString())
  return expires > now ? userId : null
}

const USER_COLUMNS = 'id, email, name, role, doctor_id AS "doctorId"'
let dummyHash: string | undefined

export async function checkLogin(email: string, password: string): Promise<User | null> {
  const db = await getDb()
  const { rows } = await db.query<User & { hash: string }>(
    `SELECT ${USER_COLUMNS}, password_hash AS hash FROM users WHERE email = $1`,
    [email.trim().toLowerCase()],
  )
  // Always check a hash, so response time does not reveal which emails exist.
  dummyHash ??= hashPassword('not-a-real-password')
  const valid = verifyPassword(password, rows[0]?.hash ?? dummyHash)
  if (!rows[0] || !valid) return null
  const { hash: _hash, ...user } = rows[0]
  return user
}

export async function startSession(userId: string) {
  ;(await cookies()).set(COOKIE, createToken(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  })
}

export async function endSession() {
  ;(await cookies()).delete(COOKIE)
}

/** The logged-in user. This is the only source of "who is asking". */
export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value
  const userId = token ? readToken(token) : null
  if (!userId) return null
  const db = await getDb()
  const { rows } = await db.query<User>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [userId])
  return rows[0] ?? null
}

/** Wraps an API route: checks login and role, and turns crashes into clean errors. */
export function withRole(role: Role, handler: (user: User, request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      const user = await getCurrentUser()
      if (!user) return Response.json({ error: 'Please log in again.' }, { status: 401 })
      if (user.role !== role) return Response.json({ error: 'You do not have access to this.' }, { status: 403 })
      return await handler(user, request)
    } catch (error) {
      console.error('API error:', error)
      return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
  }
}

export const homeFor = (role: Role) => `/${role}`
