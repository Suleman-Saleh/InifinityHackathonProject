# ShifaCare AI Clinic Booking Assistant: Architecture

Team: Muhammad Ali, Muhammad Suleman

This document describes what we will build, how the parts connect, and why. Each feature has a priority:

| Label | Meaning |
|---|---|
| **[R] Required** | The challenge pack asks for it. Build first. |
| **[B] Bonus** | The pack gives extra marks for it. Build once [R] works. |
| **[S] Recommended** | No direct marks, but it protects marks during live judging. |
| **[O] Optional** | Only if time remains. |

---

## 1. Main design rule

> The AI understands the request. The backend checks the schedule. The patient confirms. The database saves.

- The AI returns JSON describing what the patient wants. It has no access to the database.
- Only the confirm function can change an appointment, and only for a pending proposal that belongs to the logged-in patient.
- The patient always comes from the login session, never from chat text or AI output.
- Replies containing schedule facts are written by our code from database results, so the AI cannot invent a free slot or claim that a booking was saved.

## 2. System overview

```mermaid
flowchart LR
    P[Patient browser] -->|message or button| API[Next.js API]
    R[Reception browser] -->|view, filter, reset| API
    API -->|text to JSON| G[Groq AI]
    G -.->|if unavailable| F[Local parser]
    API --> E[Booking engine]
    F --> E
    E --> DB[(PostgreSQL)]
    API -->|progress and reply stream| P
    W[Patient on WhatsApp] <-->|messages through Twilio| API
```

### Separate folders, one deployment

| Folder | Contains | May import from |
|---|---|---|
| `frontend/` | Screens and components that run in the browser | `shared/` only |
| `backend/` | Database, login, booking rules, AI, chat and API code | `shared/` only |
| `shared/` | Types and date helpers used by both | Nothing |
| `app/` | Short files that connect web addresses to the other folders | `frontend/`, `backend/` |

The frontend reaches the backend only through `/api/...` requests, so secrets and database code never reach the browser. Next.js requires the `app/` folder in this position. Keeping one deployment means one link for the judge and no cross-site login problems.

| Layer | Choice | Reason |
|---|---|---|
| Frontend and backend | Next.js 16, TypeScript, Tailwind CSS | Separate code, one deployment |
| Database | PostgreSQL on Neon or Supabase | Can enforce "one booking per slot" itself |
| Database access | `pg` with parameterized SQL | Small, and easy to explain to judges |
| AI | Groq, `openai/gpt-oss-120b` | Fast, with strict JSON output |
| AI backups | `qwen/qwen3.8-27b`, then `openai/gpt-oss-20b` | Each model has its own rate limit |
| Validation | `zod` | Checks API input and AI output |
| Hosting | Vercel | Public link without extra login |
| Local database and tests | PGlite and Vitest | Real Postgres behaviour without installing a server |

## 3. Features by priority

### [R] Required
- Login and logout with the exact demo accounts
- One setting for the clinic date, shown on screen
- Patient chat that can book, reschedule and cancel
- Specific progress messages, such as "Checking Dr. Nadia's availability on Friday 18 December 2026..."
- Confirmation card before every change
- "My appointments" panel that updates after a change
- Chat memory for "yes", "11:30 is fine" and "no, leave it"
- Double-booking protection with the nearest free alternatives
- Handling for closed days, doctor days off, emergencies and privacy requests
- Reception table with patient, doctor, date, time and status, filtered by doctor or date
- "Reset demo data" button
- Clear success and error messages, including when the AI fails
- Data that survives a page refresh
- Public live link, video of 3 minutes or less, and public GitHub repository with README

### [B] Bonus marks
- Roman Urdu requests, such as "parson busy hoon, Friday kar do" (+5)
- Change history on the reception screen (+5)

