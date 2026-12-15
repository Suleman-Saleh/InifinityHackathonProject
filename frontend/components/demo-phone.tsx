'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { apiGet, apiPost, errorText } from '@/frontend/api'

type PhoneMessage = { id: string; mine: boolean; text: string }
type Thread = { messages: PhoneMessage[] }

const CHECK_MS = 4_000
const BUBBLE = 'max-w-[88%] whitespace-pre-wrap rounded-xl px-3 py-2 text-ink [overflow-wrap:anywhere]'

/** WhatsApp writes *bold* with stars. */
const withBold = (text: string) =>
  text.split(/\*([^*\n]+)\*/).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))

/** Stands in for the patient's phone until a Twilio account is set up. */
export function DemoPhone({ code, onAnswer, onClose }: {
  /** A new linking code, typed in and ready to send. */
  code: string
  onAnswer: () => void
  onClose: () => void
}) {
  const [messages, setMessages] = useState<PhoneMessage[]>([])
  const [draft, setDraft] = useState(code)
  const [lastCode, setLastCode] = useState(code)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef<HTMLOListElement>(null)
  const sending = useRef(false)

  if (code !== lastCode) {
    setLastCode(code)
    if (code) setDraft(code)
  }

  const show = useCallback((thread: Thread) => {
    // Keep the same list if nothing is new, so it does not scroll by itself.
    setMessages((old) => (old.at(-1)?.id === thread.messages.at(-1)?.id ? old : thread.messages))
  }, [])

  // Reminders and waiting list messages arrive by themselves.
  useEffect(() => {
    const check = () =>
      apiGet<Thread>('/api/whatsapp/demo').then((thread) => {
        if (!sending.current) show(thread)
      }, () => {}) // tried again on the next check
    void check()
    const timer = setInterval(check, CHECK_MS)
    return () => clearInterval(timer)
  }, [show])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  async function send(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    setDraft('')
    setMessages((old) => [...old, { id: 'sending', mine: true, text }])
    try {
      show(await apiPost<Thread>('/api/whatsapp/demo', { text }))
      onAnswer()
    } catch (e) {
      setError(errorText(e))
      setDraft(text)
      setMessages((old) => old.filter((m) => m.id !== 'sending'))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <div
      role="region" aria-label="Demo phone"
      className="fixed inset-x-3 bottom-3 z-20 flex h-[70dvh] flex-col overflow-hidden rounded-2xl border-4 border-ink bg-page text-sm shadow-lg lg:static lg:h-80 lg:shadow-none"
    >
      <div className="flex items-center justify-between gap-2 bg-brand px-3 py-2 text-white">
        <p><b>ShifaCare Clinic</b><span className="block text-xs">Demo phone, not real WhatsApp</span></p>
        <button type="button" onClick={onClose} className="rounded-md px-2 py-1 font-semibold hover:bg-brand-dark">Close</button>
      </div>
      <ol ref={listRef} aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
        {messages.map((m) => (
          <li key={m.id} dir="auto" className={`${BUBBLE} ${m.mine ? 'self-end bg-brand-soft' : 'self-start bg-surface'}`}>
            {withBold(m.text)}
          </li>
        ))}
        {busy && <li className="self-start text-muted">Writing...</li>}
      </ol>
      {error && <p role="alert" className="px-3 pb-2 text-danger">{error}</p>}
      <form onSubmit={send} className="flex gap-2 border-t border-line bg-surface p-2">
        <label htmlFor="demo-phone-input" className="sr-only">Message from the demo phone</label>
        <input
          id="demo-phone-input" dir="auto" value={draft} onChange={(e) => setDraft(e.target.value)}
          maxLength={500} autoComplete="off" placeholder="Message"
          className="min-w-0 flex-1 rounded-full border border-line px-3 py-2 text-base text-ink lg:text-sm"
        />
        <button
          type="submit" disabled={busy || !draft.trim()} aria-label="Send from the demo phone"
          className="rounded-full bg-brand px-3 font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  )
}
