import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkLogin } from '@/backend/auth/session'
import {
  confirmProposal, findNearestSlots, getAvailableSlots, getMyAppointments, proposeChange,
} from '@/backend/booking/engine'
import { addClosure, changeAsStaff, listClosures, listPatients, removeClosure, type StaffChange } from '@/backend/booking/staff'
import { handleChat } from '@/backend/chat/handler'
import type { Database } from '@/backend/database/db'
import { resetDemoData } from '@/backend/database/seed'
import { getDayBoard, listAppointments, listHistory } from '@/backend/reception/queries'
import { useTestDatabase } from './helpers'

let db: Database
beforeAll(async () => {
  vi.stubEnv('GROQ_API_KEYS', '')
  db = await useTestDatabase()
})
beforeEach(() => resetDemoData(db))
afterAll(() => db.close())

const THU_11 = '2026-12-17T11:00' // Bilal has this with Dr. Nadia
const FRI_11 = '2026-12-18T11:00'
const staff = (change: StaffChange) => changeAsStaff('reception', change)
const bilals = async () => (await getMyAppointments('bilal'))[0]
const walkIn = (start: string, name = 'Sana Malik') =>
  staff({ action: 'book_walk_in', name, phone: '0300 1234567', doctorId: 'nadia', start })
async function chat(user: string, text: string) {
  let reply = ''
  for await (const e of handleChat(user, { type: 'message', text })) if (e.type === 'message') reply = e.message.content
  return reply
}

describe('walk-in patients', () => {
  it('books a new patient who cannot log in', async () => {
    expect(await walkIn(FRI_11)).toMatchObject({ ok: true, newStart: FRI_11 })
    expect((await listAppointments({ date: '2026-12-18' }))[0]).toMatchObject({ patientName: 'Sana Malik', phone: '0300 1234567' })
    expect((await listHistory())[0]).toMatchObject({ action: 'BOOK', changedBy: 'reception' })
    const sana = (await listPatients()).find((p) => p.name === 'Sana Malik')!
    for (const password of ['', 'Demo123!']) expect(await checkLogin(`${sana.id}@no-login.invalid`, password)).toBeNull()
  })
  it('does not leave a patient behind when the time is taken', async () => {
    expect(await walkIn(THU_11)).toMatchObject({ ok: false, problem: 'SLOT_TAKEN' })
    expect((await listPatients()).map((p) => p.name)).not.toContain('Sana Malik')
  })
  it('follows clinic hours, and a reset removes walk-ins', async () => {
    expect(await walkIn('2026-12-19T11:00')).toMatchObject({ problem: 'CLINIC_CLOSED' })
    expect(await walkIn('2026-12-18T14:00')).toMatchObject({ problem: 'OUTSIDE_HOURS' })
    await walkIn(FRI_11)
    await resetDemoData(db)
    expect(await listPatients()).toHaveLength(4)
    expect(await listAppointments()).toHaveLength(3)
  })
  it('never double books when reception and a patient save at the same moment', async () => {
    const card = await proposeChange('hira', { action: 'BOOK', doctorId: 'nadia', start: FRI_11 })
    if (!card.ok) throw new Error(card.problem)
    await db.exec("UPDATE proposals SET created_at = created_at - interval '10 minutes'") // the hold has ended
    const results = await Promise.all([walkIn(FRI_11), confirmProposal('hira', card.data.id)])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(await listAppointments({ date: '2026-12-18' })).toHaveLength(1)
  })
  it('respects a time a patient is confirming', async () => {
    await proposeChange('hira', { action: 'BOOK', doctorId: 'nadia', start: FRI_11 })
    expect(await walkIn(FRI_11)).toMatchObject({ ok: false, problem: 'SLOT_HELD' })
  })
})

describe('editing', () => {
  it('moves an appointment and records who did it', async () => {
    expect(await staff({ action: 'move', appointmentId: (await bilals()).id, start: FRI_11 })).toMatchObject({ ok: true, oldStart: THU_11 })
    expect((await bilals()).start).toBe(FRI_11)
    expect((await listHistory())[0]).toMatchObject({ action: 'RESCHEDULE', oldStart: THU_11, newStart: FRI_11, changedBy: 'reception' })
  })
  it('cancels once', async () => {
    const { id } = await bilals()
    expect((await staff({ action: 'cancel', appointmentId: id })).ok).toBe(true)
    expect((await bilals()).status).toBe('CANCELLED')
    expect(await staff({ action: 'cancel', appointmentId: id })).toMatchObject({ ok: false, problem: 'NOT_FOUND' })
  })
  it("closes the patient's open card, so an old yes changes nothing", async () => {
    await chat('bilal', 'Cancel my appointment')
    await staff({ action: 'move', appointmentId: (await bilals()).id, start: FRI_11 })
    await chat('bilal', 'yes')
    expect(await bilals()).toMatchObject({ start: FRI_11, status: 'BOOKED' })
  })
})

describe('leave and holidays', () => {
  const leave = (from: string, to = from) => addClosure({ doctorId: 'nadia', from, to, reason: null })

  it('removes the days from every free-time search', async () => {
    await leave('2026-12-17', '2026-12-18')
    expect(await getAvailableSlots('nadia', '2026-12-17')).toEqual([])
    expect((await findNearestSlots('nadia', FRI_11))[0].start.slice(0, 10)).toBe('2026-12-21')
    expect((await getAvailableSlots('amna', '2026-12-17')).length).toBeGreaterThan(0)
    expect((await getDayBoard('2026-12-18'))[0]).toMatchObject({ closure: 'DOCTOR_LEAVE', slots: [] })
  })
  it('tells patients in the chat', async () => {
    await leave('2026-12-18')
    expect(await chat('hira', 'Book Dr. Nadia on Friday at 11')).toContain('Dr. Nadia Rehman is on leave on Friday 18 December 2026')
    await addClosure({ doctorId: null, from: '2026-12-25', to: '2026-12-25', reason: 'Quaid-e-Azam Day' })
    expect(await proposeChange('hira', { action: 'BOOK', doctorId: 'kashif', start: '2026-12-25T16:00' })).toMatchObject({ problem: 'HOLIDAY' })
  })
  it('stops a card that was opened before the leave was added', async () => {
    const card = await proposeChange('hira', { action: 'BOOK', doctorId: 'nadia', start: FRI_11 })
    if (!card.ok) throw new Error(card.problem)
    await leave('2026-12-18')
    expect(await confirmProposal('hira', card.data.id)).toMatchObject({ ok: false, problem: 'DOCTOR_LEAVE' })
  })
  it('keeps existing bookings but marks them', async () => {
    await leave('2026-12-17')
    const marked = (await listAppointments()).filter((a) => a.needsNewTime)
    expect(marked.map((a) => a.patientName)).toEqual(['Bilal Hassan'])
    await staff({ action: 'move', appointmentId: marked[0].id, start: FRI_11 })
    expect((await listAppointments()).some((a) => a.needsNewTime)).toBe(false)
  })
  it('can be removed, and a reset clears them', async () => {
    await leave('2026-12-18')
    await removeClosure((await listClosures())[0].id)
    expect(await getAvailableSlots('nadia', '2026-12-18')).toHaveLength(6)
    await leave('2026-12-18')
    await resetDemoData(db)
    expect(await listClosures()).toEqual([])
  })
})
