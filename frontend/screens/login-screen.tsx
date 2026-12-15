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
  'mt-1.5 w-full rounded-lg border border-[#cbd8d3] bg-white px-3.5 py-3 text-base text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15'

const SERVICES = [
  { title: 'Appointments', detail: 'Book, move, or cancel a visit.' },
  { title: 'Clinic assistant', detail: 'Write in English, Urdu, or Roman Urdu.' },
  { title: 'Your visits', detail: 'See your upcoming appointments and updates.' },
]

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
    <main className="min-h-dvh bg-[#f1f5f2] text-ink">
      <header className="border-b border-[#dce5e0] bg-white">
        <div className="mx-auto flex h-[76px] max-w-6xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <LogoMark className="size-10" />
            <div>
              <p className="text-base font-bold leading-tight text-brand">ShifaCare</p>
              <p className="mt-0.5 text-xs text-muted">Family Clinic</p>
            </div>
          </div>
          <p className="hidden text-sm text-muted sm:block">Patient and staff sign in</p>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl items-start gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[1fr_440px] lg:items-center lg:gap-16 lg:py-16">
        <section className="max-w-xl lg:py-8">
          <p className="text-sm font-semibold text-brand">ShifaCare Family Clinic</p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Welcome. How can we help?
          </h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-muted">
            Sign in to manage your clinic visits or send a message to the care team.
          </p>

          <div className="mt-8 border-t border-[#d3dfd9]">
            {SERVICES.map((service) => (
              <div key={service.title} className="flex gap-4 border-b border-[#d3dfd9] py-4">
                <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-[#248675]" />
                <div>
                  <h2 className="text-sm font-semibold">{service.title}</h2>
                  <p className="mt-1 text-sm leading-5 text-muted">{service.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-5 text-sm text-muted">
            Clinic date <span className="font-medium text-ink">{shortDate(clinicDate)} {clinicDate.slice(0, 4)}</span>
          </p>
        </section>

        <section className="w-full rounded-xl border border-[#d6e0db] bg-white p-6 shadow-[0_8px_24px_-18px_rgba(23,48,45,0.35)] sm:p-8" aria-labelledby="sign-in-title">
          <div className="mb-6">
            <h2 id="sign-in-title" className="text-2xl font-semibold tracking-tight">Sign in</h2>
            <p className="mt-1.5 text-sm text-muted">Enter your email and password.</p>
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
              className="min-h-11 w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white transition-colors hover:bg-brand-dark disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="mt-5 text-sm text-muted">
            New patient? <Link href="/signup" className="font-semibold text-brand underline underline-offset-2">Create an account</Link>
          </p>

          <div className="my-6 border-t border-[#e0e7e3]" />
          <div>
            <h3 className="text-sm font-semibold">Demo sign in</h3>
            <p className="mt-1 text-xs leading-5 text-muted">Choose a sample patient or reception account.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.id} type="button" disabled={busy} onClick={() => loginAsDemo(account.id)}
                  className={`min-h-12 rounded-lg border border-[#d6e0db] px-3 py-2 text-left transition-colors hover:border-brand hover:bg-[#f2f7f4] disabled:opacity-60 ${account.id === 'reception' ? 'col-span-2' : ''}`}
                >
                  <span className="block text-sm font-medium">{account.label}</span>
                  <span className="mt-0.5 block text-xs text-muted">{account.role}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <footer className="mx-auto max-w-6xl px-5 pb-6 text-xs text-muted sm:px-8">
        ShifaCare Family Clinic
      </footer>
    </main>
  )
}
