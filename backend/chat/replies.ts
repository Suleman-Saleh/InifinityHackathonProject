import { HOLD_MINUTES, type Doctor } from '@/backend/booking/rules'
import type { Language } from '@/backend/ai/understanding'
import { addDays, dateOf, longDate, shortDate, timeOf, weekdayName } from '@/shared/dates'
import type { Appointment, Problem, Proposal, Slot } from '@/shared/types'

// Every sentence the assistant can say. Facts come from the database, so the
// AI can never invent a free slot or claim that something was booked.

/** "Friday 18 December 2026 at 11:00" */
export const when = (start: string) => `${longDate(dateOf(start))} at ${timeOf(start)}`
export const shortName = (name: string) => name.split(' ').slice(0, 2).join(' ')

const MONDAY = '2026-12-14' // any Monday: used only to name weekdays
const dayNames = (doctor: Doctor, and: string) => {
  const names = doctor.workingDays.map((d) => weekdayName(addDays(MONDAY, d - 1)))
  return names.length > 4 ? `${names[0]} to ${names.at(-1)}` : `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`
}
const lastSlot = (doctor: Doctor) => {
  const [h, m] = doctor.closesAt.split(':').map(Number)
  return `${String(Math.floor((h * 60 + m - 30) / 60)).padStart(2, '0')}:${(h * 60 + m - 30) % 60 || '00'}`
}
const slotList = (slots: Slot[]) => slots.map((s) => `• ${when(s.start)}`).join('\n')

