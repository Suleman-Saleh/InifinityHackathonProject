# Work Split: Ali and Suleman

- **Muhammad Ali:** AI and chat. Everything from the patient's message to the confirmation card.
- **Muhammad Suleman:** data and reception. Everything from the booking rules to the saved appointment.

Features are explained in [REQUIREMENTS.md](REQUIREMENTS.md), and the technical design is in [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. Who owns what

| Area | Ali | Suleman |
|---|---|---|
| **Main marks** | Understanding requests (15), progress messages (10), edge cases (5) | Login and reset (10), saving and reception view (15), double booking (20) |
| **Shared marks** | Confirmation card and yes/no replies (15) | Confirm transaction in the database (15) |
| **Interface (10)** | Chat screen | Login, My appointments and reception screens |
| **Bonus** | Roman Urdu (+5) | Change history (+5) |
| **Accounts** | Groq | Database, Vercel, GitHub |
| **Submission** | Demo video | README, Drive folder and `SUBMISSION` file |

## 2. First 15 minutes: together

- [ ] Confirm the deadline, the Team ID and that a team of two is accepted
- [ ] Push the starter project to GitHub, so both start from the same code
- [ ] Check that both members can push to the repository
- [ ] Agree on the contract in section 3 and save it as `lib/types.ts`
- [ ] Ali creates the Groq key; Suleman creates the database
- [ ] Each person adds the keys to their own `.env.local`, which is never committed

## 3. The contract between both parts

Suleman writes these functions in `lib/booking/engine.ts`. Ali's chat calls them.

```ts
type DoctorId = 'nadia' | 'kashif' | 'amna'

type Slot = { doctorId: DoctorId; start: string }   // "2026-12-18T11:00"

type Appointment = {
  id: string; doctorId: DoctorId; doctorName: string
  start: string; status: 'BOOKED' | 'CANCELLED'
}

type ChangeRequest =
  | { action: 'BOOK'; doctorId: DoctorId; start: string; reason?: string }
  | { action: 'RESCHEDULE'; appointmentId: string; start: string }
  | { action: 'CANCEL'; appointmentId: string }

type Problem =
  | 'PAST' | 'CLINIC_CLOSED' | 'DOCTOR_OFF' | 'OUTSIDE_HOURS' | 'INVALID_SLOT'
  | 'SLOT_TAKEN' | 'PATIENT_BUSY' | 'NOT_FOUND' | 'NO_LONGER_PENDING'

type Proposal = {
  id: string; action: ChangeRequest['action']; doctorName: string
  oldStart: string | null; newStart: string | null
}

type Result<T> =
  | { ok: true; data: T }
  | { ok: false; problem: Problem; alternatives: Slot[] }

getMyAppointments(patientId: string): Promise<Appointment[]>
getAvailableSlots(doctorId: DoctorId, date: string): Promise<Slot[]>
findNearestSlots(doctorId: DoctorId, start: string): Promise<Slot[]>
proposeChange(patientId: string, request: ChangeRequest): Promise<Result<Proposal>>
confirmProposal(patientId: string, proposalId: string): Promise<Result<Appointment>>
declineProposal(patientId: string, proposalId: string): Promise<void>
```

Suleman also provides `getCurrentUser()` in `lib/auth.ts`. `patientId` always comes from it, never from the chat.

**To avoid waiting for each other:** Suleman first commits these functions with sample results. Ali builds the chat on them while Suleman adds the real database code.

## 4. Ali's tasks

### Required
- [ ] Groq connection with strict JSON output and a timeout
- [ ] Prompt with the date table, doctors and the patient's own appointments
- [ ] `POST /api/chat`, which streams progress and replies
- [ ] `GET /api/chat`, which loads saved messages
- [ ] Specific progress messages with the doctor and date
- [ ] Chat screen with loading, success and error states
- [ ] Confirmation card with old and new details
- [ ] Follow-ups: "Yes", "11:30 is fine", "No, leave it"
- [ ] Replies for each `Problem`, showing the alternatives
- [ ] Emergency, privacy and medical-advice replies
- [ ] Clear message when Groq fails

### Recommended, in order
- [ ] Roman Urdu requests (**+5**)
- [ ] Emergency detection in code, before the AI
- [ ] Backup Groq models
- [ ] Clickable slot buttons
- [ ] Local parser if all models fail
- [ ] Roman Urdu replies

**Files:** `lib/ai/`, `lib/chat/`, `app/api/chat/`, `app/patient/page.tsx`, `components/chat-panel.tsx`, `components/confirmation-card.tsx`, `components/slot-buttons.tsx`

## 5. Suleman's tasks

### Required
- [ ] Database tables and unique booking index
- [ ] Demo accounts, doctors and three seeded appointments
- [ ] `CLINIC_TODAY` setting and date functions
- [ ] Login, logout, session and role checks
- [ ] Booking rules: days, hours, 30-minute slots, past times
- [ ] Nearest free slots
- [ ] Proposal, confirm and decline functions
- [ ] Login screen
- [ ] My appointments panel, as a component that Ali places on the patient page
- [ ] Reception table with doctor and date filters
- [ ] Reset demo data button and API
- [ ] First deployment on Vercel

### Recommended, in order
- [ ] Change history (**+5**)
- [ ] Block two appointments at the same time for one patient
- [ ] Automated tests for booking rules
- [ ] Automatic refresh on the reception screen
- [ ] Day board with free and booked slots
- [ ] Limit on repeated failed logins

**Files:** `lib/db.ts`, `lib/schema.ts`, `lib/seed.ts`, `lib/auth.ts`, `lib/clinic-date.ts`, `lib/booking/`, `tests/`, `app/login/`, `app/reception/`, `app/api/auth/`, `app/api/appointments/`, `app/api/reception/`, `components/my-appointments.tsx`, `components/appointments-table.tsx`, `components/reset-button.tsx`, `components/change-history.tsx`, `components/day-board.tsx`

### Shared files
Tell each other before changing `lib/types.ts`, `package.json`, `app/layout.tsx` or `app/globals.css`.

## 6. Three-hour timeline

| Time | Ali | Suleman | Finished when |
|---|---|---|---|
| 0:00-0:15 | Setup and contract | Setup and contract | Both can run the starter |
| 0:15-1:00 | Groq, prompt, chat API | Tables, seed, login, booking rules | A message becomes correct JSON; all logins work |
| 1:00-1:30 | Chat screen and card | Confirm function, My appointments | Each part works alone |
| **1:30-1:50** | **Connect both parts** | **Connect both parts and deploy** | **One reschedule works on the live link** |
| 1:50-2:15 | Edge cases, Roman Urdu | Reception, reset, change history | All required items work |
| 2:15-2:35 | Run all judge tests | Fix bugs, test on a phone | No new features after 2:35 |
| 2:35-2:50 | Record and upload video | README and `SUBMISSION` file | All links open in incognito |
| 2:50-3:00 | Final check | Reset data and submit | Submitted before the deadline |

If you have less time left, skip the recommended items first. Keep the 1:30 connection step as early as possible.

## 7. Git rules

1. Ali works on the `ali/chat` branch, and Suleman on `suleman/booking`.
2. Commit small, working changes, and merge into `main` at each timeline step.
3. Pull the latest `main` before starting each new step.
4. Run `npm run build` before merging.
5. Never commit `.env.local`, and never force-push `main`.

## 8. Test each other's work

| Ali tests Suleman's part | Suleman tests Ali's part |
|---|---|
| Every demo login works | Reschedule with five different wordings |
| Reset restores the exact seed data | Nothing changes before Confirm |
| Two patients cannot book the same slot | "No, leave it" changes nothing |
| A patient cannot open the reception page | All four edge cases |
| Reception filters work | Refreshing keeps the chat history |

## 9. What each person must be able to explain

Judges may ask either of you about any part, so spend five minutes explaining your work to each other.

- **Ali:** how a message becomes JSON, why the AI cannot save changes, and what happens if Groq fails.
- **Suleman:** how the unique index stops double booking, what happens during Confirm, and how patient data is protected.
- **Both:** the full reschedule flow, from message to reception screen.