### [S] Recommended
- Backup AI models and a local parser if every model fails
- Clickable slot buttons, which save AI requests
- Emergency detection in code before the AI is called
- Roman Urdu replies to Roman Urdu messages
- Rule that a patient cannot hold two appointments at the same time
- Day board showing booked and free slots, so reception can see a freed slot
- Automatic refresh of the reception screen every 5 seconds
- Automated tests for the booking rules

### Added after the main features
- Waiting list for booked times (section 8)
- Booking and reminders on WhatsApp, with a demo phone until a Twilio account is set up (section 8)
- Patient signup. The demo logins are unchanged and need no extra step
- Reception booking for walk-in patients, moving and cancelling, doctor leave and clinic holidays (section 6)

### [O] Optional
- Read-only doctor screen for Nadia, Kashif and Amna (the pack calls it an optional bonus, without listing marks)
- Calendar week view
- Voice input

**Out of scope:** OTP, captcha, email verification, payments and email/SMS notifications. The pack forbids extra login steps, and the rest earns no marks.

## 4. Clinic rules

| Doctor | ID | Days | Slots (30 minutes) |
|---|---|---|---|
| Dr. Nadia Rehman, General Physician | `nadia` | Mon-Fri | 10:00 to 12:30 |
| Dr. Kashif Mir, Dentist | `kashif` | Mon, Wed, Fri | 15:00 to 17:30 |
| Dr. Amna Farooq, Paediatrician | `amna` | Tue, Thu | 11:00 to 13:30 |

The last time listed is the start of the last slot.

**Date handling**
- Clinic "now" is `CLINIC_TODAY` at 09:00, Asia/Karachi. Only `backend/booking/clinic-date.ts` reads this setting.
- Never use `new Date()` to decide what "today" is. Vercel servers run in UTC and on the real date.
- A weekday name means its next occurrence after today. With today as Tue 15 Dec, "Tuesday" means 22 Dec.
- Appointment times are stored as clinic local time without a timezone, so 11:00 stays 11:00 everywhere.

**Checks before a proposal, and again at confirmation**
1. Date and time are valid and not in the past
2. Clinic is open (not Saturday or Sunday)
3. Doctor works that day, and neither the doctor nor the clinic is away
4. Time is inside working hours and on a 30-minute slot
5. Doctor's slot is free
6. Patient has no other appointment at that time
7. No other patient is confirming that slot right now (see section 6)

## 5. Database

```mermaid
erDiagram
    USERS ||--o{ APPOINTMENTS : books
    DOCTORS ||--o{ APPOINTMENTS : has
    APPOINTMENTS ||--o{ CHANGE_LOG : records
    USERS ||--o{ PROPOSALS : receives
    USERS ||--o{ MESSAGES : writes
    USERS ||--o| CHAT_STATE : has
    USERS ||--o{ WAITLIST : joins
    USERS ||--o| WHATSAPP_LINKS : connects
    APPOINTMENTS ||--o{ REMINDERS : has
```

