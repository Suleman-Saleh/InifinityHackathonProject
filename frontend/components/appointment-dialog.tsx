'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiGet, apiPost, errorText } from '@/frontend/api'
import type { ReceptionAppointment, StaffPatient } from '@/frontend/reception-types'
import { dateOf, longDate, timeOf } from '@/shared/dates'

export type Editing =
  | { type: 'new' }
  | { type: 'move'; appointment: ReceptionAppointment }
  | { type: 'cancel'; appointment: ReceptionAppointment }

type Props = {
  editing: Editing
  doctors: { id: string; name: string }[]
  clinicDate: string
  onClose: () => void
  onSaved: () => void
}

const WALK_IN = 'walk-in'
const FIELD = 'mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-base text-ink sm:text-sm'
const TITLES = { new: 'New appointment', move: 'Move appointment', cancel: 'Cancel appointment' }

/** Reception books, moves or cancels an appointment. Nothing changes until the last button. */
export function AppointmentDialog({ editing, doctors, clinicDate, onClose, onSaved }: Props) {
  const existing = editing.type === 'new' ? null : editing.appointment
  const [patients, setPatients] = useState<StaffPatient[]>([])
  const [patient, setPatient] = useState(WALK_IN)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [reason, setReason] = useState('')
  const [doctor, setDoctor] = useState(existing?.doctorId ?? doctors[0].id)
  const [date, setDate] = useState(existing && !existing.needsNewTime ? dateOf(existing.start) : clinicDate)
  const [slots, setSlots] = useState<string[] | null>(null)
  const [start, setStart] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => dialog.current?.showModal(), [])

  useEffect(() => {
    if (editing.type !== 'new') return
    apiGet<{ patients: StaffPatient[] }>('/api/reception/patients').then((d) => setPatients(d.patients), (e) => setError(errorText(e)))
  }, [editing.type])

  // Load the free times again whenever the doctor, day or patient changes.
  const patientId = existing?.patientId ?? (patient === WALK_IN ? '' : patient)
  const appointmentId = existing?.id ?? ''
  useEffect(() => {
    if (editing.type === 'cancel' || !date) return
    let current = true
    setSlots(null)
    setStart('')
    const query = new URLSearchParams({ doctor, date })
    if (patientId) query.set('patient', patientId)
    if (appointmentId) query.set('appointment', appointmentId)
    apiGet<{ slots: string[] }>(`/api/reception/slots?${query}`).then(
      (d) => { if (current) setSlots(d.slots) },
      (e) => { if (current) { setSlots([]); setError(errorText(e)) } },
    )
    return () => { current = false }
  }, [editing.type, doctor, date, patientId, appointmentId])

  function change() {
    if (editing.type === 'cancel') return { action: 'cancel', appointmentId }
    if (editing.type === 'move') return { action: 'move', appointmentId, start }
    const booking = { doctorId: doctor, start, reason: reason.trim() || undefined }
    return patient === WALK_IN
      ? { action: 'book_walk_in', name, phone: phone.trim() || undefined, ...booking }
      : { action: 'book', patientId: patient, ...booking }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (editing.type !== 'cancel' && !start) {
      setError('Please choose a time.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await apiPost('/api/reception/changes', change())
      onSaved()
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog} onClose={onClose} aria-labelledby="dialog-title"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-5 text-ink shadow-xl backdrop:bg-ink/40"
    >
      <form onSubmit={save} className="space-y-4">
        <h2 id="dialog-title" className="text-lg font-bold">{TITLES[editing.type]}</h2>

        {existing && (
          <p className="text-sm">
            <b>{existing.patientName}</b> with {existing.doctorName}<br />
            {longDate(existing.start)} at {timeOf(existing.start)}
          </p>
        )}

        {editing.type === 'new' && (
          <>
            <label className="block text-sm font-medium">
              Patient
              <select value={patient} onChange={(e) => setPatient(e.target.value)} className={FIELD}>
                <option value={WALK_IN}>New walk-in patient</option>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.name}{p.phone ? `, ${p.phone}` : ''}</option>)}
              </select>
            </label>
            {patient === WALK_IN && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Name
                  <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} autoComplete="off" className={FIELD} />
                </label>
                <label className="block text-sm font-medium">
                  Phone (optional)
                  <input
                    type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} autoComplete="off" className={FIELD}
                  />
                </label>
              </div>
            )}
          </>
        )}

        {editing.type !== 'cancel' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {editing.type === 'new' && (
                <label className="block text-sm font-medium">
                  Doctor
                  <select value={doctor} onChange={(e) => setDoctor(e.target.value)} className={FIELD}>
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </label>
              )}
              <label className="block text-sm font-medium">
                Date
                <input type="date" value={date} min={clinicDate} required onChange={(e) => setDate(e.target.value)} className={FIELD} />
              </label>
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Free times</legend>
              <div className="mt-1.5 flex min-h-10 flex-wrap items-center gap-2" aria-live="polite">
                {!date ? <p className="text-sm text-muted">Choose a date.</p>
                  : slots === null ? <p className="text-sm text-muted">Checking...</p>
                  : slots.length === 0 ? <p className="text-sm text-muted">No free times on this day.</p>
                  : slots.map((s) => (
                    <button
                      key={s} type="button" aria-pressed={start === s} onClick={() => { setStart(s); setError('') }}
                      className={`rounded-md border px-3 py-2 text-sm font-semibold tabular-nums ${
                        start === s ? 'border-brand bg-brand text-white' : 'border-line text-ink hover:border-brand hover:bg-brand-soft'
                      }`}
                    >
                      {timeOf(s)}
                    </button>
                  ))}
              </div>
            </fieldset>
          </>
        )}

        {editing.type === 'new' && (
          <label className="block text-sm font-medium">
            Reason (optional)
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} autoComplete="off" className={FIELD} />
          </label>
        )}
        {existing && <p className="text-sm text-muted">If the patient uses the app, they will be told in their chat.</p>}
        {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-md border border-line px-4 py-2 text-sm font-semibold hover:bg-page disabled:opacity-60">
            {editing.type === 'cancel' ? 'Keep appointment' : 'Close'}
          </button>
          <button
            type="submit" disabled={busy}
            className={`rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
              editing.type === 'cancel' ? 'bg-danger hover:opacity-90' : 'bg-brand hover:bg-brand-dark'
            }`}
          >
            {busy ? 'Saving...'
              : editing.type === 'cancel' ? 'Yes, cancel it'
              : !start ? (editing.type === 'move' ? 'Move' : 'Book')
              : `${editing.type === 'move' ? 'Move to' : 'Book'} ${longDate(start)}, ${timeOf(start)}`}
          </button>
        </div>
      </form>
    </dialog>
  )
}
