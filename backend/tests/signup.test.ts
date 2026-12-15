import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { checkLogin } from '@/backend/auth/session'
import { createPatient, NewPatient } from '@/backend/auth/signup'
import { confirmProposal, getMyAppointments, proposeChange } from '@/backend/booking/engine'
import type { Database } from '@/backend/database/db'
import { resetDemoData } from '@/backend/database/seed'
import { useTestDatabase } from './helpers'

let db: Database
beforeAll(async () => { db = await useTestDatabase() })
beforeEach(async () => {
  await resetDemoData(db)
  await db.exec("DELETE FROM users WHERE id LIKE 'patient-%'")
})
afterAll(() => db.close())

const SARA = { name: 'Sara Khan', email: 'sara@mail.example', password: 'long enough' }

describe('patient signup', () => {
  it('creates a patient who can log in and book', async () => {
    const id = (await createPatient(SARA))!
    expect(await checkLogin(' SARA@mail.example', SARA.password)).toMatchObject({ id, name: 'Sara Khan', role: 'patient' })
    expect(await checkLogin(SARA.email, 'wrong password')).toBeNull()
    expect(await getMyAppointments(id)).toEqual([])
    const card = await proposeChange(id, { action: 'BOOK', doctorId: 'nadia', start: '2026-12-18T11:00' })
    if (!card.ok) throw new Error(card.problem)
    expect((await confirmProposal(id, card.data.id)).ok).toBe(true)
  })
  it('never stores the password itself', async () => {
    await createPatient(SARA)
    const { rows } = await db.query<{ hash: string }>('SELECT password_hash AS hash FROM users WHERE email = $1', [SARA.email])
    expect(rows[0].hash).not.toContain(SARA.password)
  })
  it('allows one account per email, even at the same moment, and keeps the first password', async () => {
    const results = await Promise.all([createPatient(SARA), createPatient({ ...SARA, password: 'another one' })])
    expect(results.filter(Boolean)).toHaveLength(1)
    expect(await createPatient({ ...SARA, email: 'hira@shifacare.example' })).toBeNull()
    expect(await checkLogin('hira@shifacare.example', 'Demo123!')).toMatchObject({ id: 'hira' })
  })
  it('ignores a role sent by the browser', () => {
    expect(NewPatient.parse({ ...SARA, role: 'reception', id: 'reception' })).toEqual(SARA)
  })
  it('tidies the name and email', () => {
    expect(NewPatient.parse({ ...SARA, name: '  Sara Khan ', email: ' Sara@Mail.example ' })).toEqual(SARA)
  })
  it.each([
    [{ name: ' a ' }], [{ name: 'Sara\nKhan' }], [{ email: 'not-an-email' }], [{ password: 'short' }],
    [{ email: 'boss@shifacare.example' }], [{ email: 'Boss@SHIFACARE.example ' }], [{ email: 'x@no-login.invalid' }],
  ])('refuses %j', (change) => {
    expect(NewPatient.safeParse({ ...SARA, ...change }).success).toBe(false)
  })
  it('keeps the account after a demo reset', async () => {
    await createPatient(SARA)
    await resetDemoData(db)
    expect(await checkLogin(SARA.email, SARA.password)).not.toBeNull()
  })
})
