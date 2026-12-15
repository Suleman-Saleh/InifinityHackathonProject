import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AiUnavailableError, askGroq, clearPauses } from '@/backend/ai/groq'

const ok = () => Response.json({ choices: [{ message: { content: '{"done":true}' } }] })
const fail = (status: number, headers = {}) => new Response('{}', { status, headers })
const ask = () => askGroq([{ role: 'user', content: 'hi' }], { name: 't', schema: {} }, (json) => json)

let calls: string[]
function mockGroq(reply: (key: string, model: string) => Response) {
  calls = []
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const key = new Headers(init.headers).get('Authorization')!.replace('Bearer ', '')
    const { model } = JSON.parse(init.body as string)
    calls.push(`${key}:${model}`)
    return reply(key, model)
  })
}

beforeEach(() => {
  clearPauses()
  vi.stubEnv('GROQ_API_KEYS', 'k1, k2')
  vi.stubEnv('GROQ_MODELS', 'big,small')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it('uses only the first key while it works', async () => {
  mockGroq(ok)
  await ask()
  expect(calls).toEqual(['k1:big'])
})

it('switches to the second key when the first is out of quota, and remembers it', async () => {
  mockGroq((key) => (key === 'k1' ? fail(429, { 'retry-after': '30' }) : ok()))
  await ask()
  await ask()
  expect(calls).toEqual(['k1:big', 'k2:big', 'k2:big'])
})

it('moves to the next model when both keys are out of quota', async () => {
  mockGroq((_key, model) => (model === 'big' ? fail(429) : ok()))
  await ask()
  expect(calls).toEqual(['k1:big', 'k2:big', 'k1:small'])
})

it('stops using a rejected key for every model', async () => {
  mockGroq((key) => fail(key === 'k1' ? 401 : 500))
  await expect(ask()).rejects.toThrow(AiUnavailableError)
  expect(calls).toEqual(['k1:big', 'k2:big', 'k2:small'])
})

it('never writes a key to the logs', async () => {
  const warn = vi.mocked(console.warn)
  mockGroq(() => fail(429))
  await expect(ask()).rejects.toThrow(AiUnavailableError)
  expect(JSON.stringify(warn.mock.calls)).not.toMatch(/k1|k2/)
})