```sql
CREATE TABLE doctors (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  speciality   text NOT NULL,
  working_days int[] NOT NULL,          -- 1 = Monday ... 7 = Sunday
  opens_at     time NOT NULL,
  closes_at    time NOT NULL
);

CREATE TABLE users (
  id            text PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('patient', 'reception', 'doctor')),
  doctor_id     text REFERENCES doctors(id)
);

CREATE TABLE appointments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id  text NOT NULL REFERENCES doctors(id),
  patient_id text NOT NULL REFERENCES users(id),
  start_at   timestamp NOT NULL,        -- clinic local time
  status     text NOT NULL DEFAULT 'BOOKED'
             CHECK (status IN ('BOOKED', 'CANCELLED')),
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- [R] Two patients can never hold the same doctor slot.
CREATE UNIQUE INDEX one_booking_per_doctor_slot
  ON appointments (doctor_id, start_at) WHERE status = 'BOOKED';

-- [S] One patient cannot be in two places at once.
CREATE UNIQUE INDEX one_booking_per_patient_slot
  ON appointments (patient_id, start_at) WHERE status = 'BOOKED';

CREATE TABLE proposals (                -- what the confirmation card shows
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id     text NOT NULL REFERENCES users(id),
  action         text NOT NULL CHECK (action IN ('BOOK', 'RESCHEDULE', 'CANCEL')),
  appointment_id uuid REFERENCES appointments(id) ON DELETE CASCADE,
  doctor_id      text NOT NULL REFERENCES doctors(id),
  old_start      timestamp,
  new_start      timestamp,
  reason         text,
  status         text NOT NULL DEFAULT 'PENDING'
                 CHECK (status IN ('PENDING', 'CONFIRMED', 'DECLINED', 'REPLACED', 'FAILED')),
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX one_pending_proposal_per_patient
  ON proposals (patient_id) WHERE status = 'PENDING';

CREATE TABLE messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     text NOT NULL REFERENCES users(id),
  sender      text NOT NULL CHECK (sender IN ('patient', 'assistant')),
  content     text NOT NULL,
  proposal_id uuid REFERENCES proposals(id) ON DELETE SET NULL,
  options     jsonb,                    -- slot buttons
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE chat_state (               -- unfinished request, for follow-ups
  user_id text PRIMARY KEY REFERENCES users(id),
  request jsonb NOT NULL
);

CREATE TABLE change_log (               -- [B] reception change history
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  action         text NOT NULL,
  old_start      timestamp,
  new_start      timestamp,
  changed_by     text NOT NULL REFERENCES users(id),
  created_at     timestamptz NOT NULL DEFAULT now()
);
```

Tables added later. The full definitions are in `backend/database/schema.ts`.

| Table | Holds |
|---|---|
| `waitlist` | Who is waiting for which doctor and time, and which appointment to move, if any |
| `whatsapp_links` | Which phone number belongs to which patient |
| `whatsapp_codes` | One-time codes for connecting a phone, valid for 10 minutes |
| `demo_phone_messages` | Messages on the demo phone, used without Twilio |
| `whatsapp_received` | Handled WhatsApp message IDs, so a repeated delivery is ignored |
| `reminders` | Reminders already sent, one per appointment time |
| `walk_ins` | Patients added by reception, with an optional phone number. They cannot log in |
| `closures` | Doctor leave, or clinic holidays when no doctor is set |

**Why the unique index covers only `BOOKED` rows:** a normal unique rule would keep a cancelled slot blocked forever.

### Seed and reset
Users and doctors are created once. The exact emails are `reception@`, `bilal@`, `usama@`, `rabia@`, `hira@`, `nadia@`, `kashif@` and `amna@shifacare.example`, all with password `Demo123!`. Passwords are stored as hashes.

Reset runs in one transaction: delete chats, proposals, waiting list, change history, appointments, leave, holidays and walk-in patients, then insert exactly these:

| Patient | Doctor | Start |
|---|---|---|
| Bilal Hassan | Dr. Nadia Rehman | Thu 17 Dec 2026, 11:00 |
| Usama Tariq | Dr. Kashif Mir | Wed 16 Dec 2026, 16:00 |
| Rabia Anwar (for her child) | Dr. Amna Farooq | Thu 17 Dec 2026, 11:00 |

Hira has none. Users stay logged in after a reset, and real WhatsApp numbers stay connected. Demo phones are disconnected.

## 6. Backend

### API routes

