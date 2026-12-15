'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AppHeader } from '@/frontend/components/app-header'
import { AppointmentDialog, type Editing } from '@/frontend/components/appointment-dialog'
import { AppointmentsTable } from '@/frontend/components/appointments-table'
import { ChangeHistory } from '@/frontend/components/change-history'
import { Closures } from '@/frontend/components/closures'
import { DayBoard } from '@/frontend/components/day-board'
import { RemindersButton } from '@/frontend/components/reminders-button'
import { ResetButton } from '@/frontend/components/reset-button'
import { WaitingList } from '@/frontend/components/waiting-list'
import { mondayOf, WeekCalendar } from '@/frontend/components/week-calendar'
import type { DoctorDay, HistoryEntry, ReceptionAppointment, WaitingPatient } from '@/frontend/reception-types'
import { apiGet, errorText } from '@/frontend/api'
import { addDays, longDate, shortDate } from '@/shared/dates'
import type { Closure } from '@/shared/types'

const REFRESH_MS = 5_000
const CARD = 'rounded-xl border border-line bg-surface'
const SMALL_BUTTON = 'rounded-md border border-line px-3 py-2 text-sm font-medium hover:bg-page'
const FIELD = 'mt-1 block rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink'

type Props = {
  name: string
  clinicDate: string
  doctors: { id: string; name: string }[]
  whatsApp: boolean
}
type Data = { appointments: ReceptionAppointment[]; history: HistoryEntry[]; board: DoctorDay[]; waiting: WaitingPatient[]; closures: Closure[] }

