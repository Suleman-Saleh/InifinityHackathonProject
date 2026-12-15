'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { StatusBadge } from '@/frontend/components/status-badge'
import { apiGet, errorText } from '@/frontend/api'
import { longDate, timeOf } from '@/shared/dates'
import type { Appointment } from '@/shared/types'

/**
 * The patient's own appointments. Increase version to load them again,
 * for example when the chat sends "appointments_changed".
 */
export function MyAppointments({ version = 0 }: { version?: number }) {
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [error, setError] = useState('')
  const latest = useRef(0)

  const load = useCallback(async () => {
    const request = ++latest.current
    try {
      const data = await apiGet<{ appointments: Appointment[] }>('/api/appointments')
      if (request !== latest.current) return // a newer request has started
      setAppointments(data.appointments)
      setError('')
    } catch (e) {
      if (request === latest.current) setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, version])

  const booked = appointments?.filter((a) => a.status === 'BOOKED') ?? []
  const cancelled = appointments?.filter((a) => a.status === 'CANCELLED') ?? []

  return (
    <section aria-labelledby="my-appointments" className="rounded-xl border border-line bg-surface p-4">
      <h2 id="my-appointments" className="text-base font-bold text-ink">My appointments</h2>
      <div aria-live="polite" className="mt-3 space-y-2">
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}{' '}
            <button type="button" onClick={load} className="font-semibold underline">Try again</button>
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
      </div>
    </section>
  )
}
