'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { apiPost, errorText } from '@/frontend/api'
import { LogoMark } from '@/frontend/components/logo-mark'
import { shortDate } from '@/shared/dates'

// Printed in the challenge pack, so showing these is safe.
const DEMO_PASSWORD = 'Demo123!'
const DEMO_ACCOUNTS = [
  { id: 'reception', label: 'Reception', role: 'Clinic team' },
  { id: 'bilal', label: 'Bilal Hassan', role: 'Patient' },
  { id: 'usama', label: 'Usama Tariq', role: 'Patient' },
  { id: 'rabia', label: 'Rabia Anwar', role: 'Patient' },
  { id: 'hira', label: 'Hira Siddiqui', role: 'Patient' },
]
const FIELD =
  'mt-1.5 w-full rounded-xl border border-line bg-white px-4 py-3 text-base text-ink transition placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10'

const BENEFITS = [
  ['01', 'A simpler way to book', 'Ask for an appointment in your own words.'],
  ['02', 'You stay in control', 'Review every change before you confirm it.'],
  ['03', 'English, Urdu or Roman Urdu', 'Choose whichever feels most comfortable.'],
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
    <main className="min-h-dvh bg-[#edf4f1] p-3 text-ink sm:p-5 lg:p-8">
      <div className="mx-auto grid min-h-[calc(100dvh-1.5rem)] w-full max-w-6xl overflow-hidden rounded-[2rem] bg-white shadow-[0_24px_80px_-36px_rgba(19,62,54,0.35)] sm:min-h-[calc(100dvh-2.5rem)] lg:grid-cols-2">
        <section className="relative isolate flex min-h-[330px] flex-col overflow-hidden bg-[#07594f] px-6 py-7 text-white sm:px-10 sm:py-9 lg:min-h-full lg:px-12 lg:py-12">
          <div aria-hidden="true" className="absolute -right-24 -top-28 -z-10 size-80 rounded-full border-[1px] border-white/10 sm:size-[26rem]" />
          <div aria-hidden="true" className="absolute -right-12 -top-16 -z-10 size-56 rounded-full border-[1px] border-white/10 sm:size-80" />
          <div aria-hidden="true" className="absolute -bottom-36 -left-24 -z-10 size-80 rounded-full bg-[#3fb59d]/15 blur-2xl" />

          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-white shadow-sm">
              <LogoMark className="size-8" />
            </span>
            <div>
              <p className="font-bold tracking-tight">ShifaCare</p>
              <p className="text-xs text-white/70">Family Clinic</p>
            </div>
          </div>

          <div className="my-auto max-w-lg py-9 lg:py-16">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-white/90">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[#79dfc7]" />
              A LITTLE EASIER, EVERY VISIT
            </p>
            <h1 className="max-w-md text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
              Your care, made simpler.
            </h1>
            <p className="mt-4 max-w-md text-base leading-7 text-white/75 sm:text-lg">
              Book and manage clinic visits with a helpful assistant, at your pace and in your language.
            </p>

            <ul className="mt-8 space-y-4 sm:mt-10">
              {BENEFITS.map(([number, title, detail]) => (
                <li key={number} className="flex items-start gap-3.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-xs font-semibold text-[#a8ead9]">
                    {number}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="mt-0.5 block text-sm leading-5 text-white/65">{detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-white/55">Thoughtful care starts with a conversation.</p>
        </section>

        <section className="flex items-center justify-center px-5 py-9 sm:px-10 sm:py-12 lg:px-12">
          <div className="w-full max-w-md">
            <div className="mb-7">
              <p className="text-sm font-semibold text-brand">Welcome to ShifaCare</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight">Log in to continue</h2>
              <p className="mt-2 text-sm leading-6 text-muted">Use your account to manage appointments and chat with the clinic.</p>
              <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#edf4f1] px-3 py-1.5 text-xs font-medium text-[#385b54]">
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="size-4">
                  <rect x="3.25" y="4.75" width="13.5" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M6.5 2.75v4M13.5 2.75v4M3.5 8.25h13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                Clinic date: {shortDate(clinicDate)} {clinicDate.slice(0, 4)}
              </p>
            </div>

            <form onSubmit={submit} className="space-y-4">
              <label className="block text-sm font-semibold">
                Email address
                <input
                  type="email" name="email" autoComplete="username" required
                  placeholder="you@example.com"
                  value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD}
                />
              </label>
              <label className="block text-sm font-semibold">
                Password
                <input
                  type="password" name="password" autoComplete="current-password" required
                  placeholder="Enter your password"
                  value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD}
                />
              </label>
              {error && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{error}</p>}
              <button
                type="submit" disabled={busy}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-semibold text-white shadow-sm transition hover:bg-brand-dark focus-visible:outline-offset-4 disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? 'Logging in...' : 'Log in'}
                {!busy && (
                  <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="size-4">
                    <path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </form>

            <p className="mt-4 text-sm text-muted">
              New patient? <Link href="/signup" className="font-semibold text-brand underline">Create an account</Link>
            </p>

            <div className="my-7 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-line" />
              <span className="text-xs font-medium text-muted">OR TRY A DEMO ACCOUNT</span>
              <span className="h-px flex-1 bg-line" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.id} type="button" disabled={busy} onClick={() => loginAsDemo(account.id)}
                  className={`group min-h-14 rounded-xl border border-line px-3 py-2.5 text-left transition hover:border-brand/50 hover:bg-[#f3f8f6] disabled:opacity-60 ${account.id === 'reception' ? 'col-span-2 flex items-center justify-between bg-[#f8fbfa]' : ''}`}
                >
                  <span className="block text-sm font-semibold text-ink">{account.label}</span>
                  <span className={`mt-0.5 block text-xs text-muted ${account.id === 'reception' ? 'group-hover:text-brand' : ''}`}>
                    {account.role}{account.id === 'reception' ? ' - Sign in' : ''}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-center text-xs leading-5 text-muted">Demo accounts sign in with one tap.</p>
          </div>
        </section>
      </div>
    </main>
  )
}
