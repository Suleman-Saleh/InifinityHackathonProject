'use client'

import { useCallback, useState } from 'react'
import { ChatPanel } from '@/frontend/components/chat-panel'
import { shortDate } from '@/shared/dates'

type Props = { name: string; clinicDate: string }

export function PatientScreen({ name, clinicDate }: Props) {
  // Goes up after every change. My appointments should reload when it does.
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  return (
    <div className="flex h-dvh flex-col">
      {/* Suleman: replace this header with <AppHeader name={name} clinicDate={clinicDate} /> */}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line bg-surface px-4 py-3">
        <p className="text-lg font-semibold text-brand">ShifaCare Family Clinic</p>
        <p className="text-sm">
          Clinic date: {shortDate(clinicDate)} {clinicDate.slice(0, 4)}
          <span className="ml-4 text-muted">{name}</span>
        </p>
      </header>
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-4 p-3 sm:p-4 lg:flex-row-reverse">
        {/* Suleman: add <MyAppointments version={version} /> here */}
        <div className="hidden" data-version={version} />
        <div className="min-h-0 flex-1">
          <ChatPanel onAppointmentsChanged={reload} />
        </div>
      </main>
    </div>
  )
}
