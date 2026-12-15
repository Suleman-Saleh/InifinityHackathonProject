import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { getMyAppointments } from '@/backend/booking/engine'
import { getMyWaiting } from '@/backend/booking/waitlist'
import { handleChat } from '@/backend/chat/handler'
import { loadMessages, loadPending } from '@/backend/chat/store'
import type { Database } from '@/backend/database/db'
import { resetDemoData } from '@/backend/database/seed'
import { listWaiting } from '@/backend/reception/queries'
import { createLinkCode, linkPhone } from '@/backend/whatsapp/links'
import type { ChatAction, ChatMessage } from '@/shared/chat'
import { endHolds, useTestDatabase } from './helpers'

// Bilal has Dr. Nadia on Thursday 17 December at 11:00. Others want that time.
const TIME = '2026-12-17T11:00'

let db: Database
beforeAll(async () => {
  vi.stubEnv('GROQ_API_KEYS', '')
  db = await useTestDatabase()
})
beforeEach(() => resetDemoData(db))
afterAll(() => db.close())

async function act(user: string, action: ChatAction): Promise<ChatMessage> {
  let last: ChatMessage | null = null
  for await (const event of handleChat(user, action)) if (event.type === 'message') last = event.message
  return last!
}
const send = (user: string, text: string) => act(user, { type: 'message', text })
const option = (message: ChatMessage, type: ChatAction['type']) =>
  message.options!.find((o) => o.action.type === type)!.action
const lastMessage = async (user: string) => (await loadMessages(user, 1))[0]
const booked = async (user: string) =>
  (await getMyAppointments(user)).filter((a) => a.status === 'BOOKED').map((a) => `${a.doctorId} ${a.start}`)

const ask = (user: string) => send(user, 'Book Dr. Nadia on Thursday at 11:00')
const join = async (user: string) => act(user, option(await ask(user), 'join_waitlist'))
async function cancelBilal() {
  await send('bilal', 'Cancel my appointment')
  return send('bilal', 'yes')
}

describe('joining', () => {
  it('is offered for a booked time, and books nothing', async () => {
    const reply = await join('hira')
    expect(reply.content).toContain('on the waiting list for Dr. Nadia Rehman on Thursday 17 December 2026 at 11:00')
    expect(await booked('hira')).toEqual([])
    expect(await getMyWaiting('hira')).toMatchObject([{ doctorId: 'nadia', start: TIME }])
    expect(await listWaiting()).toMatchObject([{ patientName: 'Hira Siddiqui' }])
  })
  it('is not offered for a time outside working hours', async () => {
    const reply = await send('hira', 'Book Dr. Nadia on Thursday at 14:00')
    expect(reply.options!.some((o) => o.action.type === 'join_waitlist')).toBe(false)
  })
  it('works by typing, and twice adds one entry', async () => {
    await ask('hira')
    await send('hira', 'put me on the waiting list now')
    await ask('hira')
    await send('hira', 'waiting list')
    expect(await getMyWaiting('hira')).toHaveLength(1)
  })
  it('explains itself when no time was asked for', async () => {
    expect((await send('hira', 'add me to the waiting list')).content).toContain('first ask for the doctor')
  })
  it('goes straight to confirmation if the time became free meanwhile', async () => {
    const reply = await ask('hira')
    await cancelBilal()
    expect((await act('hira', option(reply, 'join_waitlist'))).card).toMatchObject({ action: 'BOOK', newStart: TIME })
  })
  it('can be left', async () => {
    await join('hira')
    const list = await send('hira', 'remove me from the waiting list')
    await act('hira', option(list, 'leave_waitlist'))
    await cancelBilal()
    expect(await getMyWaiting('hira')).toEqual([])
    expect((await lastMessage('hira')).content).not.toContain('Good news')
  })
})

