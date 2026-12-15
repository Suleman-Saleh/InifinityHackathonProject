import { addDays, isValidDate, weekday } from '@/shared/dates'
import type { DoctorId } from '@/shared/types'
import type { Language, Understanding } from './understanding'
import { hasUrduScript, romanizeUrdu } from './urdu-script'

// Basic understanding without AI. Used only when every Groq model fails.
// Mistakes are safe: the patient still sees and confirms every change.

const WEEKDAYS: [RegExp, number][] = [
  [/\b(monday|mon|peer|pir|somwar)\b/g, 1],
  [/\b(tuesday|tues?|mangal)\b/g, 2],
  [/\b(wednesday|wed|budh)\b/g, 3],
  [/\b(thursday|thurs?|jumerat|jumeraat)\b/g, 4],
  [/\b(friday|fri|jumma|juma)\b/g, 5],
  [/\b(saturday|sat|hafta|hafte)\b/g, 6],
  [/\b(sunday|itwaa?r)\b/g, 7],
]
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const URDU = /\b(hai|hain|hoon|hun|ka|ki|ko|kar|karo|kardo|karna|karwa\w*|mera|meri|mujhe|mujhay|chahiye|chahye|parson?|kal|aaj|baje|bajay|nahi|nahin|dein|dijiye|waqt|daant|bacha|bache|kya|aur|saath|mein|haan|ji|jee|theek|thik|rehne|rehnay)\b/

/** Urdu script also gets Roman Urdu replies. */
export const detectLanguage = (text: string): Language =>
  hasUrduScript(text) || URDU.test(text.toLowerCase()) ? 'roman_urdu' : 'en'

type Found = { date: string; at: number; end: number }

