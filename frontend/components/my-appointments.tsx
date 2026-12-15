'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { StatusBadge } from '@/frontend/components/status-badge'
import { ApiError, apiDelete, apiGet, errorText } from '@/frontend/api'
import { longDate, timeOf } from '@/shared/dates'
import type { Appointment, WaitEntry } from '@/shared/types'

const REFRESH_MS = 5_000

type Props = {
  patientId: string
  /** Increase this to load again at once, for example after a chat confirmation. */
  version?: number
}

/** The patient's own appointments. Also picks up changes made in other tabs or on other devices. */
export function MyAppointments({ patientId, version = 0 }: Props) {
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [waiting, setWaiting] = useState<WaitEntry[]>([])
  const [error, setError] = useState('')
  const latest = useRef(0)
  const loading = useRef(false)

  const load = useCallback(async (background = false) => {
    // On a slow connection, let the running request finish.
    if (background && loading.current) return
    const request = ++latest.current
    loading.current = true
    try {
      const data = await apiGet<{ patientId: string; appointments: Appointment[]; waiting: WaitEntry[] }>('/api/appointments')
      if (request !== latest.current) return // a newer request has started
      // Another account logged in from this browser: open that account's page
      // instead of showing its data under this patient's name.
      if (data.patientId !== patientId) return window.location.assign('/')
      setAppointments(data.appointments)
      setWaiting(data.waiting)
      setError('')
    } catch (e) {
      if (request !== latest.current) return
      if (e instanceof ApiError && e.status === 403) return window.location.assign('/')
      // A failed background refresh keeps the last known list and tries again soon.
      if (!background) setError(errorText(e))
    } finally {
      if (request === latest.current) loading.current = false
    }
  }, [patientId])

  useEffect(() => {
    void load()
  }, [load, version])

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void load(true)
    }
    const timer = setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [load])

  async function leave(id: string) {
    try {
      await apiDelete(`/api/waitlist?id=${id}`)
      await load()
    } catch (e) {
      setError(errorText(e))
    }
  }

  const booked = appointments?.filter((a) => a.status === 'BOOKED') ?? []
  const cancelled = appointments?.filter((a) => a.status === 'CANCELLED') ?? []

  return (
    <section aria-labelledby="my-appointments" className="rounded-xl border border-line bg-surface p-4">
      <h2 id="my-appointments" className="text-base font-bold text-ink">My appointments</h2>
      <div aria-live="polite" className="mt-3 space-y-2">
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}{' '}
            <button type="button" onClick={() => load()} className="font-semibold underline">Try again</button>
          </p>
        )}
        {!appointments && !error && <p className="text-sm text-muted">Loading your appointments...</p>}
        {appointments && booked.length === 0 && (
          <p className="text-sm text-muted">You have no booked appointments.</p>
        )}
        {[...booked, ...cancelled].map((a) => (
          <article
            key={a.id}
            className={`rounded-lg border p-3 ${
              a.status === 'BOOKED' ? 'border-brand bg-brand-soft' : 'border-line bg-page'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-ink">{a.doctorName}</p>
              <StatusBadge status={a.status} />
            </div>
            <p className={`mt-1 text-sm text-ink ${a.status === 'CANCELLED' ? 'line-through' : ''}`}>
              {longDate(a.start)} at {timeOf(a.start)}
            </p>
          </article>
        ))}
        {waiting.length > 0 && <h3 className="pt-2 text-sm font-semibold text-ink">Waiting for</h3>}
        {waiting.map((w) => (
          <div key={w.id} className="flex items-start justify-between gap-2 rounded-lg border border-dashed border-line p-3 text-sm">
            <div>
              <p className="font-medium text-ink">{w.doctorName}</p>
              <p className="text-muted">{longDate(w.start)} at {timeOf(w.start)}</p>
            </div>
            <button
              type="button" onClick={() => leave(w.id)} className="shrink-0 font-semibold text-brand underline"
              aria-label={`Leave the waiting list for ${w.doctorName}, ${longDate(w.start)} at ${timeOf(w.start)}`}
            >
              Leave
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
