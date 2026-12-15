'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { apiPost, errorText } from '@/frontend/api'
import { LogoMark } from '@/frontend/components/logo-mark'
import { shortDate } from '@/shared/dates'

// Printed in the challenge pack, so showing these is safe.
const DEMO_PASSWORD = 'Demo123!'
const DEMO_ACCOUNTS = [
  { id: 'reception', label: 'Reception', role: 'Clinic staff' },
  { id: 'bilal', label: 'Bilal Hassan', role: 'Patient' },
  { id: 'usama', label: 'Usama Tariq', role: 'Patient' },
  { id: 'rabia', label: 'Rabia Anwar', role: 'Patient' },
  { id: 'hira', label: 'Hira Siddiqui', role: 'Patient' },
]
const FIELD =
  'mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-3 text-base text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15'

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
      <div className="w-full max-w-[440px]">
        <header className="mb-6 flex items-center gap-3 px-1">
          <LogoMark className="size-11" />
          <div>
            <p className="text-lg font-bold leading-tight text-brand">ShifaCare</p>
            <p className="mt-0.5 text-sm text-muted">Family Clinic</p>
          </div>
        </header>

        <section className="rounded-xl border border-line bg-surface p-6 shadow-sm sm:p-8">
          <div className="mb-6 border-b border-line pb-5">
            <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
            <p className="mt-1.5 text-sm text-muted">Use your clinic account to continue.</p>
            <p className="mt-3 text-sm text-muted">Clinic date: {shortDate(clinicDate)} {clinicDate.slice(0, 4)}</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium">
              Email address
              <input
                type="email" name="email" autoComplete="username" required
                placeholder="you@example.com"
                value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD}
              />
            </label>
            <label className="block text-sm font-medium">
              Password
              <input
                type="password" name="password" autoComplete="current-password" required
                placeholder="Enter your password"
                value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD}
              />
            </label>
            {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger">{error}</p>}
            <button
              type="submit" disabled={busy}
              className="min-h-11 w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="mt-5 text-sm text-muted">
            New patient? <Link href="/signup" className="font-semibold text-brand underline underline-offset-2">Create an account</Link>
          </p>
        </section>

        <section className="mt-5 rounded-xl border border-line bg-surface p-5" aria-labelledby="demo-accounts">
          <h2 id="demo-accounts" className="text-sm font-semibold">Demo accounts</h2>
          <p className="mt-1 text-sm text-muted">Choose an account to sign in.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.id} type="button" disabled={busy} onClick={() => loginAsDemo(account.id)}
                className={`min-h-12 rounded-lg border border-line px-3 py-2 text-left hover:border-brand hover:bg-brand-soft disabled:opacity-60 ${account.id === 'reception' ? 'col-span-2' : ''}`}
              >
                <span className="block text-sm font-medium">{account.label}</span>
                <span className="mt-0.5 block text-xs text-muted">{account.role}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
