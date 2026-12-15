'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { apiPost, errorText } from '@/frontend/api'
import { LogoMark } from '@/frontend/components/logo-mark'
import { shortDate } from '@/shared/dates'

// Printed in the challenge pack, so showing these is safe.
const DEMO_PASSWORD = 'Demo123!'
const DEMO_ACCOUNTS = [
  { id: 'reception', label: 'Reception' },
  { id: 'bilal', label: 'Bilal Hassan' },
  { id: 'usama', label: 'Usama Tariq' },
  { id: 'rabia', label: 'Rabia Anwar' },
  { id: 'hira', label: 'Hira Siddiqui' },
]
const FIELD =
  'mt-1 w-full rounded-md border border-line bg-surface px-3 py-2.5 text-base text-ink focus:border-brand'

export function LoginScreen({ clinicDate }: { clinicDate: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function login(withEmail: string, withPassword: string) {
    setBusy(true)
    setError('')
    try {
      const { home } = await apiPost<{ home: string }>('/api/auth/login', { email: withEmail, password: withPassword })
      window.location.assign(home)
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void login(email, password)
  }

  function loginAsDemo(id: string) {
    const demoEmail = `${id}@shifacare.example`
    setEmail(demoEmail)
    setPassword(DEMO_PASSWORD)
    void login(demoEmail, DEMO_PASSWORD)
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-page px-4 py-10 text-ink">
      <div className="w-full max-w-md">
        <LogoMark className="mb-3 size-14" />
        <h1 className="text-3xl font-bold text-brand">ShifaCare Family Clinic</h1>
        <p className="mt-1 text-ink">Log in to book, move or cancel appointments.</p>
        <p className="mt-1 text-sm text-muted">
          Clinic date: {shortDate(clinicDate)} {clinicDate.slice(0, 4)}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-line bg-surface p-5">
          <label className="block text-sm font-medium">
            Email
            <input
              type="email" name="email" autoComplete="username" required
              value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD}
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input
              type="password" name="password" autoComplete="current-password" required
              value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD}
            />
          </label>
          {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
          <button
            type="submit" disabled={busy}
            className="w-full rounded-md bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {busy ? 'Logging in...' : 'Log in'}
          </button>
        </form>
        <p className="mt-4 text-sm text-muted">
          New patient? <Link href="/signup" className="font-semibold text-brand underline">Create an account</Link>
        </p>

        <h2 className="mt-6 text-sm font-semibold text-ink">Or use a demo account</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEMO_ACCOUNTS.map((a) => (
            <button
              key={a.id} type="button" disabled={busy} onClick={() => loginAsDemo(a.id)}
              className="rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-ink hover:border-brand hover:bg-brand-soft disabled:opacity-60"
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </main>
  )
}
