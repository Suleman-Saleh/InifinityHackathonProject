'use client'

import { useState } from 'react'
import { apiPost, errorText } from '@/frontend/api'

/** Asks once more on the page, then restores the demo data. */
export function ResetButton({ onReset }: { onReset: () => void }) {
  const [step, setStep] = useState<'idle' | 'asking' | 'busy' | 'done'>('idle')
  const [error, setError] = useState('')

  async function reset() {
    setStep('busy')
    setError('')
    try {
      await apiPost('/api/reception/reset')
      setStep('done')
      onReset()
    } catch (e) {
      setError(errorText(e))
      setStep('idle')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
      {step === 'asking' || step === 'busy' ? (
        <>
          <span className="text-ink">Delete all appointments and chats, and restore the demo data?</span>
          <button
            type="button"
            onClick={reset}
            disabled={step === 'busy'}
            className="rounded-md bg-danger px-3 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {step === 'busy' ? 'Resetting...' : 'Yes, reset'}
          </button>
          <button
            type="button"
            onClick={() => setStep('idle')}
            disabled={step === 'busy'}
            className="rounded-md border border-line bg-surface px-3 py-2 font-medium text-ink hover:bg-page disabled:opacity-60"
          >
            Keep data
          </button>
        </>
      ) : (
        <>
          {step === 'done' && <span className="font-medium text-brand">Demo data restored.</span>}
          {error && <span role="alert" className="text-danger">{error}</span>}
          <button
            type="button"
            onClick={() => setStep('asking')}
            className="rounded-md border border-danger bg-surface px-3 py-2 font-semibold text-danger hover:bg-danger-soft"
          >
            Reset demo data
          </button>
        </>
      )}
    </div>
  )
}