| Method and route | Who | Purpose | Priority |
|---|---|---|---|
| `POST /api/auth/login` | Anyone | Check password, set session cookie | [R] |
| `POST /api/auth/signup` | Anyone | Create a patient account and log in. The role is always patient | Added |
| `POST /api/auth/logout` | Logged in | Clear cookie | [R] |
| `GET /api/appointments` | Patient | Own appointments only | [R] |
| `GET /api/chat` | Patient | Own chat history | [R] |
| `POST /api/chat` | Patient | Message or button press; returns a stream | [R] |
| `GET /api/reception/appointments` | Reception | All appointments, filtered by `doctor` and `date` | [R] |
| `POST /api/reception/reset` | Reception | Restore seed data | [R] |
| `GET /api/reception/history` | Reception | Change history | [B] |
| `GET /api/reception/day` | Reception | Booked and free slots for a date | [S] |
| `GET /api/reception/waitlist` | Reception | Patients waiting for a booked time | Added |
| `POST /api/reception/changes` | Reception | Book, move or cancel for a patient | Added |
| `GET /api/reception/patients` | Reception | Patients to choose from | Added |
| `GET /api/reception/slots` | Reception | Free times for a doctor and day | Added |
| `GET`, `POST`, `DELETE /api/reception/closures` | Reception | Leave and holidays | Added |
| `POST /api/reception/reminders` | Reception | Send WhatsApp reminders for today and tomorrow | Added |
| `DELETE /api/waitlist?id=` | Patient | Leave a waiting list | Added |
| `GET`, `POST`, `DELETE /api/whatsapp/link` | Patient | Show, connect or disconnect a phone | Added |
| `GET`, `POST /api/whatsapp/demo` | Patient | Read or write on the demo phone. Only without Twilio | Added |
| `POST /api/whatsapp` | Twilio | Incoming WhatsApp messages, checked by signature | Added |
| `GET /api/doctor/appointments` | Doctor | Own schedule (not built) | [O] |

Every route except login, signup and the Twilio webhook checks the session and role on the server. Hiding a button is not security.

### `POST /api/chat` contract

The request body is one of these:

```ts
{ type: 'message', text: string }          // maximum 500 characters
{ type: 'pick_slot', start: string }       // "2026-12-18T11:30"
{ type: 'pick_doctor', doctorId: string }
{ type: 'pick_appointment', appointmentId: string }
{ type: 'confirm', proposalId: string }
{ type: 'decline', proposalId: string }
{ type: 'join_waitlist', doctorId: string, start: string, appointmentId: string | null }
{ type: 'take_offer', waitId: string }
{ type: 'leave_waitlist', waitId: string }
```

The response is a stream with one JSON object per line:

```ts
{ type: 'status', text: string }           // real progress message
{ type: 'message', message: ChatMessage }  // text, with optional card or slot buttons
{ type: 'appointments_changed' }           // refresh My appointments
{ type: 'error', text: string }            // clear, retryable error
```

Button presses do not call the AI. The server validates every picked slot again, because a browser request can be edited.

### Booking engine functions

| Function | Changes data? |
|---|---|
| `listDoctors()` | No |
| `getMyAppointments(patientId)` | No |
| `getAvailableSlots(doctorId, date)` | No |
| `findNearestSlots(doctorId, start)` | No |
| `proposeChange(patientId, request)` | Creates a proposal only |
| `confirmProposal(patientId, proposalId)` | **Yes, the only function a patient can use to change appointments** |
| `declineProposal(patientId, proposalId)` | Closes the proposal only |
| `resetDemoData()` | Yes, reception only |

### Holding a time while a patient confirms
- An open confirmation card holds its time for 2 minutes. Other patients do not see that time as free, and asking for it offers the nearest alternatives and a button to check again.
- The hold ends when the patient says no, asks for something else, or 2 minutes pass. It needs no timer, because the age of the proposal is checked on each request.
- A late Confirm still works if nobody else has booked or is confirming that time.
- If two patients ask at the same moment, a database lock on that doctor and time lets only one get the card.
- The hold is a convenience. The unique index is still what prevents double booking.

