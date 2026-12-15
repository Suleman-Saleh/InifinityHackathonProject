// Talks to Groq. If a key or model is out of quota, the next one is used.

const URL = 'https://api.groq.com/openai/v1/chat/completions'
const DEFAULT_MODELS = 'openai/gpt-oss-120b,qwen/qwen3.8-27b,openai/gpt-oss-20b'
const REQUEST_TIMEOUT_MS = 8_000
const TOTAL_TIMEOUT_MS = 25_000

export type AiMessage = { role: 'system' | 'user' | 'assistant'; content: string }

/** Every key and model failed. The chat shows a clear error and changes nothing. */
export class AiUnavailableError extends Error {}

const list = (value: string | undefined) =>
  (value ?? '').split(',').map((item) => item.trim()).filter(Boolean)

// Remembers what is out of quota, so we do not waste time asking again.
const pausedUntil = new Map<string, number>()
const pause = (id: string, ms: number) => pausedUntil.set(id, Date.now() + ms)
const isPaused = (id: string) => (pausedUntil.get(id) ?? 0) > Date.now()

/** For tests. */
export const clearPauses = () => pausedUntil.clear()

/**
 * Asks Groq for JSON that matches the schema.
 * Order: best model with key 1, then key 2, then the next model with key 1...
 * parse must throw if the answer is not usable.
 */
export async function askGroq<T>(
  messages: AiMessage[],
  schema: { name: string; schema: object },
  parse: (json: unknown) => T,
): Promise<T> {
  const keys = list(process.env.GROQ_API_KEYS)
  const models = list(process.env.GROQ_MODELS || DEFAULT_MODELS)
  if (keys.length === 0) throw new AiUnavailableError('GROQ_API_KEYS is missing')

  const deadline = Date.now() + TOTAL_TIMEOUT_MS

  for (const model of models) {
    for (const [index, key] of keys.entries()) {
      const keyId = `key ${index + 1}` // never log the key itself
      const pairId = `${keyId} / ${model}`
      const timeLeft = deadline - Date.now()
      if (timeLeft <= 0) throw new AiUnavailableError('Groq took too long')
      if (isPaused(keyId) || isPaused(pairId)) continue

      try {
        const response = await fetch(URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages,
            temperature: 0,
            max_completion_tokens: 900, // Qwen's free limit is 1,000 output tokens a minute
            ...(model.startsWith('openai/gpt-oss') && { reasoning_effort: 'low' }),
            response_format: { type: 'json_schema', json_schema: { ...schema, strict: true } },
          }),
          signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, timeLeft)),
        })

        if (response.ok) {
          const body = await response.json()
          return parse(JSON.parse(body.choices[0].message.content))
        }

        console.warn(`Groq ${pairId} failed with status ${response.status}`)
        if (response.status === 401) {
          pause(keyId, 10 * 60_000) // key is wrong or revoked
        } else if (response.status === 429) {
          const seconds = Number(response.headers.get('retry-after')) || 60
          pause(pairId, seconds * 1000) // quota used up for this key and model
        }
      } catch (error) {
        // Timeout, network problem or unusable answer: try the next one.
        console.warn(`Groq ${pairId} failed:`, error instanceof Error ? error.name : 'unknown error')
      }
    }
  }
  throw new AiUnavailableError('Every Groq key and model failed')
}
