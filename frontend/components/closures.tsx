'use client'

import { useState, type FormEvent } from 'react'
import { apiDelete, apiPost, errorText } from '@/frontend/api'
import { shortDate } from '@/shared/dates'
import type { Closure } from '@/shared/types'

const CLINIC = 'clinic'
const FIELD = 'mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-base text-ink sm:text-sm'

type Props = {
  closures: Closure[]
  doctors: { id: string; name: string }[]
  clinicDate: string
  onChanged: () => void
}

/** Days when a doctor, or the whole clinic, takes no appointments. */
export function Closures({ closures, doctors, clinicDate, onChanged }: Props) {
  const [who, setWho] = useState(doctors[0].id)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true)
    setError('')
    try {
      await work()
      onChanged()
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const saved = await run(() => apiPost('/api/reception/closures', {
      doctorId: who === CLINIC ? null : who, from, to: to || from, reason,
    }))
    if (!saved) return
    setFrom('')
    setTo('')
    setReason('')
  }

  return (
    <div className="space-y-4">
      {closures.length === 0 ? (
        <p className="text-sm text-muted">No leave or holidays planned.</p>
      ) : (
        <ul className="divide-y divide-line">
          {closures.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div>
                <p className="font-medium text-ink">{c.doctorName ?? 'Whole clinic'}</p>
                <p className="text-muted">
                  {shortDate(c.from)}{c.to !== c.from && ` to ${shortDate(c.to)}`}{c.reason && `, ${c.reason}`}
                </p>
              </div>
              <button
                type="button" disabled={busy} onClick={() => run(() => apiDelete(`/api/reception/closures?id=${c.id}`))}
                aria-label={`Remove ${c.doctorName ?? 'clinic holiday'}, ${shortDate(c.from)}`}
                className="shrink-0 font-semibold text-brand underline disabled:opacity-60"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Who
          <select value={who} onChange={(e) => setWho(e.target.value)} className={FIELD}>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            <option value={CLINIC}>Whole clinic (holiday)</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Reason (optional)
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={100} autoComplete="off" className={FIELD} />
        </label>
        <label className="text-sm font-medium">
          First day
          <input type="date" value={from} min={clinicDate} required onChange={(e) => setFrom(e.target.value)} className={FIELD} />
        </label>
        <label className="text-sm font-medium">
          Last day
          <input type="date" value={to} min={from || clinicDate} onChange={(e) => setTo(e.target.value)} className={FIELD} />
        </label>
        {error && <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p>}
        <button type="submit" disabled={busy} className="justify-self-start rounded-md border border-line px-3 py-2 text-sm font-semibold text-brand hover:bg-brand-soft disabled:opacity-60">
          {busy ? 'Saving...' : 'Add'}
        </button>
      </form>
    </div>
  )
}