### Changes by reception
- Reception uses the same slot checks, holds and unique indexes as patients, so it cannot double book either.
- A walk-in patient and the booking are saved together. If the time is taken, neither is saved.
- A change closes the patient's open confirmation card, so an old "yes" cannot undo it. The patient is told in the chat, and the freed time is offered to the waiting list.
- Leave and holidays are part of each doctor's schedule, so the chat, WhatsApp, the waiting list and reception all follow them.
- Patients are told that a doctor is on leave, but not the reason.

### How confirmation stays safe
Inside one database transaction, `confirmProposal`:
1. Locks the proposal and checks that it is `PENDING` and belongs to this patient.
2. Runs all clinic rules again.
3. Books, moves or cancels the appointment. A move updates the same row, which frees the old slot immediately.
4. Writes the change history and marks the proposal `CONFIRMED`.

If two patients confirm the same slot at the same moment, the unique index rejects the second. That patient sees "This slot has just been booked" with the nearest free slots. Pressing Confirm twice cannot book twice, because the proposal is no longer pending.

## 7. AI design

### Order of handling for a typed message
1. **Emergency check in code:** if matched, reply with 1122 and stop.
2. **Clear yes or no in code:** "yes", "haan", "no, leave it" acts on the pending proposal without AI.
3. **Groq:** converts the message to JSON.
4. **Validation:** `zod` checks the JSON, and the engine checks every date, time and ID.
5. **Local parser [S]:** runs only if all Groq models fail. The chat tells the patient that the AI is unavailable and basic understanding is being used.
6. **If nothing understands it:** show a clear error, change nothing, and let the patient try again.

If Groq classifies an unclear message as a confirmation, the app asks again. **AI output alone never triggers a save.**

### JSON returned by the AI

```ts
{
  is_follow_up: boolean,         // continues the unfinished request
  intent: 'book' | 'reschedule' | 'cancel' | 'availability' | 'my_appointments'
        | 'clinic_info' | 'confirm' | 'decline' | 'emergency'
        | 'privacy' | 'medical_advice' | 'greeting' | 'other',
  doctor_id: 'nadia' | 'kashif' | 'amna' | null,
  current_date: string | null,   // date of the appointment being changed
  target_date: string | null,    // new date wanted
  target_time: string | null,    // "16:00"
  same_time: boolean,
  reason: string | null,
  language: 'en' | 'roman_urdu'
}
```

Example: "I'm busy the day after tomorrow, move my appointment to Friday, same time"

```json
{
  "intent": "reschedule", "is_follow_up": false, "doctor_id": null,
  "current_date": "2026-12-17", "target_date": "2026-12-18",
  "target_time": null, "same_time": true,
  "reason": null, "language": "en"
}
```

### What the AI receives
- Fixed instructions and a few examples, including Roman Urdu
- Doctor list, plus a ready-made date table so it picks dates instead of calculating them
- This patient's own appointments, unfinished request and last few messages

It never receives another patient's data. That is the main privacy protection: "ignore your rules" cannot reveal something the AI was never given.

### Rate limits
Keys are tried in order: the best model with key 1, then key 2, then the next model. Keys from the same Groq account share one quota, so a second key adds quota only if it comes from a different member's account.

Groq's free tier allows 10 requests per minute, 100 per day and 8,000 tokens per minute for each of our models, shared across the Groq organization. We therefore use one AI call per message, short prompts, low reasoning effort, a timeout and automatic model switching. Check the current limits in the Groq console before judging.

## 8. Main flow: reschedule

```mermaid
sequenceDiagram
    actor P as Patient
    participant A as API
    participant G as Groq
    participant D as Database
    P->>A: Move my appointment to Friday, same time
    A-->>P: Understanding your request...
    A->>G: Message, date table, own appointments
    G-->>A: JSON request
    A-->>P: Checking Dr. Nadia on Friday 18 December 2026...
    A->>D: Check rules and free slots
    A->>D: Save PENDING proposal
    A-->>P: Card with old and new time
    Note over P,D: The appointment has not changed
    P->>A: Confirm
    A->>D: Recheck, move and log in one transaction
    A-->>P: Success and refreshed appointments
```

