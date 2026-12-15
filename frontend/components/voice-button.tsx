'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

// Browsers do not share one standard type for this yet, so this is the part we use.
type Recognition = {
  lang: string
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionClass = new () => Recognition

function findRecognition(): RecognitionClass | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

const NOTHING_HEARD = "I didn't hear anything. Check that the right microphone is selected, or type your message."

function explain(error: string): string | null {
  if (error === 'aborted') return null
  if (error === 'not-allowed' || error === 'service-not-allowed') {
    return 'Microphone access is blocked. Allow it in your browser, or type your message.'
  }
  if (error === 'no-speech') return NOTHING_HEARD
  if (error === 'audio-capture') return 'No microphone was found. Please type your message.'
  return 'Voice input is not available right now. Please type your message.'
}

type Props = {
  disabled: boolean
  /** Called while the patient speaks, with everything heard so far. Nothing is sent automatically. */
  onText: (text: string) => void
  onStart: () => void
  onProblem: (message: string) => void
}

const LANGUAGES = {
  en: { code: 'en-US', label: 'EN', name: 'English' },
  ur: { code: 'ur-PK', label: 'اردو', name: 'Urdu' },
}

/** Turns English or Urdu speech into text. Hidden in browsers that cannot do it. */
export function VoiceButton({ disabled, onText, onStart, onProblem }: Props) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [language, setLanguage] = useState<keyof typeof LANGUAGES>('en')
  const other = language === 'en' ? 'ur' : 'en'
  const active = useRef<Recognition | null>(null)

  useEffect(() => setSupported(Boolean(findRecognition())), [])

  // Forget the recording first, so late results cannot change the text box.
  const discard = useCallback(() => {
    const recognition = active.current
    active.current = null
    recognition?.abort()
    setListening(false)
  }, [])

  // Sending a message, or leaving the page, ends the recording.
  useEffect(() => {
    if (disabled) discard()
  }, [disabled, discard])
  useEffect(() => discard, [discard])

  function start() {
    const Recognition = findRecognition()
    if (!Recognition) return
    const recognition = new Recognition()
    recognition.lang = LANGUAGES[language].code
    recognition.interimResults = true
    let answered = false // text or an error has been shown
    recognition.onresult = (event) => {
      if (active.current !== recognition) return
      answered = true
      onText(Array.from(event.results, (result) => result[0].transcript).join(' ').replace(/\s+/g, ' ').trim())
    }
    recognition.onerror = (event) => {
      if (active.current !== recognition) return
      answered = true
      const message = explain(event.error)
      if (message) onProblem(message)
    }
    recognition.onend = () => {
      if (active.current !== recognition) return
      active.current = null
      setListening(false)
      // Some browsers stop without hearing anything and without an error.
      if (!answered) onProblem(NOTHING_HEARD)
    }
    active.current = recognition
    onStart()
    try {
      recognition.start()
      setListening(true)
    } catch {
      active.current = null
      onProblem('Voice input is not available right now. Please type your message.')
    }
  }

  if (!supported) return null
  const label = listening ? 'Stop listening' : `Speak your message in ${LANGUAGES[language].name}`
  return (
    <>
      <button
        type="button"
        disabled={disabled || listening}
        onClick={() => setLanguage(other)}
        aria-label={`Voice language is ${LANGUAGES[language].name}. Switch to ${LANGUAGES[other].name}`}
        title={`Voice language: ${LANGUAGES[language].name}. Press to switch to ${LANGUAGES[other].name}`}
        className="size-11 shrink-0 rounded-lg border border-line text-sm font-semibold text-brand hover:bg-brand-soft disabled:opacity-50"
      >
        {LANGUAGES[language].label}
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => (listening ? active.current?.stop() : start())}
        aria-label={label}
        title={label}
        className={`flex size-11 shrink-0 items-center justify-center rounded-lg border disabled:opacity-50 ${
          listening ? 'border-danger bg-danger text-white' : 'border-line text-brand hover:bg-brand-soft'
        }`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {listening ? (
            <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />
          ) : (
            <>
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </>
        )}
      </svg>
    </button>
    </>
  )
}
