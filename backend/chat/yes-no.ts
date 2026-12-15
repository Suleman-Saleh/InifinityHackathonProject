import { hasUrduScript, romanizeUrdu } from '@/backend/ai/urdu-script'
import type { ChangeRequest } from '@/shared/types'

// Clear yes/no answers are handled in code. AI output alone can never save a
// change, so an unclear answer simply gets asked again.

const clean = (text: string) =>
  romanizeUrdu(text).toLowerCase().replace(/[’‘`]/g, "'").replace(/[.,!]+/g, ' ').replace(/\s+/g, ' ').trim()

const YES = /^(yes|yeah|yep|yup|y|ok|okay|sure|confirm|confirmed|correct|perfect|go ahead|do it|please do|haan|han|haa|ji|jee|theek hai|thik hai|kar do|kardo|kar dein)\b/
const NO = /^(no|nope|nah|nahi|nahin|nai|cancel|leave it|never ?mind|don't|dont|do not|rehne do|rehnay do|mat karo|stop)\b/
/** Anything that adds a new detail is not a plain yes or no. */
const ADDS_DETAIL = /\d|\?|\b(but|instead|different|another|other|change|later|earlier|lekin|magar|book|today|tomorrow|aaj|kal|parson?|mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|peer|mangal|budh|jumerat|juma|jumma|nadia|kashif|amna|dentist|morning|evening|noon)\b/

const isShort = (t: string) => t.split(' ').length <= 8

export function isYes(text: string, action: ChangeRequest['action']): boolean {
  const t = clean(text)
  // An Urdu word we do not know could change the meaning.
  if (hasUrduScript(t)) return false
  if (!YES.test(t) || ADDS_DETAIL.test(t) || !isShort(t)) return false
  if (/\b(no|not|nahi|nahin|don't|dont|wait|stop|mat)\b/.test(t)) return false
  // "ok cancel" means yes only when the question was about cancelling.
  return action === 'CANCEL' || !/\bcancel\b/.test(t)
}

export function isNo(text: string, action: ChangeRequest['action'] | null): boolean {
  const t = clean(text)
  if (hasUrduScript(t)) return false
  if (!NO.test(t) || ADDS_DETAIL.test(t) || !isShort(t)) return false
  if (/^no (problem|issue)/.test(t)) return false
  if (/\b(yes|confirm|go ahead|appointment)\b/.test(t)) return false
  // "cancel it" is unclear when the question was "cancel your appointment?"
  return !(action === 'CANCEL' && /^cancel\b/.test(t))
}