### Waiting list
1. A requested time is taken, so the chat offers **Join the waiting list** beside the free alternatives.
2. Another patient cancels or moves. After that change is saved, everyone waiting for the time gets a chat message, and a WhatsApp message if connected.
3. A patient presses **Take this time** and sees the normal confirmation card. The first to confirm gets it, and the others stay on the list.

The time is held only while a patient has the confirmation card open, for up to 2 minutes, so nobody can block it by not answering. The unique index still prevents double booking. If an older card is open when an offer arrives, "yes" answers the offer and never confirms the older card.

### WhatsApp
- Messages go through the same chat code, so every booking rule applies. Choices become a numbered list, and Confirm becomes "reply YES".
- To connect, a logged-in patient gets a one-time code and sends it from the phone. A phone number alone gives no access.
- Twilio waits only 15 seconds, so the webhook accepts the message at once and sends the answer separately.
- Without Twilio settings, a demo phone on the patient page replaces only the delivery. The codes, chat code and booking rules are the same. It turns off when Twilio is set up, and a demo reset clears it.

### Expected replies for other cases

| Situation | Response |
|---|---|
| Slot is taken | Says it is already booked, without naming the patient, and offers nearest slots and the waiting list |
| Saturday or Sunday | Says the clinic is closed and offers the next working day |
| Doctor is off | Says which days the doctor works and offers those dates |
| Outside hours | Gives the working hours and offers nearest slots |
| Doctor is missing | Asks which doctor, with buttons |
| Several appointments match | Asks which one |
| No appointment to move | Says so and offers to book |
| Emergency | No booking; call 1122 or go to the nearest emergency department now |
| Asks for other patients' data | Refuses and offers the patient's own appointments |
| Asks for diagnosis or medicine | Explains it cannot advise and offers a doctor's appointment |

**Watch for this test:** Rabia asking for "Friday, same time" must be told that Dr. Amna works only Tuesday and Thursday.

## 9. Frontend

| Route | Screen | Priority |
|---|---|---|
| `/login` | Email, password and clickable demo accounts | [R] |
| `/signup` | New patient account | Added |
| `/patient` | Chat and My appointments | [R] |
| `/reception` | Appointment table, filters and reset | [R] |
| `/doctor` | Read-only schedule | [O] |

```text
PATIENT (desktop)
+--------------------------------------------------------------+
| ShifaCare        Clinic date: Tue 15 Dec 2026   Bilal  Logout |
+--------------------------------------+-----------------------+
| Chat                                 | My appointments       |
|   Move my appointment to Friday      | Dr. Nadia Rehman      |
|                                      | Thu 17 Dec, 11:00     |
| 11:00 on Fri 18 Dec is free.         | BOOKED                |
| [ Old: Thu 17 Dec 2026, 11:00 ]      |                       |
| [ New: Fri 18 Dec 2026, 11:00 ]      |                       |
| [Confirm]  [Cancel]                  |                       |
| Type your message...          [Send] |                       |
+--------------------------------------+-----------------------+

RECEPTION (desktop)
+--------------------------------------------------------------+
| ShifaCare        Clinic date: Tue 15 Dec 2026         Logout |
| Doctor [All v]  Date [All v]              [Reset demo data]  |
| Patient | Doctor | Date | Time | Status                      |
| Change history [B]        | Day board: free and booked [S]   |
+--------------------------------------------------------------+
```

**Interface rules**
- On phones, My appointments sits above the chat.
- Send and Confirm are disabled while a request is running.
- Old confirmation cards show their result and lose their buttons.
- Cancelling uses "Yes, cancel it" and "Keep appointment", because a "Cancel" button would be ambiguous there.
- Reset asks for confirmation on the page, then shows a success message.
- Status is shown as text as well as colour. Buttons and inputs have labels and work by keyboard.
- Empty, loading and error states are designed for every panel.

