import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createToken, readToken } from '@/backend/auth/session'
import { confirmProposal, declineProposal, findNearestSlots, getAvailableSlots, getMyAppointments, listDoctors, proposeChange } from '@/backend/booking/engine'
import { checkRules } from '@/backend/booking/rules'
import type { Database } from '@/backend/database/db'
import { addDays, longDate, shortDate } from '@/shared/dates'
import { getDayBoard, listAppointments, listHistory } from '@/backend/reception/queries'
import { resetDemoData } from '@/backend/database/seed'
import type { DoctorId } from '@/shared/types'
import { endHolds, useTestDatabase } from './helpers'

let db: Database
beforeAll(async () => { db = await useTestDatabase() })
beforeEach(() => resetDemoData(db))
afterAll(() => db.close())

const FRIDAY_11 = '2026-12-18T11:00'
const first = async (patient: string) => (await getMyAppointments(patient))[0]
const starts = (slots: { start: string }[]) => slots.map((s) => s.start)

async function propose(patient: string, request: Parameters<typeof proposeChange>[1]) {
  const result = await proposeChange(patient, request)
  if (!result.ok) throw new Error(result.problem)
  return result.data
}
const book = (patient: string, start: string, doctorId: DoctorId = 'nadia') =>
  propose(patient, { action: 'BOOK', doctorId, start })

