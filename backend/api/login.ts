import { z } from 'zod'
import { checkLogin, homeFor, startSession } from '@/backend/auth/session'

const Body = z.object({ email: z.string().max(254), password: z.string().max(128) })

// Counts wrong passwords only, because judges may share one network.
// Kept in memory: a simple brake, not a complete defence.
const MAX_FAILURES = 10
const WINDOW_MS = 5 * 60_000
const failures = new Map<string, { count: number; since: number }>()

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'Enter your email and password.' }, { status: 400 })

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local'
  const id = `${ip} ${body.data.email.trim().toLowerCase()}`
  let record = failures.get(id)
  if (record && Date.now() - record.since > WINDOW_MS) {
    failures.delete(id)
    record = undefined
  }
  try {
    const user = await checkLogin(body.data.email, body.data.password)
    // A correct password always works, so nobody can lock out a judge.
    if (user) {
      failures.delete(id)
      await startSession(user.id)
      return Response.json({ home: homeFor(user.role) })
    }
    const count = (record?.count ?? 0) + 1
    if (failures.size > 5_000) failures.clear()
    failures.set(id, { count, since: record?.since ?? Date.now() })
    if (count > MAX_FAILURES) {
      await new Promise((resolve) => setTimeout(resolve, 2_000))
      return Response.json({ error: 'Too many wrong attempts. Please wait a few minutes.' }, { status: 429 })
    }
    return Response.json({ error: 'Email or password is incorrect.' }, { status: 401 })
  } catch (error) {
    console.error('Login error:', error)
    return Response.json({ error: 'Login is not available right now. Please try again.' }, { status: 500 })
  }
}