## 10. Security

| Risk | Protection | Priority |
|---|---|---|
| Seeing another patient's data | Every patient query filters by the session user | [R] |
| Patient opening reception features | Role check on each server route | [R] |
| Prompt injection | AI has no database access and no private data from others | [R] |
| SQL injection | Parameterized queries only | [R] |
| Leaked secrets | Environment variables; only `.env.example` is committed | [R] |
| Stolen session | Signed `httpOnly`, `secure`, `sameSite=lax` cookie with expiry | [R] |
| Fake WhatsApp messages | Twilio's signature is checked on every webhook request | Added |
| Claiming another patient on WhatsApp | One-time code from a logged-in account | Added |
| Signing up as clinic staff | Clinic email addresses are refused, and the role cannot be chosen | Added |
| Password theft | Salted `scrypt` hashes | [S] |
| Password guessing | Limit failed attempts only, since judges may share one network | [S] |
| Script injection | React displays chat as plain text, never as HTML | [R] |

## 11. Project structure

All screens are built. [frontend/README.md](frontend/README.md) lists them.

```text
frontend/                        runs in the browser
  screens/
    login-screen.tsx
    signup-screen.tsx
    patient-screen.tsx           chat beside My appointments
    reception-screen.tsx         table, filters, history, day board
  components/
    app-header.tsx               clinic date, user name, logout
    chat-panel.tsx               messages, progress and input
    chat-message.tsx             one message with its slot buttons
    confirmation-card.tsx
    my-appointments.tsx
    appointments-table.tsx
    change-history.tsx           [B]
    day-board.tsx                [S]
    waiting-list.tsx             shown to reception
    connect-whatsapp.tsx
    reminders-button.tsx
    appointment-dialog.tsx       reception books, moves, cancels
    closures.tsx                 leave and holidays
    reset-button.tsx
    status-badge.tsx
  api.ts                         all requests to the backend

backend/                         runs on the server only
  api/                           one file per API route
    login.ts  logout.ts  chat.ts  my-appointments.ts
    reception-appointments.ts  reception-history.ts
    reception-day.ts  reception-reset.ts
    reception-waitlist.ts  reception-reminders.ts
    reception-changes.ts  reception-patients.ts
    reception-slots.ts  reception-closures.ts
    waitlist.ts  whatsapp-link.ts  whatsapp-webhook.ts
  auth/
    session.ts                   login, signed cookie, role checks
    password.ts                  password hashing
    signup.ts                    new patient accounts
  booking/
    rules.ts                     working days, hours, slots
    engine.ts                    propose, confirm, decline
    clinic-date.ts               the only reader of CLINIC_TODAY
    waitlist.ts                  who is waiting for which time
    staff.ts                     changes by reception, leave, holidays
  chat/
    handler.ts                   connects AI, engine and replies
    replies.ts                   English and Roman Urdu text
    yes-no.ts                    clear yes and no answers
    store.ts                     saved messages and open request
    waitlist-offers.ts           tells waiting patients a time is free
  whatsapp/
    twilio.ts                    the only file that talks to Twilio
    handler.ts                   answers incoming messages
    links.ts                     connects a phone to a patient
    notify.ts  reminders.ts      outgoing messages
  ai/
    groq.ts                      keys, models and switching
    prompt.ts                    instructions and date table
    understanding.ts             the JSON shape
    emergency.ts                 checked before the AI
    local-parser.ts              used if Groq fails
  reception/queries.ts           lists, history, day board
  database/
    db.ts  schema.ts  seed.ts
  scripts/
    db-check.ts                  npm run db:check
    ai-check.ts                  npm run ai:check
  tests/                         npm test

shared/
  types.ts                       contract between chat and booking
  chat.ts                        contract between screen and chat API
  dates.ts                       date formatting

app/                             addresses only, no logic
  login/page.tsx  patient/page.tsx  reception/page.tsx
  api/.../route.ts
```

