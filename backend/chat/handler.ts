import { isEmergency } from '@/backend/ai/emergency'
import { askGroq } from '@/backend/ai/groq'
import { detectLanguage, parseLocally } from '@/backend/ai/local-parser'
import { buildPrompt } from '@/backend/ai/prompt'
import { Understanding, UNDERSTANDING_SCHEMA } from '@/backend/ai/understanding'
import {
  closeOpenProposal, confirmProposal, declineProposal, findNearestSlots, getAvailableSlots, getMyAppointments, listDoctors,
  proposeChange,
} from '@/backend/booking/engine'
import { checkRules, type Doctor } from '@/backend/booking/rules'
import { getMyWaiting, joinWaitlist, leaveWaitlist, stopWaitingFor, type Waiting } from '@/backend/booking/waitlist'
import { clinicNow, clinicToday } from '@/backend/booking/clinic-date'
import type { ChatAction, ChatEvent, ChatOption } from '@/shared/chat'
import { addDays, dateOf, shortDate, timeOf } from '@/shared/dates'
import type { Appointment, Slot } from '@/shared/types'
import { repliesFor, type Replies } from './replies'
import {
  countRecentMessages, loadMessages, loadPending, loadRequest, saveMessage, saveRequest, type OpenRequest,
} from './store'
import { offerFreedTime } from './waitlist-offers'
import { isNo, isYes } from './yes-no'

type Events = AsyncGenerator<ChatEvent>
const MAX_PER_MINUTE = 20

const slotLabel = (start: string) => `${shortDate(start)}, ${timeOf(start)}`
const slotOptions = (slots: Slot[]): ChatOption[] =>
  slots.map((s) => ({ label: slotLabel(s.start), action: { type: 'pick_slot', start: s.start } }))
const status = (text: string): ChatEvent => ({ type: 'status', text })

async function say(userId: string, content: string, extra?: Parameters<typeof saveMessage>[3]): Promise<ChatEvent> {
  return { type: 'message', message: await saveMessage(userId, 'assistant', content, extra) }
}

const upcoming = async (userId: string) =>
  (await getMyAppointments(userId)).filter((a) => a.status === 'BOOKED' && a.start > clinicNow())

/** Handles one chat message or button press, reporting progress as it works. */
export async function* handleChat(userId: string, action: ChatAction): Events {
  const open = await loadRequest(userId)
  const language = action.type === 'message' ? detectLanguage(action.text) : (open?.language ?? 'en')
  const r = repliesFor(language)

  if (action.type === 'message') {
    if ((await countRecentMessages(userId)) >= MAX_PER_MINUTE) {
      yield { type: 'error', text: r.tooMany }
      return
    }
    yield* handleText(userId, action.text, open, r)
    return
  }

  if (action.type === 'confirm') {
    await saveMessage(userId, 'patient', language === 'en' ? 'Confirm' : 'Confirm karein')
    yield* confirm(userId, action.proposalId, r)
    return
  }
  if (action.type === 'decline') {
    await saveMessage(userId, 'patient', language === 'en' ? 'No, leave it' : 'Nahi, rehne dein')
    await declineProposal(userId, action.proposalId)
    await saveRequest(userId, null)
    yield await say(userId, r.declined)
    return
  }

  if (action.type === 'join_waitlist') {
    yield* join(userId, action, open, r)
    return
  }
  if (action.type === 'take_offer') {
    yield* takeOffer(userId, action.waitId, r)
    return
  }
  if (action.type === 'leave_waitlist') {
    yield* leave(userId, action.waitId, r)
    return
  }

  // Slot, doctor and appointment buttons continue the open request. Every
  // value is checked again later, because a browser request can be edited.
  if (!open) {
    yield await say(userId, r.noLongerPending)
    return
  }
  const next = { ...open }
  if (action.type === 'pick_slot') {
    await saveMessage(userId, 'patient', slotLabel(action.start))
    next.date = dateOf(action.start)
    next.time = timeOf(action.start)
    next.sameTime = false
  } else if (action.type === 'pick_doctor') {
    const doctor = (await listDoctors()).find((d) => d.id === action.doctorId)
    await saveMessage(userId, 'patient', doctor?.name ?? action.doctorId)
    next.doctorId = action.doctorId
  } else {
    const chosen = (await upcoming(userId)).find((a) => a.id === action.appointmentId)
    await saveMessage(userId, 'patient', chosen ? `${chosen.doctorName}, ${slotLabel(chosen.start)}` : 'That appointment')
    next.appointmentId = action.appointmentId
  }
  yield* resolve(userId, next, r)
}