const en = {
  understanding: 'Understanding your request...',
  checking: (doctor: string, date: string) => `Checking ${shortName(doctor)}'s availability on ${longDate(date)}...`,
  checkingNext: (doctor: string) => `Looking for ${shortName(doctor)}'s next free times...`,
  findingAppointments: 'Finding your appointments...',
  saving: 'Saving your appointment...',

  proposal: (p: Proposal) =>
    p.action === 'BOOK'
      ? `${timeOf(p.newStart!)} on ${longDate(dateOf(p.newStart!))} is free with ${p.doctorName}, and I am holding it for you for ${HOLD_MINUTES} minutes. Shall I book it?`
      : p.action === 'RESCHEDULE'
        ? `${timeOf(p.newStart!)} on ${longDate(dateOf(p.newStart!))} is free with ${p.doctorName}, and I am holding it for you for ${HOLD_MINUTES} minutes. Move your appointment from ${when(p.oldStart!)} to ${when(p.newStart!)}?`
        : `Do you want to cancel your appointment with ${p.doctorName} on ${when(p.oldStart!)}?`,
  success: (action: Proposal['action'], a: Appointment) =>
    action === 'BOOK'
      ? `Booked. Your appointment with ${a.doctorName} is on ${when(a.start)}.`
      : action === 'RESCHEDULE'
        ? `Done. Your appointment with ${a.doctorName} is now on ${when(a.start)}.`
        : `Your appointment with ${a.doctorName} on ${when(a.start)} has been cancelled.`,
  declined: 'Okay, nothing has been changed.',
  nothingPending: 'There is nothing waiting for your confirmation. What would you like to do?',
  pressConfirm: 'Nothing has changed yet. To go ahead, press the confirm button on the card above or reply "yes".',
  noLongerPending: 'That request is no longer active, so nothing was changed. Please tell me again what you would like to do.',

  problem: (problem: Problem, doctor: Doctor, start: string): string => {
    const date = dateOf(start)
    switch (problem) {
      case 'SLOT_TAKEN': return `Sorry, ${when(start)} with ${doctor.name} is already booked. I have not booked anything.`
      case 'SLOT_HELD': return `Another patient is confirming ${when(start)} with ${doctor.name} right now, so I have not booked it. If they do not take it, it will be free again within ${HOLD_MINUTES} minutes.`
      case 'PATIENT_BUSY': return `You already have another appointment on ${when(start)}, so I have not booked this one.`
      case 'CLINIC_CLOSED': return `${longDate(date)} is a ${weekdayName(date)}, and the clinic is closed on Saturdays and Sundays.`
      case 'HOLIDAY': return `The clinic is closed for a holiday on ${longDate(date)}.`
      case 'DOCTOR_LEAVE': return `${doctor.name} is on leave on ${longDate(date)}.`
      case 'DOCTOR_OFF': return `${doctor.name} does not work on ${weekdayName(date)}s. ${shortName(doctor.name)} works on ${dayNames(doctor, 'and')}, ${doctor.opensAt} to ${doctor.closesAt}.`
      case 'OUTSIDE_HOURS': return `${timeOf(start)} is outside ${shortName(doctor.name)}'s hours. Appointments run from ${doctor.opensAt} to ${doctor.closesAt}, and the last one starts at ${lastSlot(doctor)}.`
      case 'INVALID_SLOT': return 'Appointments start on the hour or half hour, such as 11:00 or 11:30.'
      case 'PAST': return `${when(start)} has already passed.`
      case 'NOT_FOUND': return 'I could not find that upcoming appointment, so nothing was changed.'
      case 'NO_LONGER_PENDING': return en.noLongerPending
    }
  },
  offer: (slots: Slot[]) => slots.length ? `These times are free:\n${slotList(slots)}\nWhich one would you like?` : 'I could not find a free time in the next four weeks. Please contact reception.',
  freeOn: (doctor: Doctor, date: string, slots: Slot[]) =>
    `${doctor.name} is free on ${longDate(date)} at ${slots.map((s) => timeOf(s.start)).join(', ')}. Which time would you like?`,
  fullOn: (doctor: Doctor, date: string) => `${doctor.name} has no free times left on ${longDate(date)}.`,
  askNewTime: (a: Appointment) => `Your appointment with ${a.doctorName} is on ${when(a.start)}. When would you like to move it to?`,
  sameAsNow: (a: Appointment) => `Your appointment with ${a.doctorName} is already on ${when(a.start)}.`,
  askDoctor: 'Which doctor would you like to see?',
  askAppointment: (goal: string) => `You have more than one appointment. Which one would you like to ${goal === 'cancel' ? 'cancel' : 'move'}?`,
  noAppointment: 'You have no upcoming appointment. Would you like to book one? Tell me the doctor, day and time.',
  noAppointmentWith: (doctor: Doctor) => `You have no upcoming appointment with ${doctor.name}.`,
  myAppointments: (list: Appointment[]) =>
    list.length ? `Your upcoming appointments:\n${list.map((a) => `• ${a.doctorName}, ${when(a.start)}`).join('\n')}` : 'You have no upcoming appointments.',
  emergency: 'This sounds like an emergency. Please call 1122 or go to the nearest emergency department now. Do not wait for a clinic appointment. I have not booked anything.',
  privacy: "I can't share other patients' information. I can only show your own appointments.",
  medicalAdvice: "I can't give a diagnosis or advise on medicines or doses. A doctor can help you with that. Would you like to book an appointment?",
  clinicInfo: (doctors: Doctor[]) =>
    `The clinic is closed on Saturdays and Sundays. Our doctors:\n${doctors.map((d) => `• ${d.name} (${d.speciality}): ${dayNames(d, 'and')}, ${d.opensAt} to ${d.closesAt}`).join('\n')}`,
  checkAgain: (start: string) => `Check ${shortDate(dateOf(start))}, ${timeOf(start)} again`,
  waitJoin: (start: string) => `Join the waiting list for ${shortDate(dateOf(start))}, ${timeOf(start)}`,
  waitJoined: (doctor: Doctor, start: string) =>
    `You are on the waiting list for ${doctor.name} on ${when(start)}. If it becomes free, I will message you here. Nothing is booked yet, and you can still choose another time.`,
  waitOffer: (doctorName: string, start: string) =>
    `Good news: ${doctorName} is now free on ${when(start)}, the time you are waiting for. The first patient to confirm gets it.`,
  waitTake: 'Take this time',
  waitLeave: 'Leave the waiting list',
  waitLeft: 'You are no longer on the waiting list for that time.',
  waitMine: 'You are waiting for the times below. Choose one to leave its waiting list.',
  waitHow: 'To join the waiting list, first ask for the doctor, day and time you want. If that time is booked, I will offer to add you.',
  greeting: 'Hello! I can book, move or cancel your appointments. What would you like to do?',
  other: 'I can book, move or cancel your clinic appointments. For example: "Move my appointment to Friday at 11" or "Book the dentist on Wednesday at 4".',
  aiDown: 'Our AI assistant is not available right now, and I could not understand that message without it. Nothing has been changed. Please try again in a minute, or use simple words such as "Book Dr. Nadia on Friday at 11".',
  basicMode: 'Our AI assistant is busy right now, so I am using basic understanding. Please check the details carefully.',
  tooMany: 'You are sending messages very quickly. Please wait a minute and try again.',
}
export type Replies = typeof en