describe('when the time becomes free', () => {
  it('offers it, and books only after confirmation', async () => {
    await join('hira')
    await cancelBilal()
    expect((await lastMessage('hira')).content).toContain('Good news: Dr. Nadia Rehman is now free')
    expect(await booked('hira')).toEqual([])
    const reply = await send('hira', 'yes')
    expect(reply.card).toMatchObject({ action: 'BOOK', newStart: TIME })
    expect(await booked('hira')).toEqual([])
    await send('hira', 'yes')
    expect(await booked('hira')).toEqual([`nadia ${TIME}`])
    expect(await getMyWaiting('hira')).toEqual([])
  })
  it('also works when the other patient moves instead of cancelling', async () => {
    await join('hira')
    await send('bilal', 'Move my appointment to Friday, same time')
    await send('bilal', 'yes')
    expect((await lastMessage('hira')).content).toContain('Good news')
  })
  it('moves an existing appointment instead of booking a second one', async () => {
    await send('hira', 'Book Dr. Nadia on Friday at 10:00')
    await send('hira', 'yes')
    const reply = await send('hira', 'Move my appointment to Thursday at 11:00')
    await act('hira', option(reply, 'join_waitlist'))
    await cancelBilal()
    expect((await send('hira', 'yes')).card).toMatchObject({ action: 'RESCHEDULE' })
    await send('hira', 'yes')
    expect(await booked('hira')).toEqual([`nadia ${TIME}`])
  })
  it('gives it to one patient only, and the other can wait again', async () => {
    await join('hira')
    await join('usama')
    await cancelBilal()
    const hira = await send('hira', 'yes')
    // While Hira decides, Usama is told to check again soon.
    const busy = await send('usama', 'yes')
    expect(busy.card).toBeNull()
    expect(busy.content).toContain('Another patient is confirming')
    await endHolds(db)
    const usama = await act('usama', busy.options!.find((o) => o.label.includes('again'))!.action)
    await endHolds(db)
    const [first, second] = await Promise.all([
      act('hira', { type: 'confirm', proposalId: hira.card!.proposalId }),
      act('usama', { type: 'confirm', proposalId: usama.card!.proposalId }),
    ])
    const winners = [...(await booked('hira')), ...(await booked('usama'))].filter((a) => a === `nadia ${TIME}`)
    expect(winners).toHaveLength(1)
    const loser = first.content.startsWith('Booked') ? second : first
    expect(loser.content).toContain('already booked')
    expect(option(loser, 'join_waitlist')).toBeTruthy()
    expect(await listWaiting()).toHaveLength(1)
  })
  it('"yes" to an offer never confirms an older card', async () => {
    await join('usama')
    const card = await send('usama', 'Cancel my appointment') // not answered yet
    expect(card.card!.action).toBe('CANCEL')
    await cancelBilal()
    await send('usama', 'yes')
    expect(await booked('usama')).toEqual(['kashif 2026-12-16T16:00'])
    expect((await loadPending('usama'))!.action).toBe('BOOK')
  })
  it("cannot use another patient's entry", async () => {
    await join('hira')
    const [entry] = await getMyWaiting('hira')
    await cancelBilal()
    expect((await act('rabia', { type: 'take_offer', waitId: entry.id })).card).toBeNull()
    await act('rabia', { type: 'leave_waitlist', waitId: entry.id })
    expect(await getMyWaiting('hira')).toHaveLength(1)
  })
})

describe('on WhatsApp', () => {
  it('sends the offer to a connected phone, and a failure does not undo the cancellation', async () => {
    const sent: string[] = []
    let up = true
    for (const name of ['APP_URL', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_NUMBER']) vi.stubEnv(name, 'test')
    vi.stubGlobal('fetch', async (_url: string, init: { body: URLSearchParams }) => {
      if (up) sent.push(init.body.get('Body')!)
      return new Response('{}', { status: up ? 201 : 500 })
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await linkPhone('+923000000001', await createLinkCode('hira'))
    await join('hira')
    up = false
    expect((await cancelBilal()).content).toContain('has been cancelled')
    expect(log).toHaveBeenCalled()
    expect((await lastMessage('hira')).content).toContain('Good news') // still in the website chat

    up = true
    await resetDemoData(db)
    await join('hira')
    await cancelBilal()
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain('1. Take this time')
    vi.unstubAllGlobals()
    log.mockRestore()
  })
})