export function ReceptionScreen({ name, clinicDate, doctors, whatsApp }: Props) {
  const [doctor, setDoctor] = useState('')
  const [date, setDate] = useState('')
  const [view, setView] = useState<'list' | 'week'>('list')
  const [monday, setMonday] = useState(mondayOf(clinicDate))
  const [boardDate, setBoardDate] = useState(clinicDate)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Editing | null>(null)
  const latest = useRef(0)
  const loading = useRef(false)

  const load = useCallback(async (background = false) => {
    // On a slow connection, let the running request finish. Starting another
    // one every time would mean no answer is ever shown.
    if (background && loading.current) return
    const request = ++latest.current
    loading.current = true
    const filters = new URLSearchParams()
    if (doctor) filters.set('doctor', doctor)
    // The week view needs every day, so it ignores the date filter.
    if (date && view === 'list') filters.set('date', date)
    try {
      const [a, h, b, w, c] = await Promise.all([
        apiGet<{ appointments: ReceptionAppointment[] }>(`/api/reception/appointments?${filters}`),
        apiGet<{ history: HistoryEntry[] }>('/api/reception/history'),
        apiGet<{ board: DoctorDay[] }>(`/api/reception/day?date=${boardDate}`),
        apiGet<{ waiting: WaitingPatient[] }>('/api/reception/waitlist'),
        apiGet<{ closures: Closure[] }>('/api/reception/closures'),
      ])
      if (request !== latest.current) return // a newer request has started
      setData({ appointments: a.appointments, history: h.history, board: b.board, waiting: w.waiting, closures: c.closures })
      setError('')
    } catch (e) {
      if (request === latest.current) setError(errorText(e))
    } finally {
      if (request === latest.current) loading.current = false
    }
  }, [doctor, date, view, boardDate])

  useEffect(() => {
    void load()
    // Changes made by patients appear without reloading the page.
    const timer = setInterval(() => {
      if (!document.hidden) void load(true)
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  function filterByDate(value: string) {
    setDate(value)
    if (value) {
      setBoardDate(value)
      setMonday(mondayOf(value))
    }
  }

  return (
    <div className="min-h-dvh bg-page text-ink">
      <AppHeader name={name} clinicDate={clinicDate} />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Reception</h1>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button" onClick={() => setEditing({ type: 'new' })}
              className="rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              New appointment
            </button>
            {whatsApp && <RemindersButton />}
            <ResetButton onReset={load} />
          </div>
        </div>
        {error && (
          <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}{' '}
            <button type="button" onClick={() => load()} className="font-semibold underline">Try again</button>
          </p>
        )}

        <section className={CARD} aria-labelledby="all-appointments">
          <div className="flex flex-wrap items-end gap-4 border-b border-line p-4">
            <h2 id="all-appointments" className="self-center text-base font-bold">All appointments</h2>
            <div role="group" aria-label="View" className="mr-auto flex self-center rounded-md border border-line p-0.5">
              {(['list', 'week'] as const).map((option) => (
                <button
                  key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}
                  className={`rounded px-3 py-1.5 text-sm font-medium ${view === option ? 'bg-brand text-white' : 'hover:bg-page'}`}
                >
                  {option === 'list' ? 'List' : 'Week'}
                </button>
              ))}
            </div>
            <label className="text-sm font-medium">
              Doctor
              <select value={doctor} onChange={(e) => setDoctor(e.target.value)} className={FIELD}>
                <option value="">All doctors</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            {view === 'list' && (
              <label className="text-sm font-medium">
                Date
                <input type="date" value={date} onChange={(e) => filterByDate(e.target.value)} className={FIELD} />
              </label>
            )}
            {(doctor || (date && view === 'list')) && (
              <button
                type="button" onClick={() => { setDoctor(''); setDate('') }}
                className="rounded-md px-3 py-2 text-sm font-semibold text-brand hover:bg-brand-soft"
              >
                Clear filters
              </button>
            )}
          </div>
          {view === 'week' && (
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <p className="mr-auto text-sm font-semibold" aria-live="polite">
                {shortDate(monday)} to {shortDate(addDays(monday, 4))} {addDays(monday, 4).slice(0, 4)}
              </p>
              <button type="button" onClick={() => setMonday(addDays(monday, -7))} className={SMALL_BUTTON}>Previous week</button>
              <button type="button" onClick={() => setMonday(mondayOf(clinicDate))} className={SMALL_BUTTON}>This week</button>
              <button type="button" onClick={() => setMonday(addDays(monday, 7))} className={SMALL_BUTTON}>Next week</button>
            </div>
          )}
          {data
            ? view === 'week'
              ? <WeekCalendar monday={monday} clinicDate={clinicDate} appointments={data.appointments} />
              : (
              <AppointmentsTable
                appointments={data.appointments}
                onMove={(appointment) => setEditing({ type: 'move', appointment })}
                onCancel={(appointment) => setEditing({ type: 'cancel', appointment })}
              />
            )
            : <p className="px-4 py-8 text-center text-sm text-muted">{error ? 'Appointments could not be loaded.' : 'Loading appointments...'}</p>}
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <section className={`${CARD} p-4`} aria-labelledby="change-history">
              <h2 id="change-history" className="mb-2 text-base font-bold">Change history</h2>
              {data && <ChangeHistory history={data.history} />}
            </section>
            <section className={`${CARD} p-4`} aria-labelledby="waiting-list">
              <h2 id="waiting-list" className="mb-2 text-base font-bold">Waiting list</h2>
              {data && <WaitingList waiting={data.waiting} />}
            </section>
            <section className={`${CARD} p-4`} aria-labelledby="closures">
              <h2 id="closures" className="mb-2 text-base font-bold">Leave and holidays</h2>
              {data && <Closures closures={data.closures} doctors={doctors} clinicDate={clinicDate} onChanged={load} />}
            </section>
          </div>
          <section className={`${CARD} p-4`} aria-labelledby="day-board">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="day-board" className="text-base font-bold">Free and booked slots</h2>
                <p className="text-sm text-muted">{longDate(boardDate)}</p>
              </div>
              <input
                type="date" aria-label="Day to show" value={boardDate}
                onChange={(e) => e.target.value && setBoardDate(e.target.value)} className={FIELD}
              />
            </div>
            {data && <DayBoard board={data.board} />}
          </section>
        </div>
      </main>
      {editing && (
        <AppointmentDialog
          editing={editing} doctors={doctors} clinicDate={clinicDate}
          onClose={() => setEditing(null)} onSaved={load}
        />
      )}
    </div>
  )
}
