import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { GET, POST } from '@/backend/api/whatsapp-demo'
import { getMyAppointments } from '@/backend/booking/engine'
import type { Database } from '@/backend/database/db'
import { resetDemoData } from '@/backend/database/seed'
import { loadDemoPhone } from '@/backend/whatsapp/demo-phone'
import { createLinkCode, linkedPhone } from '@/backend/whatsapp/links'
import { sendReminders } from '@/backend/whatsapp/reminders'
import { createToken } from '@/backend/auth/session'
import { useTestDatabase } from './helpers'

const session = vi.hoisted(() => ({ token: undefined as string | undefined }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (session.token ? { value: session.token } : undefined) }) }))

const TWILIO = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_NUMBER', 'APP_URL']
const useTwilio = (on: boolean) => TWILIO.forEach((name) => vi.stubEnv(name, on ? 'https://clinic.example' : ''))

let db: Database
beforeAll(async () => {
  vi.stubEnv('GROQ_API_KEYS', '')
  vi.stubGlobal('fetch', () => { throw new Error('The demo phone must not use the network') })
  db = await useTestDatabase()
})
beforeEach(async () => {
  useTwilio(false)
  await resetDemoData(db)
})
afterAll(() => db.close())

const logIn = (user: string | null) => { session.token = user ? createToken(user) : undefined }
const post = (text: unknown) => POST(new Request('http://x/api/whatsapp/demo', { method: 'POST', body: JSON.stringify({ text }) }))
async function write(user: string, text: string) {
  logIn(user)
  const { messages } = await (await post(text)).json()
  return messages.at(-1).text as string
}

it('links with a code, then books only after YES', async () => {
  expect(await write('bilal', 'What are my appointments?')).toContain('Connect WhatsApp')
  const code = await createLinkCode('bilal')
  expect(await write('bilal', `LINK ${code}`)).toContain('Hello Bilal Hassan')
  expect(await linkedPhone('bilal')).toBe('the demo phone')
  expect(await write('hira', `LINK ${code}`)).toContain('wrong or has expired')
  expect(await write('bilal', 'Move my appointment to Friday, same time')).toContain('Reply *YES*')
  expect(await write('bilal', 'YES')).toContain('Friday 18 December 2026 at 11:00')
  expect((await getMyAppointments('bilal')).some((a) => a.start === '2026-12-18T11:00')).toBe(true)
})
it('shows each patient only their own phone', async () => {
  await write('bilal', 'hello')
  logIn('hira')
  expect((await (await GET(new Request('http://x'))).json()).messages).toEqual([])
})
it('needs a patient login and a normal message', async () => {
  logIn(null)
  expect((await post('hi')).status).toBe(401)
  logIn('reception')
  expect((await post('hi')).status).toBe(403)
  logIn('bilal')
  expect((await post('  ')).status).toBe(400)
  expect((await post('x'.repeat(501))).status).toBe(400)
})
it('receives reminders', async () => {
  await write('usama', `LINK ${await createLinkCode('usama')}`)
  expect(await sendReminders()).toEqual({ sent: 1, failed: 0, notConnected: 0 })
  expect((await loadDemoPhone('usama')).at(-1)!.text).toContain('Reminder from ShifaCare')
})
it('is cleared by a demo reset', async () => {
  await write('bilal', `LINK ${await createLinkCode('bilal')}`)
  await resetDemoData(db)
  expect(await linkedPhone('bilal')).toBeNull()
  expect(await loadDemoPhone('bilal')).toEqual([])
})
it('disappears when Twilio is set up', async () => {
  await write('usama', `LINK ${await createLinkCode('usama')}`)
  useTwilio(true)
  expect((await post('hi')).status).toBe(404)
  expect(await linkedPhone('usama')).toBeNull()
  expect(await sendReminders()).toEqual({ sent: 0, failed: 0, notConnected: 1 })
})
it('answers "haan" in Roman Urdu', async () => {
  await write('bilal', `LINK ${await createLinkCode('bilal')}`)
  expect(await write('bilal', 'meri appointment jumma ko 11 baje shift kar dein')).toContain('Reply *YES*')
  expect(await write('bilal', 'haan')).toContain('Ho gaya')
})
