import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/figtree'
import './globals.css'

export const metadata: Metadata = {
  title: 'ShifaCare Family Clinic',
  description: 'Book, move or cancel your clinic appointments by chatting.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
