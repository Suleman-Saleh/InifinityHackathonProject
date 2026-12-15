import { startSession } from '@/backend/auth/session'
import { createPatient, NewPatient } from '@/backend/auth/signup'

// Stops one computer from creating endless accounts. Kept in memory: a simple
// brake, not a complete defence. High enough for people sharing one network.
const MAX_ACCOUNTS = 20
const WINDOW_MS = 60 * 60_000
const created = new Map<string, number[]>()

export async function POST(request: Request) {
  const body = NewPatient.safeParse(await request.json().catch(() => null))
  if (!body.success) {
    const [issue] = body.error.issues
    return Response.json({ error: issue.code === 'invalid_type' ? 'Please fill in every field.' : issue.message }, { status: 400 })
  }
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local'
  const recent = (created.get(ip) ?? []).filter((time) => Date.now() - time < WINDOW_MS)
  if (recent.length >= MAX_ACCOUNTS) {
    return Response.json({ error: 'Too many new accounts from this network. Please try again later.' }, { status: 429 })
  }
  try {
    const userId = await createPatient(body.data)
    if (!userId) {
      return Response.json({ error: 'This email already has an account. Please log in instead.' }, { status: 409 })
    }
    if (created.size > 5_000) created.clear()
    created.set(ip, [...recent, Date.now()])
    await startSession(userId)
    return Response.json({ home: '/patient' })
  } catch (error) {
    console.error('Signup error:', error)
    return Response.json({ error: 'Could not create your account right now. Please try again.' }, { status: 500 })
  }
}