const ur: Replies = {
  understanding: 'Aap ki request samajh raha hoon...',
  checking: (doctor, date) => `${longDate(date)} ko ${shortName(doctor)} ki availability check ho rahi hai...`,
  checkingNext: (doctor) => `${shortName(doctor)} ke agle khali waqt dekh raha hoon...`,
  findingAppointments: 'Aap ki appointments dekh raha hoon...',
  saving: 'Aap ki appointment save ho rahi hai...',

  proposal: (p) =>
    p.action === 'BOOK'
      ? `${p.doctorName} ke saath ${when(p.newStart!)} khali hai, aur ${HOLD_MINUTES} minute tak aap ke liye rakha hai. Kya main book kar doon?`
      : p.action === 'RESCHEDULE'
        ? `${p.doctorName} ke saath ${when(p.newStart!)} khali hai, aur ${HOLD_MINUTES} minute tak aap ke liye rakha hai. Kya aap ki appointment ${when(p.oldStart!)} se ${when(p.newStart!)} par kar doon?`
        : `Kya aap ${p.doctorName} ke saath ${when(p.oldStart!)} wali appointment cancel karna chahte hain?`,
  success: (action, a) =>
    action === 'BOOK'
      ? `Book ho gayi. ${a.doctorName} ke saath aap ki appointment ${when(a.start)} hai.`
      : action === 'RESCHEDULE'
        ? `Ho gaya. ${a.doctorName} ke saath aap ki appointment ab ${when(a.start)} hai.`
        : `${a.doctorName} ke saath ${when(a.start)} wali appointment cancel ho gayi hai.`,
  declined: 'Theek hai, kuch tabdeel nahi kiya gaya.',
  nothingPending: 'Abhi koi cheez confirm karne ke liye nahi hai. Aap kya karna chahte hain?',
  pressConfirm: 'Abhi kuch tabdeel nahi hua. Aage barhne ke liye upar card par confirm button dabayein ya "haan" likhein.',
  noLongerPending: 'Yeh request ab active nahi hai, is liye kuch tabdeel nahi hua. Dobara batayein aap kya karna chahte hain.',

  problem: (problem, doctor, start) => {
    const date = dateOf(start)
    switch (problem) {
      case 'SLOT_TAKEN': return `Maazrat, ${doctor.name} ke saath ${when(start)} pehle se book hai. Maine kuch book nahi kiya.`
      case 'SLOT_HELD': return `${doctor.name} ke saath ${when(start)} abhi aik aur patient confirm kar raha hai, is liye maine book nahi kiya. Agar unhon ne na liya to ${HOLD_MINUTES} minute mein dobara khali ho jaye ga.`
      case 'PATIENT_BUSY': return `${when(start)} par aap ki pehle se aik aur appointment hai, is liye yeh book nahi ki.`
      case 'CLINIC_CLOSED': return `${longDate(date)} ko clinic band hai. Clinic Saturday aur Sunday ko band hota hai.`
      case 'HOLIDAY': return `${longDate(date)} ko chutti ki wajah se clinic band hai.`
      case 'DOCTOR_LEAVE': return `${doctor.name} ${longDate(date)} ko chutti par hain.`
      case 'DOCTOR_OFF': return `${doctor.name} ${weekdayName(date)} ko nahi hote. ${shortName(doctor.name)} ke din: ${dayNames(doctor, 'aur')}, ${doctor.opensAt} se ${doctor.closesAt}.`
      case 'OUTSIDE_HOURS': return `${timeOf(start)} ${shortName(doctor.name)} ke waqt se bahar hai. Waqt ${doctor.opensAt} se ${doctor.closesAt} hai, aur aakhri appointment ${lastSlot(doctor)} par shuru hoti hai.`
      case 'INVALID_SLOT': return 'Appointments poore ya aadhe ghante par shuru hoti hain, jaise 11:00 ya 11:30.'
      case 'PAST': return `${when(start)} guzar chuka hai.`
      case 'NOT_FOUND': return 'Mujhe woh appointment nahi mili, is liye kuch tabdeel nahi hua.'
      case 'NO_LONGER_PENDING': return ur.noLongerPending
    }
  },
  offer: (slots) => slots.length ? `Yeh waqt khali hain:\n${slotList(slots)}\nAap kaunsa chahte hain?` : 'Agle chaar hafton mein koi khali waqt nahi mila. Reception se rabta karein.',
  freeOn: (doctor, date, slots) =>
    `${doctor.name} ${longDate(date)} ko in waqton par khali hain: ${slots.map((s) => timeOf(s.start)).join(', ')}. Aap kaunsa waqt chahte hain?`,
  fullOn: (doctor, date) => `${longDate(date)} ko ${doctor.name} ka koi waqt khali nahi.`,
  askNewTime: (a) => `${a.doctorName} ke saath aap ki appointment ${when(a.start)} hai. Aap kab karna chahte hain?`,
  sameAsNow: (a) => `${a.doctorName} ke saath aap ki appointment pehle se ${when(a.start)} hai.`,
  askDoctor: 'Aap kis doctor ko dikhana chahte hain?',
  askAppointment: (goal) => `Aap ki aik se zyada appointments hain. Kaunsi ${goal === 'cancel' ? 'cancel' : 'tabdeel'} karni hai?`,
  noAppointment: 'Aap ki koi aane wali appointment nahi hai. Kya book karni hai? Doctor, din aur waqt batayein.',
  noAppointmentWith: (doctor) => `${doctor.name} ke saath aap ki koi aane wali appointment nahi hai.`,
  myAppointments: (list) =>
    list.length ? `Aap ki aane wali appointments:\n${list.map((a) => `• ${a.doctorName}, ${when(a.start)}`).join('\n')}` : 'Aap ki koi aane wali appointment nahi hai.',
  emergency: 'Yeh emergency lag rahi hai. Foran 1122 par call karein ya qareebi emergency department jayein. Clinic appointment ka intezar na karein. Maine kuch book nahi kiya.',
  privacy: 'Main doosre patients ki maloomat nahi de sakta. Main sirf aap ki apni appointments dikha sakta hoon.',
  medicalAdvice: 'Main bemari ki tashkhees, dawa ya dose nahi bata sakta. Is mein doctor madad kar sakte hain. Kya appointment book karni hai?',
  clinicInfo: (doctors) =>
    `Clinic Saturday aur Sunday ko band hota hai. Hamare doctors:\n${doctors.map((d) => `• ${d.name} (${d.speciality}): ${dayNames(d, 'aur')}, ${d.opensAt} se ${d.closesAt}`).join('\n')}`,
  checkAgain: (start) => `${shortDate(dateOf(start))}, ${timeOf(start)} dobara check karein`,
  waitJoin: (start) => `${shortDate(dateOf(start))}, ${timeOf(start)} ki waiting list mein shamil hon`,
  waitJoined: (doctor, start) =>
    `Aap ${doctor.name} ke saath ${when(start)} ki waiting list mein hain. Agar yeh waqt khali hua to main yahan message karoon ga. Abhi kuch book nahi hua, aur aap koi aur waqt bhi chun sakte hain.`,
  waitOffer: (doctorName, start) =>
    `Khushkhabri: ${doctorName} ke saath ${when(start)} ab khali hai, jis ka aap intezar kar rahe the. Jo patient pehle confirm kare ga, yeh waqt us ko mile ga.`,
  waitTake: 'Yeh waqt le lein',
  waitLeave: 'Waiting list se nikal jayein',
  waitLeft: 'Aap ab us waqt ki waiting list mein nahi hain.',
  waitMine: 'Aap in waqton ka intezar kar rahe hain. Jis ki waiting list se nikalna ho, woh chunein.',
  waitHow: 'Waiting list ke liye pehle doctor, din aur waqt batayein. Agar woh waqt book hua to main aap ko shamil karne ka poochoon ga.',
  greeting: 'Assalam o alaikum! Main appointment book, tabdeel ya cancel kar sakta hoon. Aap kya karna chahte hain?',
  other: 'Main appointment book, tabdeel ya cancel kar sakta hoon. Misaal: "Meri appointment Friday 11 baje kar dein" ya "Budh ko 4 baje dentist book karein".',
  aiDown: 'Hamara AI assistant abhi available nahi hai, aur uske baghair main yeh message samajh nahi saka. Kuch tabdeel nahi hua. Aik minute baad dobara koshish karein.',
  basicMode: 'Hamara AI assistant abhi masroof hai, is liye basic samajh istemal ho rahi hai. Tafseel ghaur se dekh lein.',
  tooMany: 'Aap bohat tezi se messages bhej rahe hain. Aik minute baad koshish karein.',
}

export const repliesFor = (language: Language): Replies => (language === 'roman_urdu' ? ur : en)
