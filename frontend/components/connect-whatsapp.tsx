'use client'

import { useEffect, useState } from 'react'
import { apiDelete, apiGet, apiPost, errorText } from '@/frontend/api'

type Invite = { message: string; url: string; number: string; joinMessage: string | null }

const CHECK_MS = 4_000
const BUTTON = 'rounded-md border border-line px-3 py-2 text-sm font-semibold text-brand hover:bg-brand-soft disabled:opacity-60'

/** Connects the patient's own WhatsApp number to this account. */
export function ConnectWhatsApp() {
  const [phone, setPhone] = useState<string | null>()
  const [invite, setInvite] = useState<Invite | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // While a code is shown, keep checking whether the patient has sent it.
  useEffect(() => {
    const check = () =>
      apiGet<{ phone: string | null }>('/api/whatsapp/link').then((data) => {
        setPhone(data.phone)
        if (data.phone) setInvite(null)
      }, () => {}) // tried again on the next check
    void check()
    if (!invite) return
    const timer = setInterval(check, CHECK_MS)
    return () => clearInterval(timer)
  }, [invite])

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const connect = () => run(async () => setInvite(await apiPost<Invite>('/api/whatsapp/link')))
  const disconnect = () => run(async () => {
    await apiDelete('/api/whatsapp/link')
    setPhone(null)
  })

  return (
    <section aria-labelledby="whatsapp" className="mt-4 rounded-xl border border-line bg-surface p-4">
      <h2 id="whatsapp" className="text-base font-bold text-ink">WhatsApp</h2>
      <div aria-live="polite" className="mt-2 space-y-3 text-sm text-muted">
        {error && <p role="alert" className="text-danger">{error}</p>}
        {phone ? (
          <>
            <p>Connected to {phone}. You can book there and get reminders.</p>
            <button type="button" onClick={disconnect} disabled={busy} className={BUTTON}>Disconnect</button>
          </>
        ) : invite ? (
          <>
            {invite.joinMessage && (
              <p>First send <b className="text-ink">{invite.joinMessage}</b> to <b className="text-ink">{invite.number}</b> on WhatsApp.</p>
            )}
            <p>{invite.joinMessage ? 'Then send' : 'Send'} <b className="text-ink">{invite.message}</b> within 10 minutes.</p>
            <a href={invite.url} target="_blank" rel="noreferrer" className={`inline-block ${BUTTON}`}>Open WhatsApp</a>
          </>
        ) : (
          <>
            <p>Book and get reminders on your phone.</p>
            <button type="button" onClick={connect} disabled={busy || phone === undefined} className={BUTTON}>Connect WhatsApp</button>
          </>
        )}
      </div>
    </section>
  )
}
