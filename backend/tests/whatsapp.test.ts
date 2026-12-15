import { createHmac } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/backend/api/whatsapp-webhook'
import { getMyAppointments } from '@/backend/booking/engine'
import type { Database } from '@/backend/database/db'
import { resetDemoData } from '@/backend/database/seed'
import { handleWhatsApp } from '@/backend/whatsapp/handler'
import { createLinkCode, findPatient, unlinkPhone } from '@/backend/whatsapp/links'
import { sendReminders } from '@/backend/whatsapp/reminders'
import { useTestDatabase } from './helpers'

// Runs the work at once. Outside a Next.js request, the real after() throws.
const background = vi.hoisted(() => [] as Promise<void>[])
vi.mock('next/server', () => ({ after: (work: () => Promise<void>) => background.push(work()) }))

// Twilio is replaced, so no real message is ever sent.
const sent: { to: string; body: string }[] = []
let twilioStatus = 201
const PHONE = '+923000000001'
const OTHER = '+923000000002'

let db: Database
let nextId = 0
beforeAll(async () => {
  vi.stubEnv('GROQ_API_KEYS', '')
  vi.stubEnv('APP_URL', 'https://clinic.example')
  vi.stubEnv('TWILIO_ACCOUNT_SID', 'ACtest')
  vi.stubEnv('TWILIO_AUTH_TOKEN', 'test-token')
  vi.stubEnv('TWILIO_WHATSAPP_NUMBER', '+10000000000')
  vi.stubGlobal('fetch', async (_url: string, init: { body: URLSearchParams }) => {
    if (twilioStatus < 300) sent.push({ to: init.body.get('To')!, body: init.body.get('Body')! })
    return new Response('{"code":1}', { status: twilioStatus })
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db = await useTestDatabase()
})
beforeEach(async () => {
  await resetDemoData(db)
  await db.exec('DELETE FROM whatsapp_links; DELETE FROM whatsapp_codes;')
  sent.length = 0
  twilioStatus = 201
})
afterAll(() => db.close())

async function write(text: string, phone = PHONE, id = `SM${nextId++}`) {
  await handleWhatsApp({ id, phone, text })
  return sent.at(-1)?.body ?? ''
}
const connect = async (user: string, phone = PHONE) => write(`LINK ${await createLinkCode(user)}`, phone)
const booked = async (user: string) =>
  (await getMyAppointments(user)).filter((a) => a.status === 'BOOKED').map((a) => `${a.doctorId} ${a.start}`)

describe('connecting a phone', () => {
  it('needs a code before showing anything', async () => {
    expect(await write('What are my appointments?')).toContain('Connect WhatsApp')
    expect(await write('link ABCD2345')).toContain('wrong or has expired')
  })
  it('accepts a code once', async () => {
    const code = await createLinkCode('bilal')
    expect(await write(`link ${code.toLowerCase()}`)).toContain('Hello Bilal Hassan')
    expect(await write(`LINK ${code}`, OTHER)).toContain('wrong or has expired')
    expect(await findPatient(OTHER)).toBeNull()
  })
  it('refuses an expired code', async () => {
    const code = await createLinkCode('bilal')
    await db.exec("UPDATE whatsapp_codes SET expires_at = now() - interval '1 second'")
    expect(await write(`LINK ${code}`)).toContain('wrong or has expired')
  })
  it('can move a phone to another patient, and disconnect', async () => {
    await connect('bilal')
    await connect('usama')
    expect(await findPatient(PHONE)).toBe('usama')
    await unlinkPhone('usama')
    expect(await findPatient(PHONE)).toBeNull()
  })
  it('gives emergency advice without a login', async () => {
    expect(await write('I have severe chest pain')).toContain('1122')
  })
})

describe('booking', () => {
  it('moves an appointment only after YES', async () => {
    await connect('bilal')
    expect(await write('Move my appointment to Friday, same time')).toContain('Reply *YES* to confirm')
    expect(await booked('bilal')).toEqual(['nadia 2026-12-17T11:00'])
    expect(await write('yes')).toContain('Friday 18 December 2026 at 11:00')
    expect(await booked('bilal')).toEqual(['nadia 2026-12-18T11:00'])
  })
  it('lets the patient pick from a numbered list', async () => {
    await connect('hira')
    // Rabia already has this time with Dr. Amna.
    const reply = await write('Book Dr. Amna on Thursday at 11:00')
    expect(reply).toMatch(/Reply with a number:\n1\. .+\n2\. /)
    expect(await write('2')).toContain('Reply *YES* to confirm')
    await write('YES')
    expect(await booked('hira')).toHaveLength(1)
    expect(await booked('hira')).not.toContain('amna 2026-12-17T11:00')
  })
  it('handles a message delivered twice only once', async () => {
    await connect('bilal')
    const before = sent.length
    await write('hello', PHONE, 'SM-same')
    await write('hello', PHONE, 'SM-same')
    expect(sent.length).toBe(before + 1)
  })
})

describe('reminders', () => {
  it("reminds about tomorrow's appointment once, and again after a move", async () => {
    expect(await sendReminders()).toEqual({ sent: 0, failed: 0, notConnected: 1 })
    await connect('usama')
    await connect('bilal', OTHER) // Thursday is too far away
    expect(await sendReminders()).toEqual({ sent: 1, failed: 0, notConnected: 0 })
    expect(sent.at(-1)).toMatchObject({ to: `whatsapp:${PHONE}` })
    expect(sent.at(-1)!.body).toContain('Dr. Kashif Mir on Wednesday 16 December 2026 at 16:00')
    expect(await sendReminders()).toEqual({ sent: 0, failed: 0, notConnected: 0 })
    await db.exec("UPDATE appointments SET start_at = '2026-12-16T17:00' WHERE patient_id = 'usama'")
    expect((await sendReminders()).sent).toBe(1)
  })
  it('treats a reply as moving that appointment', async () => {
    await connect('usama')
    await sendReminders()
    await write('Friday at 17:00')
    await write('yes')
    expect(await booked('usama')).toEqual(['kashif 2026-12-18T17:00'])
  })
  it('can try again after Twilio fails', async () => {
    await connect('usama')
    twilioStatus = 500
    expect(await sendReminders()).toEqual({ sent: 0, failed: 1, notConnected: 0 })
    twilioStatus = 201
    expect((await sendReminders()).sent).toBe(1)
  })
})

describe('webhook', () => {
  const fields = { MessageSid: 'SM-webhook', From: `whatsapp:${PHONE}`, Body: 'hello' }
  const sign = (data: Record<string, string>) =>
    createHmac('sha1', 'test-token')
      .update('https://clinic.example/api/whatsapp' + Object.keys(data).sort().map((k) => k + data[k]).join(''))
      .digest('base64')
  const call = (data: Record<string, string>, signature?: string) =>
    POST(new Request('https://clinic.example/api/whatsapp', {
      method: 'POST', body: new URLSearchParams(data),
      headers: signature ? { 'X-Twilio-Signature': signature } : {},
    }))

  it('refuses a request that Twilio did not sign', async () => {
    expect((await call(fields)).status).toBe(403)
    expect((await call({ ...fields, Body: 'changed' }, sign(fields))).status).toBe(403)
    expect(sent).toHaveLength(0)
  })
  it('answers a signed request', async () => {
    expect((await call(fields, sign(fields))).status).toBe(200)
    await Promise.all(background)
    expect(sent).toHaveLength(1)
  })
  it('does not exist when WhatsApp is not set up', async () => {
    vi.stubEnv('TWILIO_AUTH_TOKEN', '')
    expect((await call(fields, 'x')).status).toBe(404)
    vi.stubEnv('TWILIO_AUTH_TOKEN', 'test-token')
  })
})
