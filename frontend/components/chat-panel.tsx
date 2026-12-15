'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, loadChat, sendChat } from '@/frontend/api'
import type { ChatAction, ChatMessage as Message } from '@/shared/chat'
import { ChatMessage } from './chat-message'
import { VoiceButton } from './voice-button'

const EXAMPLES = [
  'Move my appointment to Friday, same time',
  'Book the dentist on Wednesday at 4',
  'Parson busy hoon, Friday kar do',
]

// The backend is often faster than anyone can read, so each progress
// message stays on screen at least this long.
const STATUS_MS = 700
const REFRESH_MS = 5_000
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'

/** onAppointmentsChanged runs after anything that may have changed an appointment. */
export function ChatPanel({ onAppointmentsChanged }: { onAppointmentsChanged: () => void }) {
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const typedBefore = useRef('') // text already in the box when the patient starts speaking

  const latestLoad = useRef(0)
  const loading = useRef(false)

  const refresh = useCallback(async (background = false) => {
    if (background && (busyRef.current || loading.current)) return
    const request = ++latestLoad.current
    loading.current = true
    try {
      const saved = await loadChat()
      if (busyRef.current || request !== latestLoad.current) return
      // Keep the same list if nothing is new, so the chat does not scroll by itself.
      setMessages((list) => (JSON.stringify(list) === JSON.stringify(saved) ? list : saved))
    } catch (e) {
      // A failed background check is tried again soon, so it shows no error.
      if (!background && !busyRef.current && request === latestLoad.current) setError(messageOf(e))
    } finally {
      if (request === latestLoad.current) loading.current = false
    }
  }, [])

  // Load the saved chat, then keep checking: waiting list offers, reminders and
  // WhatsApp messages arrive without the patient doing anything here.
  useEffect(() => {
    void refresh()
    const check = () => {
      if (!document.hidden) void refresh(true)
    }
    const timer = setInterval(check, REFRESH_MS)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  }, [refresh])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, status, error])

  async function run(action: ChatAction, label: string) {
    if (busyRef.current) return // stops a double click sending twice
    busyRef.current = true
    setBusy(true)
    setError(null)
    setStatus('Sending...')
    const mine: Message = { id: -Date.now(), sender: 'patient', content: label, card: null, options: null }
    setMessages((list) => [...(list ?? []), mine])

    let failure: string | null = null
    let shownAt = 0
    const letStatusBeRead = async () => {
      if (shownAt) await wait(Math.max(0, STATUS_MS - (Date.now() - shownAt)))
    }
    try {
      for await (const event of sendChat(action)) {
        await letStatusBeRead()
        shownAt = 0
        if (event.type === 'status') {
          setStatus(event.text)
          shownAt = Date.now()
        } else if (event.type === 'message') {
          setMessages((list) => [...(list ?? []), event.message])
        } else if (event.type === 'appointments_changed') {
          onAppointmentsChanged()
        } else {
          failure = event.text
        }
      }
    } catch (e) {
      failure = messageOf(e)
      // Give the text back, so it does not have to be typed again.
      if (action.type === 'message') setDraft((current) => current || action.text)
    }
    setStatus(null)
    setError(failure)
    busyRef.current = false
    setBusy(false)
    // Load the saved version, so older cards show their final result.
    await refresh()
    if (failure) onAppointmentsChanged()
    inputRef.current?.focus({ preventScroll: true })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || busy) return
    setDraft('')
    void run({ type: 'message', text }, text)
  }

  return (
    <section aria-label="Chat assistant" className="flex h-full min-h-0 flex-col rounded-2xl border border-line bg-surface">
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        {messages === null && !error && <p className="text-muted">Loading your chat...</p>}
        {messages?.length === 0 && (
          <div className="max-w-lg">
            <h2 className="text-xl font-semibold">How can we help?</h2>
            <p className="mt-1 text-muted">
              Tell us what you need in English, Urdu or Roman Urdu. Nothing is booked or changed until you confirm it.
            </p>
            <div className="mt-4 flex flex-col items-start gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => {
                    setDraft(example)
                    inputRef.current?.focus()
                  }}
                  className="min-h-11 rounded-lg border border-line px-3.5 text-left hover:border-brand hover:bg-brand-soft"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}
        <ol className="flex flex-col gap-4" aria-live="polite">
          {messages?.map((message, index) => (
            <ChatMessage
              key={message.id}
              message={message}
              isLatest={index === messages.length - 1}
              disabled={busy}
              onAction={run}
            />
          ))}
        </ol>
        <div role="status">
          {status && (
            <p className="mt-4 flex items-center gap-2.5 text-muted">
              <span aria-hidden className="size-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-brand" />
              {status}
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">
            {error}
          </p>
        )}
      </div>
      <form onSubmit={submit} className="flex flex-wrap justify-end gap-2 border-t border-line p-3">
        <label htmlFor="chat-input" className="sr-only">
          Your message
        </label>
        <input
          id="chat-input"
          dir="auto"
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={500}
          autoComplete="off"
          placeholder="Type your message"
          className="min-h-11 min-w-0 flex-1 basis-full rounded-lg border border-line px-3.5 text-base sm:basis-0 placeholder:text-muted"
        />
        <VoiceButton
          disabled={busy}
          onStart={() => {
            setError(null)
            typedBefore.current = draft.trim()
          }}
          onText={(text) => setDraft(`${typedBefore.current} ${text}`.trim().slice(0, 500))}
          onProblem={setError}
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="min-h-11 rounded-lg bg-brand px-5 font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  )
}
