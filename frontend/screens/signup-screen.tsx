'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { apiPost, errorText } from '@/frontend/api'
import { LogoMark } from '@/frontend/components/logo-mark'

const FIELD =
  'mt-1 w-full rounded-md border border-line bg-surface px-3 py-2.5 text-base text-ink focus:border-brand'

/** New patients only. Reception and doctor accounts cannot be created here. */
export function SignupScreen() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { home } = await apiPost<{ home: string }>('/api/auth/signup', { name, email, password })
      window.location.assign(home)
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-page px-4 py-10 text-ink">
      <div className="w-full max-w-md">
        <LogoMark className="mb-3 size-14" />
        <h1 className="text-3xl font-bold text-brand">Create a patient account</h1>
        <p className="mt-1 text-ink">Book, move or cancel appointments at ShifaCare Family Clinic.</p>

        <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-line bg-surface p-5">
          <p className="rounded-md bg-wait-soft px-3 py-2 text-sm text-wait">
            This is a demo clinic with a public reception login, so others can see the name you enter. Please do not use
            real details or a password you use elsewhere.
          </p>
          <label className="block text-sm font-medium">
            Full name
            <input
              name="name" autoComplete="name" required minLength={2} maxLength={80}
              value={name} onChange={(e) => setName(e.target.value)} className={FIELD}
            />
          </label>
          <label className="block text-sm font-medium">
            Email
            <input
              type="email" name="email" autoComplete="username" required maxLength={254}
              value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD}
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input
              type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={128}
              aria-describedby="password-hint" value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD}
            />
            <span id="password-hint" className="mt-1 block font-normal text-muted">At least 8 characters</span>
          </label>
          {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
          <button
            type="submit" disabled={busy}
            className="w-full rounded-md bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {busy ? 'Creating your account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-4 text-sm text-muted">
          Already have an account? <Link href="/login" className="font-semibold text-brand underline">Log in</Link>
        </p>
      </div>
    </main>
  )
}
