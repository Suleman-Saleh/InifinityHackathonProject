# Work Split: Ali and Suleman

- **Muhammad Ali:** AI and chat. Everything from the patient's message to the confirmation card.
- **Muhammad Suleman:** data and reception. Everything from the booking rules to the saved appointment.

Features are explained in [REQUIREMENTS.md](REQUIREMENTS.md), and the technical design is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Progress

Last checked: 15 December 2026. `[x]` means built and tested. "Started" means the backend part works, but there is no screen for it yet.

| Part | Done | Started | Not started |
| --- | --- | --- | --- |
| Setup | 6 of 6 | 0 | 0 |
| Ali, required | 9 of 11 | 1 | 1 |
| Ali, recommended | 5 of 6 | 1 | 0 |
| Suleman, required | 7 of 12 | 3 | 2 |
| Suleman, recommended | 3 of 6 | 2 | 1 |

**The whole backend is finished, including Suleman's booking rules, login and reception API.** Suleman, please read it instead of building it again, because judges may ask you about it. Start with `backend/booking/engine.ts`.

### What is left

| Ali | Suleman |
| --- | --- |
| Chat screen | Login screen |
| Confirmation card and slot buttons | My appointments panel |
| | Reception table, filters and reset button |
| | Change history and day board |
| | Hosted database and Vercel deployment |

The files to build and the API they use are listed in [frontend/README.md](frontend/README.md).

### Project folders

| Folder | Contains |
| --- | --- |
| `frontend/` | Screens and components |
| `backend/` | Database, login, booking rules, AI, chat and API code |
| `shared/` | Types and date helpers used by both |
| `app/` | Short files that connect web addresses to the other folders |

## 1. Who owns what

| Area | Ali | Suleman |
| --- | --- | --- |
| **Main marks** | Understanding requests (15), progress messages (10), edge cases (5) | Login and reset (10), saving and reception view (15), double booking (20) |
| **Shared marks** | Confirmation card and yes/no replies (15) | Confirm transaction in the database (15) |
| **Interface (10)** | Chat screen | Login, My appointments and reception screens |
| **Bonus** | Roman Urdu (+5) | Change history (+5) |
| **Accounts** | Groq | Database, Vercel, GitHub |
| **Submission** | Demo video | README, Drive folder and `SUBMISSION` file |

## 2. First 15 minutes: together

- [x] Confirm the deadline, the Team ID and that a team of two is accepted

- [x] Push the starter project to GitHub, so both start from the same code

- [x] Check that both members can push to the repository

- [x] Agree on the contract in section 3 and save it as `shared/types.ts`

- [x] Ali creates the Groq key; Suleman creates the database

- [x] Each person adds the keys to their own `.env.local`, which is never committed

## 3. The contract between both parts

These functions are in `backend/booking/engine.ts`. The chat calls them.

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

`getCurrentUser()` is in `backend/auth/session.ts`. `patientId` always comes from it, never from the chat.

These functions are built and tested. Tell each other before changing one, because both the chat and the reception screen depend on them.

## 4. Ali's tasks

### Required

- [x] Groq connection with strict JSON output and a timeout

- [x] Prompt with the date table, doctors and the patient's own appointments

- [x] `POST /api/chat`, which streams progress and replies

- [x] `GET /api/chat`, which loads saved messages

- [x] Specific progress messages with the doctor and date

- [ ] Chat screen with loading, success and error states

- [ ] Confirmation card with old and new details (**started:** backend sends the details, no screen)

- [x] Follow-ups: "Yes", "11:30 is fine", "No, leave it"

- [x] Replies for each `Problem`, showing the alternatives

- [x] Emergency, privacy and medical-advice replies

- [x] Clear message when Groq fails

### Recommended, in order

- [x] Roman Urdu requests (**+5**)

- [x] Emergency detection in code, before the AI

- [x] Backup Groq models

- [ ] Clickable slot buttons (**started:** backend ready, no buttons)

- [x] Local parser if all models fail

- [x] Roman Urdu replies

**Files:** `backend/ai/`, `backend/chat/`, `backend/api/chat.ts`, `shared/chat.ts`, `frontend/api.ts`, `frontend/screens/patient-screen.tsx`, and these in `frontend/components/`: `chat-panel.tsx`, `chat-message.tsx`, `confirmation-card.tsx`

## 5. Suleman's tasks

### Required

- [x] Database tables and unique booking index

- [x] Demo accounts, doctors and three seeded appointments

- [x] `CLINIC_TODAY` setting and date functions

- [x] Login, logout, session and role checks

- [x] Booking rules: days, hours, 30-minute slots, past times

- [x] Nearest free slots

- [x] Proposal, confirm and decline functions

- [ ] Login screen

- [ ] My appointments panel, as a component that Ali places on the patient page (**started:** API works, no panel)

- [ ] Reception table with doctor and date filters (**started:** API and filters work, no table)

- [ ] Reset demo data button and API (**started:** API works, no button)

- [ ] First deployment on Vercel

### Recommended, in order

- [ ] Change history (**+5**) (**started:** saved and available from the API, not shown)

- [x] Block two appointments at the same time for one patient

- [x] Automated tests for booking rules

- [ ] Automatic refresh on the reception screen

- [ ] Day board with free and booked slots (**started:** API works, not shown)

- [x] Limit on repeated failed logins

**Files:** `backend/database/`, `backend/auth/`, `backend/booking/`, `backend/reception/`, the other files in `backend/api/`, `frontend/screens/login-screen.tsx`, `frontend/screens/reception-screen.tsx`, and these in `frontend/components/`: `app-header.tsx`, `my-appointments.tsx`, `appointments-table.tsx`, `change-history.tsx`, `day-board.tsx`, `reset-button.tsx`, `status-badge.tsx`

### Shared files

Tell each other before changing `shared/types.ts`, `package.json`, `app/layout.tsx` or `app/globals.css`.

## 6. Three-hour timeline

| Time | Ali | Suleman | Finished when |
| --- | --- | --- | --- |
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

1. Ali works on the `ali/chat` branch, and Suleman on `suleman/screens`.
2. Commit small, working changes, and merge into `main` at each timeline step.
3. Pull the latest `main` before starting each new step.
4. Run `npm run build` before merging.
5. Never commit `.env.local`, and never force-push `main`.

## 8. Test each other's work

| Ali tests Suleman's part | Suleman tests Ali's part |
| --- | --- |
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