async function* handleText(userId: string, text: string, open: OpenRequest | null, r: Replies): Events {
  const recent = await loadMessages(userId, 6)
  const history = recent.map(({ sender, content }) => ({ sender, content }))
  const lastOptions = recent.at(-1)?.options?.map((o) => o.action) ?? []
  await saveMessage(userId, 'patient', text)
  const pending = await loadPending(userId)

  if (isEmergency(text)) {
    if (pending) await declineProposal(userId, pending.proposalId)
    await saveRequest(userId, null)
    yield await say(userId, r.emergency)
    return
  }
  // An offer can arrive while an older card is open. Then "yes" answers the
  // offer, and must not confirm the older card.
  const offer = lastOptions.find((a) => a.type === 'take_offer')
  if (offer && isYes(text, 'BOOK')) {
    yield* takeOffer(userId, offer.waitId, r)
    return
  }
  if (offer && isNo(text, null)) {
    yield* leave(userId, offer.waitId, r)
    return
  }
  if (/\bwait(ing)?[ -]?list\b/i.test(text)) {
    const invitation = lastOptions.find((a) => a.type === 'join_waitlist')
    if (invitation && !/\b((leave|remove|cancel|no|not|don't|nahi)\b|nikal|hata)/i.test(text)) {
      yield* join(userId, invitation, open, r)
      return
    }
    const waiting = await getMyWaiting(userId)
    yield await say(userId, waiting.length ? r.waitMine : r.waitHow, {
      options: waiting.map((w) => ({
        label: `${w.doctorName}, ${slotLabel(w.start)}`, action: { type: 'leave_waitlist', waitId: w.id },
      })),
    })
    return
  }
  if (pending && isYes(text, pending.action)) {
    yield* confirm(userId, pending.proposalId, r)
    return
  }
  if (isNo(text, pending?.action ?? null) && (pending || open)) {
    if (pending) await declineProposal(userId, pending.proposalId)
    await saveRequest(userId, null)
    yield await say(userId, r.declined)
    return
  }

  yield status(r.understanding)
  const appointments = await upcoming(userId)
  let request: Understanding | null
  try {
    request = await askGroq(
      buildPrompt({ today: clinicToday(), appointments, unfinished: open && describeOpen(open), history, text }),
      UNDERSTANDING_SCHEMA,
      (json) => Understanding.parse(json),
    )
  } catch {
    request = parseLocally(text, clinicToday(), open !== null)
    if (!request) {
      yield await say(userId, r.aiDown)
      return
    }
    yield await say(userId, r.basicMode)
  }
  r = repliesFor(request.language)

  switch (request.intent) {
    case 'book':
    case 'reschedule':
    case 'cancel':
      yield* resolve(userId, merge(open, request), r)
      return
    case 'availability':
      yield* showAvailability(userId, merge(open, request), r)
      return
    case 'confirm':
      // AI output alone never saves anything. The patient must answer clearly.
      yield await say(userId, pending ? r.pressConfirm : r.nothingPending)
      return
    case 'decline':
      if (pending) await declineProposal(userId, pending.proposalId)
      await saveRequest(userId, null)
      yield await say(userId, r.declined)
      return
    case 'emergency':
      if (pending) await declineProposal(userId, pending.proposalId)
      await saveRequest(userId, null)
      yield await say(userId, r.emergency)
      return
    case 'my_appointments':
      yield status(r.findingAppointments)
      yield await say(userId, r.myAppointments(appointments))
      return
    case 'privacy':
      yield await say(userId, `${r.privacy}\n\n${r.myAppointments(appointments)}`)
      return
    case 'clinic_info':
      yield await say(userId, r.clinicInfo(await listDoctors()))
      return
    case 'medical_advice':
      yield await say(userId, r.medicalAdvice)
      return
    case 'greeting':
      yield await say(userId, r.greeting)
      return
    default:
      yield await say(userId, r.other)
  }
}

/** What the AI needs to know about the open request. */
const describeOpen = (o: OpenRequest) => ({
  intent: o.goal, doctor_id: o.doctorId, target_date: o.date, target_time: o.time, same_time: o.sameTime,
})

/** "at 4" means 16:00: no doctor works before 10:00. */
function clinicTime(time: string | null): string | null {
  if (!time) return null
  const hour = Number(time.slice(0, 2))
  return hour >= 1 && hour < 8 ? `${hour + 12}${time.slice(2)}` : time
}

/** Combines a follow-up with the open request, or starts a new one. */
function merge(open: OpenRequest | null, u: Understanding): OpenRequest {
  const intent = u.intent as 'book' | 'reschedule' | 'cancel' | 'availability'
  const time = clinicTime(u.target_time)
  if (open && u.is_follow_up) {
    const sameDoctor = !u.doctor_id || u.doctor_id === open.doctorId
    return {
      // A follow-up keeps the goal. Only "cancel it" changes it.
      goal: intent === 'cancel' ? 'cancel' : open.goal,
      doctorId: u.doctor_id ?? open.doctorId,
      appointmentId: sameDoctor && !u.current_date ? open.appointmentId : null,
      currentDate: u.current_date ?? open.currentDate,
      date: u.target_date ?? open.date,
      time: time ?? open.time,
      sameTime: time ? false : u.same_time || open.sameTime,
      reason: u.reason ?? open.reason,
      language: u.language,
    }
  }
  return {
    goal: intent === 'availability' ? 'book' : intent,
    doctorId: u.doctor_id, appointmentId: null, currentDate: u.current_date,
    date: u.target_date, time, sameTime: u.same_time, reason: u.reason, language: u.language,
  }
}

/** Works out the exact change and asks for confirmation. Never changes an appointment. */
async function* resolve(userId: string, request: OpenRequest, r: Replies): Events {
  await closeOpenProposal(userId)
  await saveRequest(userId, request)
  const doctors = await listDoctors()

  if (request.goal === 'book') {
    const doctor = doctors.find((d) => d.id === request.doctorId)
    if (!doctor) {
      yield await say(userId, r.askDoctor, { options: doctorOptions(doctors) })
      return
    }
    if (!request.date || !request.time) {
      yield* showAvailability(userId, request, r)
      return
    }
    yield status(r.checking(doctor.name, request.date))
    const start = `${request.date}T${request.time}`
    yield* propose(userId, { action: 'BOOK', doctorId: doctor.id, start, reason: request.reason ?? undefined }, doctor, start, r)
    return
  }

  // Reschedule and cancel: find which appointment is meant.
  yield status(r.findingAppointments)
  const mine = await upcoming(userId)
  if (mine.length === 0) {
    await saveRequest(userId, null)
    yield await say(userId, r.noAppointment)
    return
  }
  const matches = findMatches(mine, request)
  if (matches.length === 0) {
    const doctor = doctors.find((d) => d.id === request.doctorId)!
    await saveRequest(userId, null)
    yield await say(userId, `${r.noAppointmentWith(doctor)}\n\n${r.myAppointments(mine)}`)
    return
  }
  if (matches.length > 1) {
    yield await say(userId, r.askAppointment(request.goal), {
      options: matches.map((a) => ({
        label: `${a.doctorName}, ${slotLabel(a.start)}`,
        action: { type: 'pick_appointment', appointmentId: a.id },
      })),
    })
    return
  }

  const appointment = matches[0]
  const doctor = doctors.find((d) => d.id === appointment.doctorId)!
  await saveRequest(userId, { ...request, appointmentId: appointment.id, doctorId: doctor.id })

  if (request.goal === 'cancel') {
    yield* propose(userId, { action: 'CANCEL', appointmentId: appointment.id }, doctor, appointment.start, r)
    return
  }
  if (!request.date && !request.time) {
    // "I'm busy on Thursday": offer times after that day.
    yield status(r.checkingNext(doctor.name))
    const from = `${addDays(dateOf(appointment.start), 1)}T${timeOf(appointment.start)}`
    const slots = await findNearestSlots(doctor.id, from, { patientId: userId, appointmentId: appointment.id })
    yield await say(userId, `${r.askNewTime(appointment)}\n\n${r.offer(slots)}`, { options: slotOptions(slots) })
    return
  }
  // No new time given means the same time. The card shows it before anything changes.
  const date = request.date ?? dateOf(appointment.start)
  const start = `${date}T${request.time ?? timeOf(appointment.start)}`
  if (start === appointment.start) {
    yield await say(userId, r.sameAsNow(appointment))
    return
  }
  yield status(r.checking(doctor.name, date))
  yield* propose(userId, { action: 'RESCHEDULE', appointmentId: appointment.id, start }, doctor, start, r)
}

/** Narrows down the patient's appointments. A wrong date is ignored if only one could be meant. */
function findMatches(mine: Appointment[], request: OpenRequest): Appointment[] {
  if (request.appointmentId) {
    const chosen = mine.filter((a) => a.id === request.appointmentId)
    if (chosen.length) return chosen
  }
  const withDoctor = request.doctorId ? mine.filter((a) => a.doctorId === request.doctorId) : mine
  const onDate = withDoctor.filter((a) => dateOf(a.start) === request.currentDate)
  return onDate.length ? onDate : withDoctor
}

const doctorOptions = (doctors: Doctor[]): ChatOption[] =>
  doctors.map((d) => ({ label: `${d.name}, ${d.speciality}`, action: { type: 'pick_doctor', doctorId: d.id } }))

async function* propose(
  userId: string, change: Parameters<typeof proposeChange>[1], doctor: Doctor, start: string, r: Replies,
): Events {
  const result = await proposeChange(userId, change)
  if (result.ok) {
    const { id, ...details } = result.data
    yield await say(userId, r.proposal(result.data), { card: { proposalId: id, ...details, status: 'PENDING' } })
    return
  }
  yield* explainProblem(userId, result, doctor, start, change.action === 'BOOK' ? null : change.appointmentId, r)
}

async function* explainProblem(
  userId: string, result: { problem: Parameters<Replies['problem']>[0]; alternatives: Slot[] },
  doctor: Doctor, start: string, movingId: string | null, r: Replies,
): Events {
  const text = r.problem(result.problem, doctor, start)
  if (['NOT_FOUND', 'NO_LONGER_PENDING'].includes(result.problem)) {
    await saveRequest(userId, null)
    yield await say(userId, text)
    return
  }
  const options = slotOptions(result.alternatives)
  if (result.problem === 'SLOT_HELD') {
    options.push({ label: r.checkAgain(start), action: { type: 'pick_slot', start } })
  }
  if (result.problem === 'SLOT_TAKEN') {
    options.push({
      label: r.waitJoin(start), action: { type: 'join_waitlist', doctorId: doctor.id, start, appointmentId: movingId },
    })
  }
  yield await say(userId, `${text}\n\n${r.offer(result.alternatives)}`, { options })
}

async function* join(
  userId: string, wanted: Extract<ChatAction, { type: 'join_waitlist' }>, open: OpenRequest | null, r: Replies,
): Events {
  await saveMessage(userId, 'patient', r.waitJoin(wanted.start))
  const doctor = (await listDoctors()).find((d) => d.id === wanted.doctorId)
  if (!doctor || checkRules(doctor, wanted.start, clinicNow())) {
    yield await say(userId, r.noLongerPending)
    return
  }
  const moving = (await upcoming(userId)).find((a) => a.id === wanted.appointmentId && a.doctorId === doctor.id)
  await joinWaitlist({
    patientId: userId, doctorId: doctor.id, start: wanted.start, appointmentId: moving?.id ?? null,
    reason: open?.reason ?? null, language: open?.language ?? 'en',
  })
  yield { type: 'appointments_changed' }
  // Checked after joining, so a time freed at this moment cannot be missed.
  const free = await getAvailableSlots(doctor.id, dateOf(wanted.start))
  if (free.some((slot) => slot.start === wanted.start)) {
    const entry = (await getMyWaiting(userId)).find((w) => w.doctorId === doctor.id && w.start === wanted.start)
    if (entry) {
      yield* proposeWaiting(userId, entry, r)
      return
    }
  }
  yield await say(userId, r.waitJoined(doctor, wanted.start))
}

async function* leave(userId: string, waitId: string, r: Replies): Events {
  await saveMessage(userId, 'patient', r.waitLeave)
  await leaveWaitlist(userId, waitId)
  yield { type: 'appointments_changed' }
  yield await say(userId, r.waitLeft)
}

async function* takeOffer(userId: string, waitId: string, r: Replies): Events {
  await saveMessage(userId, 'patient', r.waitTake)
  const entry = (await getMyWaiting(userId)).find((w) => w.id === waitId)
  if (!entry) {
    yield await say(userId, r.noLongerPending)
    return
  }
  yield* proposeWaiting(userId, entry, repliesFor(entry.language))
}

/** Shows the normal confirmation card. The time is checked again here and on Confirm. */
async function* proposeWaiting(userId: string, entry: Waiting, r: Replies): Events {
  const moving = (await upcoming(userId)).some((a) => a.id === entry.appointmentId)
  yield* resolve(userId, {
    goal: moving ? 'reschedule' : 'book', doctorId: entry.doctorId, appointmentId: moving ? entry.appointmentId : null,
    currentDate: null, date: dateOf(entry.start), time: timeOf(entry.start), sameTime: false,
    reason: entry.reason, language: entry.language,
  }, r)
}

/** Lists free times as buttons. */
async function* showAvailability(userId: string, request: OpenRequest, r: Replies): Events {
  await closeOpenProposal(userId)
  await saveRequest(userId, request)
  const doctors = await listDoctors()
  const doctor = doctors.find((d) => d.id === request.doctorId)
  if (!doctor) {
    yield await say(userId, r.askDoctor, { options: doctorOptions(doctors) })
    return
  }
  const exclude = { patientId: userId, appointmentId: request.appointmentId ?? undefined }
  const time = request.time ?? doctor.opensAt

  if (!request.date) {
    yield status(r.checkingNext(doctor.name))
    const slots = await findNearestSlots(doctor.id, `${clinicToday()}T${time}`, exclude)
    yield await say(userId, r.offer(slots), { options: slotOptions(slots) })
    return
  }
  yield status(r.checking(doctor.name, request.date))
  const free = await getAvailableSlots(doctor.id, request.date, exclude)
  if (free.length > 0) {
    yield await say(userId, r.freeOn(doctor, request.date, free), { options: slotOptions(free) })
    return
  }
  // Closed, doctor off or in the past: say why. Otherwise the day is full.
  const start = `${request.date}T${time}`
  const problem = checkRules(doctor, start, clinicNow())
  const slots = await findNearestSlots(doctor.id, start, exclude)
  const why = problem ? r.problem(problem, doctor, start) : r.fullOn(doctor, request.date)
  yield await say(userId, `${why}\n\n${r.offer(slots)}`, { options: slotOptions(slots) })
}

async function* confirm(userId: string, proposalId: string, r: Replies): Events {
  yield status(r.saving)
  const card = (await loadMessages(userId)).find((m) => m.card?.proposalId === proposalId)?.card
  const open = await loadRequest(userId)
  const result = await confirmProposal(userId, proposalId)
  if (result.ok) {
    const { doctorId, start, status: saved } = result.data
    await saveRequest(userId, null)
    if (saved === 'BOOKED') await stopWaitingFor(userId, doctorId, start)
    yield { type: 'appointments_changed' }
    yield await say(userId, r.success(card?.action ?? 'BOOK', result.data))
    // A move or cancellation frees the old time for the waiting list.
    if (card?.oldStart) await offerFreedTime(doctorId, card.oldStart, userId)
    return
  }
  const doctor = (await listDoctors()).find((d) => d.name === card?.doctorName)
  const start = card?.newStart ?? card?.oldStart
  if (!doctor || !start) {
    yield await say(userId, r.noLongerPending)
    return
  }
  yield* explainProblem(userId, result, doctor, start, card?.action === 'RESCHEDULE' ? (open?.appointmentId ?? null) : null, r)
}
