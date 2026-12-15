'use client'

import { useState } from 'react'
import { apiPost, errorText } from '@/frontend/api'
import type { ReminderResult } from '@/shared/types'

const people = (n: number) => `${n} ${n === 1 ? 'patient' : 'patients'}`

function describe({ sent, failed, notConnected }: ReminderResult): string {
  const parts = []
  if (sent) parts.push(`Reminded ${people(sent)}.`)
  if (failed) parts.push(`Could not reach ${people(failed)}. Try again.`)
  if (notConnected) parts.push(`Not on WhatsApp: ${people(notConnected)}.`)
  return parts.join(' ') || 'No reminders left to send.'
}

/** Sends WhatsApp reminders for appointments later today and tomorrow. */
export function RemindersButton() {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')

  async function send() {
    setBusy(true)
    setResult('')
    try {
      setResult(describe(await apiPost<ReminderResult>('/api/reception/reminders')))
    } catch (e) {
      setResult(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
      {result && <span className="text-ink">{result}</span>}
      <button
        type="button" onClick={send} disabled={busy}
        className="rounded-md border border-line bg-surface px-3 py-2 font-semibold text-brand hover:bg-brand-soft disabled:opacity-60"
      >
        {busy ? 'Sending...' : 'Send WhatsApp reminders'}
      </button>
    </div>
  )
}