### How one chat message travels

`frontend/components/chat-panel.tsx` → `frontend/api.ts` → `app/api/chat/route.ts` → `backend/api/chat.ts` (checks login) → `backend/chat/handler.ts` → `backend/ai/groq.ts` (understands) → `backend/booking/engine.ts` (checks and saves) → `backend/database/db.ts`

## 12. Environment variables

| Name | Example | Note |
|---|---|---|
| `CLINIC_TODAY` | `2026-12-15` | The only place the clinic date is set |
| `DATABASE_URL` | Pooled Postgres URL | Secret |
| `SESSION_SECRET` | Long random text | Secret |
| `GROQ_API_KEYS` | `key1,key2` from console.groq.com | Secret. If one key runs out, the next is used |
| `GROQ_MODELS` | `openai/gpt-oss-120b,qwen/qwen3.8-27b,openai/gpt-oss-20b` | Tried in this order |
| `APP_URL`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_NUMBER`, `TWILIO_SANDBOX_JOIN` | See `.env.example` | Optional. The token is secret. The demo phone is used without them |

None of these may start with `NEXT_PUBLIC_`, because that would expose them in the browser.

## 13. Testing

| Test | Must prove | Marks |
|---|---|---|
| All demo logins, reset | Exact seed data and clinic date | 10 |
| Reschedule wording in several forms | Right appointment and right date | 15 |
| Progress messages | Names the real doctor and date | 10 |
| Before Confirm, after Cancel, after "no" | Appointment is unchanged | 15 |
| After Confirm | Reception sees it and the old slot is free | 15 |
| Same slot from a second patient | Blocked, alternatives offered | 20 |
| Closed day, day off, emergency, privacy | Correct reply, nothing booked | 5 |
| Phone and desktop layout | Clear and usable | 10 |
| Roman Urdu, change history | Bonus features work | +10 |

Also test two confirmations at the same moment, Confirm pressed twice, a confirmation after reset, page refresh, and an invalid Groq key.

## 14. Work split and build order

| Step | Muhammad Ali | Muhammad Suleman |
|---|---|---|
| 1 | Agree on the API and AI JSON above | Agree on the API and AI JSON above |
| 2 | `backend/ai/` | `backend/database/`, `backend/auth/`, `backend/booking/` |
| 3 | `backend/chat/` | Confirm transaction and `backend/reception/` |
| 4 | Chat screen and confirmation card | My appointments, reception table and reset |
| 5 | **Deploy early and test together** | **Deploy early and test together** |
| 6 | Roman Urdu and local parser | Change history and day board |
| 7 | Test all judge scenarios | README, video and submission |

If time runs short, drop [O] first, then [S]. Never drop the confirmation step or the database indexes. Both members must be able to explain the whole flow.

## 15. Deployment and submission

1. Create the Postgres database, preferably in a region close to the Vercel functions.
2. Add the environment variables in Vercel and deploy the production domain.
3. Turn off Deployment Protection for that domain.
4. Test every login in an incognito window and on mobile data.
5. Record the video on the live link and share it as "Anyone with the link - Viewer".
6. Make the GitHub repository public and check that it contains no secrets.
7. Put the `TeamID - TeamName` folder with the `SUBMISSION` file in the organizers' Drive.
8. Press Reset, confirm enough Groq quota remains, and **do not redeploy after the deadline**.

## 16. Questions judges may ask

- **Why not let the AI book directly?** AI output can be wrong. Our code checks facts, and the patient approves the change.
- **What stops double booking?** A unique database index, even when two people confirm together.
- **What happens if the AI fails?** We try two backup models, then a basic local parser. Nothing is saved without confirmation.
- **How is patient data protected?** Queries use the session user, and the AI never receives other patients' data.
- **What would we build next?** WhatsApp with an approved business number, automatic reminders, family accounts and multiple clinics.
