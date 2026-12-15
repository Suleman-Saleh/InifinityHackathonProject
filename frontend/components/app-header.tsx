'use client'

import { useState } from 'react'
import { apiPost, errorText } from '@/frontend/api'
import { LogoMark } from '@/frontend/components/logo-mark'
import { shortDate } from '@/shared/dates'

export function AppHeader({ name, clinicDate }: { name: string; clinicDate: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function logout() {
    setBusy(true)
    setError('')
    try {
      await apiPost('/api/auth/logout')
      // A full page load clears everything the last user saw.
      window.location.assign('/login')
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <p className="flex items-center gap-2 text-lg font-bold text-brand">
          <LogoMark className="size-7" />
          ShifaCare
        </p>
        <p className="rounded-md bg-brand-soft px-2.5 py-1 text-sm font-medium text-brand-dark">
          Clinic date: {shortDate(clinicDate)} {clinicDate.slice(0, 4)}
        </p>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span className="font-medium text-ink">{name}</span>
          <button
            type="button"
            onClick={logout}
            disabled={busy}
            className="rounded-md border border-line px-3 py-1.5 font-medium text-ink hover:bg-page disabled:opacity-50"
          >
            {busy ? 'Logging out...' : 'Log out'}
          </button>
        </div>
        {error && <p role="alert" className="w-full text-sm text-danger">{error}</p>}
      </div>
    </header>
  )
}