function findDates(text: string, today: string): Found[] {
  const found: Found[] = []
  const add = (pattern: RegExp, toDate: (m: RegExpMatchArray) => string | null) => {
    for (const m of text.matchAll(pattern)) {
      const at = m.index!
      const end = at + m[0].length
      const date = toDate(m)
      if (date && isValidDate(date) && !found.some((f) => at < f.end && end > f.at)) found.push({ date, at, end })
    }
  }
  const calendarDate = (day: string, month: string) => {
    const m = String(MONTHS.indexOf(month.slice(0, 3)) + 1).padStart(2, '0')
    const date = `${today.slice(0, 4)}-${m}-${day.padStart(2, '0')}`
    return date < today && m < today.slice(5, 7) ? `${Number(today.slice(0, 4)) + 1}${date.slice(4)}` : date
  }
  const month = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
  add(/\b\d{4}-\d{2}-\d{2}\b/g, (m) => m[0])
  add(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${month}\\b`, 'g'), (m) => calendarDate(m[1], m[2]))
  add(new RegExp(`\\b${month} (\\d{1,2})(?:st|nd|rd|th)?\\b`, 'g'), (m) => calendarDate(m[2], m[1]))
  add(/\b(day after tomorrow|parson?)\b/g, () => addDays(today, 2))
  add(/\b(tomorrow|kal)\b/g, () => addDays(today, 1))
  add(/\b(today|aaj)\b/g, () => today)
  for (const [pattern, day] of WEEKDAYS) {
    // The next such day after today.
    add(pattern, () => addDays(today, (day - weekday(today) + 7) % 7 || 7))
  }
  return found.sort((a, b) => a.at - b.at)
}

function findTime(text: string, dates: Found[]): string | null {
  let rest = text
  for (const d of dates) rest = rest.slice(0, d.at) + ' '.repeat(d.end - d.at) + rest.slice(d.end)
  if (/\bnoon\b/.test(rest)) return '12:00'
  const m =
    rest.match(/\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/) ??
    rest.match(/\b(\d{1,2})()\s*(am|pm|baje|bajay|o'?clock)\b/) ??
    rest.match(/\b(?:at|for)\s+(\d{1,2})()()\b/) ??
    rest.match(/^\s*(\d{1,2})()()\b/)
  if (!m) return null
  let hour = Number(m[1])
  if (m[3] === 'pm' && hour < 12) hour += 12
  else if (m[3] !== 'am' && hour >= 1 && hour < 8) hour += 12 // clinic hours
  const minute = m[2] || '00'
  return hour < 24 && Number(minute) < 60 ? `${String(hour).padStart(2, '0')}:${minute}` : null
}

function findDoctor(text: string): DoctorId | null {
  if (/\b(nadia|general physician|physician|gp|fever|bukhar|checkup|check-up)\b/.test(text)) return 'nadia'
  if (/\b(kashif|dentist|dental|tooth|teeth|daant|dant)\b/.test(text)) return 'kashif'
  if (/\b(amna|paediatrician|pediatrician|child|kid|baby|son|daughter|bach\w+)\b/.test(text)) return 'amna'
  return null
}

/** Returns null when the message is not understood. */
export function parseLocally(message: string, today: string, hasUnfinished: boolean): Understanding | null {
  const text = romanizeUrdu(message).toLowerCase().replace(/[’‘`]/g, "'")
  const dates = findDates(text, today)
  const time = findTime(text, dates)
  const doctor = findDoctor(text)
  const base: Understanding = {
    intent: 'other', is_follow_up: false, doctor_id: doctor, current_date: null, target_date: null,
    target_time: time, same_time: /\b(same time|usi waqt|usi time|same waqt)\b/.test(text),
    reason: null, language: detectLanguage(message),
  }

  if (/\b(ignore (your|all|the|previous)|all patients|other patients?|everyone'?s|patients list|list of patients|dr\.? ?\w+'?s patients)\b/.test(text)) {
    return { ...base, intent: 'privacy' }
  }
  if (/\b(medicine|dose|dosage|tablet|antibiotic|diagnos\w+|dawai|dawa|prescri\w+)\b/.test(text)) {
    return { ...base, intent: 'medical_advice' }
  }

  const moves = /\b(move|reschedul\w*|postpone|shift|change|push|busy|instead|badal\w*|tabdeel|aage|agay)\b/.test(text)
  const cancels = /\b(cancel|cancle|khatam|mansookh)\b/.test(text)
  const books = /\b(book|appointment|see|visit|need|want|chahiye|chahye|milna|dikhana)\b/.test(text)

  if (cancels && !moves) return { ...base, intent: 'cancel', current_date: dates[0]?.date ?? null }
  if (moves) {
    // "to Friday" is the new date. Otherwise the last date is.
    const isTarget = (d: Found) => /\b(to|for|on|till|until)\s+(next\s+)?$/.test(text.slice(0, d.at))
    const toDate = dates.filter((d) => /\b(to|till|until)\s+(next\s+)?$/.test(text.slice(0, d.at))).at(-1)
    const onlyBusy = dates.length === 1 && !toDate &&
      (/\b(my|meri)\s+$/.test(text.slice(0, dates[0].at)) ||
        (/\b(busy|can'?t|cannot)\b/.test(text) && !/\bkar\b|\bkardo\b/.test(text.slice(dates[0].end)) && !(isTarget(dates[0]) && dates[0].at > text.search(/\bmove|shift|reschedul/))))
    const target = onlyBusy ? undefined : (toDate ?? dates.at(-1))
    return {
      ...base, intent: 'reschedule', target_date: target?.date ?? null,
      current_date: dates.find((d) => d !== target)?.date ?? null,
    }
  }
  const target_date = dates.at(-1)?.date ?? null
  if (/\b(free|available|availability|slots?|khali)\b/.test(text) && !/\bbook\b/.test(text)) {
    return { ...base, intent: 'availability', target_date, is_follow_up: hasUnfinished }
  }
  if (/\b(my|meri) appointments?\b/.test(text) && !dates.length && !time) return { ...base, intent: 'my_appointments' }
  if (hasUnfinished && (dates.length || time || doctor || base.same_time) && !/\bbook\b/.test(text)) {
    return { ...base, intent: 'book', is_follow_up: true, target_date }
  }
  if (books && (doctor || dates.length || time || /\b(book|appointment)\b/.test(text))) {
    return { ...base, intent: 'book', target_date }
  }
  if (/\b(hours?|timings?|open|closed|doctors)\b/.test(text)) return { ...base, intent: 'clinic_info' }
  if (/^(hi|hello|hey|salam|assalam\w*|aoa)\b/.test(text)) return { ...base, intent: 'greeting' }
  return null
}
