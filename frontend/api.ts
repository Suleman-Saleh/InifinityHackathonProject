// Every request from the browser to the backend goes through this file.
import type { ChatAction, ChatEvent, ChatMessage } from '@/shared/chat'

/** An error whose message can be shown to the user. */
export class ApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

/** The message to show for any caught error. */
export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'

const OFFLINE = 'Could not reach the clinic. Check your internet connection and try again.'

// A request that never ends would also stop the automatic refresh.
const READ_TIMEOUT_MS = 15_000

async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(path, { cache: 'no-store', ...init })
  } catch {
    throw new ApiError(OFFLINE)
  }
  // The session ended. The login request itself also uses 401, for a wrong password.
  if (response.status === 401 && !path.startsWith('/api/auth/')) window.location.assign('/login')
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(body?.error ?? 'Something went wrong. Please try again.', response.status)
  }
  return response
}

export async function apiGet<T>(path: string): Promise<T> {
  return (await request(path, { signal: AbortSignal.timeout(READ_TIMEOUT_MS) })).json()
}

export async function apiPost<T>(path: string, body: unknown = {}): Promise<T> {
  const response = await request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return response.json()
}

export async function apiDelete(path: string): Promise<void> {
  await request(path, { method: 'DELETE' })
}

export const loadChat = async () => (await apiGet<{ messages: ChatMessage[] }>('/api/chat')).messages

/** Sends a message or button press and yields each event as the backend reports it. */
export async function* sendChat(action: ChatAction): AsyncGenerator<ChatEvent> {
  const response = await request('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(action),
  })
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += value
      const lines = buffer.split('\n')
      buffer = lines.pop()! // the last line may be incomplete
      for (const line of lines) if (line) yield JSON.parse(line)
    }
  } catch {
    throw new ApiError(OFFLINE)
  }
}
