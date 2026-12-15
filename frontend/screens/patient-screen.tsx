'use client'

import { useCallback, useState } from 'react'
import { AppHeader } from '@/frontend/components/app-header'
import { ChatPanel } from '@/frontend/components/chat-panel'
import { ConnectWhatsApp } from '@/frontend/components/connect-whatsapp'
import { MyAppointments } from '@/frontend/components/my-appointments'

type Props = { patientId: string; name: string; clinicDate: string; whatsApp: boolean }

export function PatientScreen({ patientId, name, clinicDate, whatsApp }: Props) {
  // Goes up after every change. My appointments reloads when it does.
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <AppHeader name={name} clinicDate={clinicDate} />
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-4 p-3 sm:p-4 lg:flex-row-reverse">
        <div className="max-h-48 shrink-0 overflow-y-auto lg:max-h-none lg:w-80">
          <MyAppointments patientId={patientId} version={version} />
          {whatsApp && <ConnectWhatsApp />}
        </div>
        <div className="min-h-0 flex-1">
          <ChatPanel onAppointmentsChanged={reload} />
        </div>
      </main>
    </div>
  )
}