describe('dates and rules', () => {
  it('formats and adds dates', () => {
    expect(longDate('2026-12-18')).toBe('Friday 18 December 2026')
    expect(shortDate(FRIDAY_11)).toBe('Fri 18 Dec')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it.each([
    ['nadia', '2026-12-18T10:00', null],
    ['nadia', '2026-12-18T12:30', null],
    ['nadia', '2026-12-18T13:00', 'OUTSIDE_HOURS'],
    ['nadia', '2026-12-18T09:30', 'OUTSIDE_HOURS'],
    ['nadia', '2026-12-18T11:15', 'INVALID_SLOT'],
    ['nadia', '2026-12-19T11:00', 'CLINIC_CLOSED'],
    ['nadia', '2026-12-14T11:00', 'PAST'],
    ['kashif', '2026-12-22T16:00', 'DOCTOR_OFF'],
    ['kashif', '2026-12-16T17:30', null],
    ['amna', '2026-12-15T11:00', null],
    ['amna', '2026-12-18T11:00', 'DOCTOR_OFF'],
    ['nadia', '2026-02-30T11:00', 'INVALID_SLOT'],
  ])('%s at %s gives %s', async (id, start, expected) => {
    const doctor = (await listDoctors()).find((d) => d.id === id)!
    expect(checkRules(doctor, start, '2026-12-15T09:00')).toBe(expected)
  })
})

describe('availability', () => {
  it('hides booked slots', async () => {
    expect(starts(await getAvailableSlots('nadia', '2026-12-17'))).toEqual(
      ['10:00', '10:30', '11:30', '12:00', '12:30'].map((t) => `2026-12-17T${t}`),
    )
  })
  it('offers closest times first, then later days', async () => {
    expect(starts(await findNearestSlots('nadia', '2026-12-17T11:00'))).toEqual(
      ['2026-12-17T10:00', '2026-12-17T10:30', '2026-12-17T11:30', '2026-12-18T11:00'])
  })
  it('offers the next working days when the doctor is off', async () => {
    const days = starts(await findNearestSlots('kashif', '2026-12-22T16:00')).map((s) => s.slice(0, 10))
    expect([...new Set(days)]).toEqual(['2026-12-23', '2026-12-25'])
  })
})

describe('changing appointments', () => {
  it('changes nothing until confirmed, then moves and frees the old slot', async () => {
    const appointment = await first('bilal')
    const proposal = await propose('bilal', { action: 'RESCHEDULE', appointmentId: appointment.id, start: FRIDAY_11 })
    expect((await first('bilal')).start).toBe('2026-12-17T11:00')

    expect((await confirmProposal('bilal', proposal.id)).ok).toBe(true)
    expect((await first('bilal')).start).toBe(FRIDAY_11)
    expect((await listAppointments({ date: '2026-12-18' })).map((a) => a.patientName)).toEqual(['Bilal Hassan'])
    expect(starts(await getAvailableSlots('nadia', '2026-12-17'))).toContain('2026-12-17T11:00')
    expect((await listHistory())[0]).toMatchObject({
      action: 'RESCHEDULE', oldStart: '2026-12-17T11:00', newStart: FRIDAY_11, changedBy: 'patient',
    })
    const nadia = (await getDayBoard('2026-12-17'))[0].slots.find((s) => s.start.endsWith('11:00'))
    expect(nadia?.state).toBe('free')
  })

  it('changes nothing when declined', async () => {
    const proposal = await book('hira', FRIDAY_11)
    await declineProposal('hira', proposal.id)
    expect(await confirmProposal('hira', proposal.id)).toMatchObject({ ok: false, problem: 'NO_LONGER_PENDING' })
    expect(await getMyAppointments('hira')).toEqual([])
  })

  it('blocks a taken slot and offers free ones', async () => {
    const result = await proposeChange('hira', { action: 'BOOK', doctorId: 'nadia', start: '2026-12-17T11:00' })
    expect(result).toMatchObject({ ok: false, problem: 'SLOT_TAKEN' })
    if (!result.ok) expect(starts(result.alternatives)).not.toContain('2026-12-17T11:00')
  })

  it('lets only one of two patients confirm the same slot at once', async () => {
    // Both holds have ended, so both patients still have a card open.
    const a = await book('hira', FRIDAY_11)
    await endHolds(db)
    const b = await book('usama', FRIDAY_11)
    await endHolds(db)
    const results = await Promise.all([confirmProposal('hira', a.id), confirmProposal('usama', b.id)])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(results.find((r) => !r.ok)).toMatchObject({ problem: 'SLOT_TAKEN' })
    expect(await listAppointments({ date: '2026-12-18' })).toHaveLength(1)
  })

  it('books once when Confirm is pressed twice', async () => {
    const proposal = await book('hira', FRIDAY_11)
    const results = await Promise.all([confirmProposal('hira', proposal.id), confirmProposal('hira', proposal.id)])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(await getMyAppointments('hira')).toHaveLength(1)
  })

  it('cancels and frees the slot', async () => {
    const proposal = await propose('bilal', { action: 'CANCEL', appointmentId: (await first('bilal')).id })
    await confirmProposal('bilal', proposal.id)
    expect((await first('bilal')).status).toBe('CANCELLED')
    expect((await proposeChange('hira', { action: 'BOOK', doctorId: 'nadia', start: '2026-12-17T11:00' })).ok).toBe(true)
  })

  it('rejects a confirmation from before a reset', async () => {
    const proposal = await book('hira', FRIDAY_11)
    await resetDemoData(db)
    expect(await confirmProposal('hira', proposal.id)).toMatchObject({ ok: false, problem: 'NO_LONGER_PENDING' })
  })

  it("protects other patients' appointments and proposals", async () => {
    const bilals = await first('bilal')
    expect(await proposeChange('hira', { action: 'CANCEL', appointmentId: bilals.id })).toMatchObject({ ok: false, problem: 'NOT_FOUND' })
    const proposal = await propose('bilal', { action: 'CANCEL', appointmentId: bilals.id })
    expect(await confirmProposal('hira', proposal.id)).toMatchObject({ ok: false, problem: 'NO_LONGER_PENDING' })
    expect((await first('bilal')).status).toBe('BOOKED')
  })

  it('stops one patient booking two doctors at the same time', async () => {
    expect(await proposeChange('rabia', { action: 'BOOK', doctorId: 'nadia', start: '2026-12-17T11:30' })).toMatchObject({ ok: true })
    const own = await proposeChange('bilal', { action: 'BOOK', doctorId: 'amna', start: '2026-12-17T11:00' })
    expect(own).toMatchObject({ ok: false, problem: 'SLOT_TAKEN' })
    await confirmProposal('hira', (await book('hira', '2026-12-17T12:00')).id)
    expect(await proposeChange('hira', { action: 'BOOK', doctorId: 'amna', start: '2026-12-17T12:00' })).toMatchObject({ ok: false, problem: 'PATIENT_BUSY' })
  })
})

describe('holding a time while a patient confirms', () => {
  const ask = (patient: string) => proposeChange(patient, { action: 'BOOK', doctorId: 'nadia', start: FRIDAY_11 })

  it('hides it from other patients, but not from the one confirming', async () => {
    await book('hira', FRIDAY_11)
    expect(starts(await getAvailableSlots('nadia', '2026-12-18', { patientId: 'usama' }))).not.toContain(FRIDAY_11)
    expect(starts(await getAvailableSlots('nadia', '2026-12-18', { patientId: 'hira' }))).toContain(FRIDAY_11)
    const result = await ask('usama')
    expect(result).toMatchObject({ ok: false, problem: 'SLOT_HELD' })
    if (!result.ok) expect(starts(result.alternatives)).not.toContain(FRIDAY_11)
    expect((await ask('hira')).ok).toBe(true)
  })
  it('gives it to only one of two patients asking at the same moment', async () => {
    const results = await Promise.all([ask('hira'), ask('usama')])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(results.find((r) => !r.ok)).toMatchObject({ problem: 'SLOT_HELD' })
  })
  it('ends when the patient says no, picks another time, or waits too long', async () => {
    await declineProposal('hira', (await book('hira', FRIDAY_11)).id)
    expect((await ask('usama')).ok).toBe(true)
    await book('usama', '2026-12-18T12:00')
    expect((await ask('hira')).ok).toBe(true)
    await endHolds(db)
    expect((await ask('usama')).ok).toBe(true)
  })
  it('lets a late Confirm through only if nobody else is confirming', async () => {
    const late = await book('hira', FRIDAY_11)
    await endHolds(db)
    const next = await book('usama', FRIDAY_11)
    expect(await confirmProposal('hira', late.id)).toMatchObject({ ok: false, problem: 'SLOT_HELD' })
    expect((await confirmProposal('usama', next.id)).ok).toBe(true)

    const alone = await book('hira', '2026-12-18T12:00')
    await endHolds(db)
    expect((await confirmProposal('hira', alone.id)).ok).toBe(true)
  })
  it('does not hold anything for a cancellation', async () => {
    await propose('bilal', { action: 'CANCEL', appointmentId: (await first('bilal')).id })
    expect((await getAvailableSlots('nadia', '2026-12-18'))).toHaveLength(6)
  })
})

describe('sessions', () => {
  it('accepts only untouched, unexpired tokens', () => {
    const token = createToken('bilal')
    expect(readToken(token)).toBe('bilal')
    const forged = Buffer.from(JSON.stringify({ userId: 'reception', expires: 9e15 })).toString('base64url')
    expect(readToken(`${forged}.${token.split('.')[1]}`)).toBeNull()
    expect(readToken(createToken('bilal', 0))).toBeNull()
    expect(readToken('nonsense')).toBeNull()
  })
})
