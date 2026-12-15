<img src="public/logo.svg" alt="ShifaCare Family Clinic" width="320">

# AI Clinic Booking Assistant

Patients book, move and cancel clinic appointments by chatting in English, Roman Urdu or Urdu script. The AI understands the request, the backend checks the real schedule, and nothing changes until the patient confirms.

Built for Infinity Hack '26, 15 December 2026.

| | |
|---|---|
| **Live app** | https://inifinity-hackathon-project.vercel.app |
| **Demo video** | [Watch on Google Drive](https://drive.google.com/drive/folders/1K4NXXNpAqvBZsCiPP1OIthSTjX5o8V6a?usp=sharing) |
| **Team name** | Dual Byte |
| **Members** | Muhammad Ali, Muhammad Suleman |

## Try it

Every account uses the password `Demo123!`. The login screen also has one-click buttons for reception and the patients.

| Email | Role | Starting appointment |
|---|---|---|
| `reception@shifacare.example` | Reception (admin) | |
| `bilal@shifacare.example` | Patient | Dr. Nadia, Thu 17 Dec, 11:00 |
| `usama@shifacare.example` | Patient | Dr. Kashif, Wed 16 Dec, 16:00 |
| `rabia@shifacare.example` | Patient | Dr. Amna, Thu 17 Dec, 11:00 |
| `hira@shifacare.example` | Patient | None |
| `nadia@`, `kashif@`, `amna@shifacare.example` | Doctor (read-only) | |

The app treats now as **Tuesday 15 December 2026, 09:00** in Karachi.

1. Log in as reception and press **Reset demo data**.
2. As Bilal, type: *I'm busy the day after tomorrow, please move my appointment to Friday, same time*. Check the card, then press **Confirm**.
3. As reception, see the new time and the change history.
4. As Hira, type: *Book Dr. Nadia on Friday at 11*. The slot is refused and free times are offered.

To see the waiting list, reset the data and use two browsers. As Hira, ask for *Dr. Nadia on Thursday at 11* and press **Join the waiting list**. As Bilal, type *cancel my appointment* and confirm. Hira is offered the time within about five seconds.

Also try *parson busy hoon, Friday kar do* as Bilal after a reset, or *Dentist on Tuesday at 4* as Hira.

## Features

**Patients**
- Create an account with a name, email and password, or use a demo account
- Book, move or cancel in normal language, with follow-ups such as "11:30 is fine" or "No, leave it"
- Progress messages that name the real doctor and date being checked
- A confirmation card with the old and new times before every change
- Buttons for free times when a slot is taken, the clinic is closed or the doctor is off
- A waiting list: if a booked time becomes free, everyone waiting for it is told in the chat, and the first to confirm gets it
- Messages in English, Roman Urdu or Urdu script, with Roman Urdu replies to Urdu messages
- A My appointments panel that updates after each change, including changes made in another tab or on another device
- Voice input in English or Urdu. The text appears in the message box, and nothing is sent until the patient presses Send

**Reception**
- All appointments, with doctor and date filters
- A Monday to Friday calendar of booked appointments
- Change history, such as "Rescheduled from Thu 17 Dec 11:00 to Fri 18 Dec 11:00 by patient"
- A day view of free and booked slots
- The waiting list
- Book for walk-in patients or existing ones, and move or cancel any upcoming appointment. Patients who use the app are told in their chat
- Doctor leave and clinic holidays. Those days are closed for new bookings, and existing bookings are marked as needing a new time
- Automatic refresh every 5 seconds, and a reset button for the demo data

**Safety**
- Emergency messages are told to call 1122, and nothing is booked
- No diagnosis, medicine names or doses
- Patients can see only their own appointments

## How it works

1. The patient sends a message.
2. Groq turns it into JSON: the intent, doctor, date and time. It cannot access the database.
3. The backend checks the clinic rules and free slots, then saves a **proposal**. The appointment has not changed.
4. The patient confirms. The backend checks everything again and saves the change in one database transaction.

| Question | Answer |
|---|---|
| What stops double booking? | A unique database index on doctor and start time for booked appointments. If two patients confirm together, only one succeeds. |
| What if two patients want the same free time? | The first one to see a confirmation card holds it for 2 minutes. Others are offered different times and can check it again. |
| Can the AI change an appointment? | No. Only a clear yes or the Confirm button can, and code handles both. |
| What if Groq fails? | The app tries other keys and models, then a basic local parser. If that cannot understand the message, it says so and changes nothing. |
| How is patient data protected? | The patient's identity comes from the login session, and the AI is never sent another patient's data. |

More detail is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Stack

| Part | Technology |
|---|---|
| Frontend and API | Next.js 16, React 19, TypeScript, Tailwind CSS |
| Database | PostgreSQL. PGlite is used for local work and tests |
| AI | Groq: `openai/gpt-oss-120b`, with `qwen/qwen3.8-27b` and `openai/gpt-oss-20b` as backups |
| Validation and tests | Zod, Vitest |

| Folder | Contains |
|---|---|
| `frontend/` | Screens and components |
| `backend/` | Database, login, booking rules, AI, chat and API code |
| `shared/` | Types and date helpers used by both |
| `app/` | Short files that connect web addresses to the other folders |

## Set up and run

Requires Node.js 22 or newer.

```bash
git clone https://github.com/Suleman-Saleh/InifinityHackathonProject.git
cd InifinityHackathonProject
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:3000
```

Tables and demo data are created automatically on first use.

### Environment variables

| Name | Purpose |
|---|---|
| `CLINIC_TODAY` | The clinic's date, `2026-12-15`. The only place it is set |
| `DATABASE_URL` | PostgreSQL connection string. Leave empty locally to use a database in `.data/`. Required on Vercel |
| `SESSION_SECRET` | Signs login sessions. At least 32 characters. Create one with `openssl rand -hex 32` |
| `GROQ_API_KEYS` | One or more Groq keys, separated by commas. Without one, the basic local parser is used |
| `GROQ_MODELS` | Groq models in the order to try them |
| `APP_URL`, `TWILIO_...` | Optional. See [WhatsApp](#whatsapp-optional) |

Real values belong in `.env.local` or the hosting settings, never in this repository.

### Commands

| Command | Purpose |
|---|---|
| `npm test` | Run all tests. No AI key needed |
| `npm run build` | Create the production build |
| `npm run db:check` | Print the accounts and appointments in the database |
| `npm run ai:check` | Send 17 real messages to Groq. Uses the daily quota |

With the local database, stop `npm run dev` before running `npm run db:check`, because only one program can open it at a time.

## WhatsApp (optional)

Patients can book, move and cancel on WhatsApp, and reception can send reminders. Messages use the same assistant and booking rules as the website.

**Without a Twilio account**, the website shows a demo phone instead, marked "not real WhatsApp". Log in as a patient, press **Connect WhatsApp**, then **Open demo phone**, and send the code. Linking, booking and reminders then work as they would on a real phone.

**To use real WhatsApp:**

1. Create a [Twilio](https://console.twilio.com) account and open **Messaging > Try it out > Send a WhatsApp message**.
2. Under **Sandbox settings**, set **When a message comes in** to `https://YOUR-APP/api/whatsapp` with method `POST`.
3. Fill in `APP_URL` and the `TWILIO_...` values from `.env.example`, then redeploy.
4. Log in as a patient, press **Connect WhatsApp** and send the code shown.

Each request is checked against Twilio's signature, and a phone sees appointments only after sending a one-time code from a logged-in account.

Twilio's free number is for testing. Real patients need an approved WhatsApp Business number, and reminders sent more than 24 hours after a patient's last message need a template approved by WhatsApp.

## Known limitations

- **AI quota:** Groq's free plan limits requests per minute and per day. When it runs out, the local parser handles only simple requests.
- **Fixed clinic time:** the date can be changed in one setting, but the time always stays at 09:00.
- **Public demo:** the reception password is public, so anyone can see the names of people who sign up. Do not use real details.
- **Simple accounts:** emails are not verified, and there is no password reset. A demo reset clears bookings but keeps accounts.
- **One open request:** a new booking request replaces the patient's unconfirmed one.
- **Voice input:** hidden in browsers without speech recognition. The browser may send the recording to its own speech service.
- **Urdu script:** understood in messages, but replies are in Roman Urdu. Without Groq, only common words are recognised.
- **Leave does not move bookings:** reception moves or cancels each marked appointment.
- **Editing keeps the doctor:** to change doctor, cancel and book again.
- **Walk-in patients cannot log in:** reception manages their appointments.
- **Login protection:** failed login attempts are counted per server, so this is a basic limit.
- **Waiting list:** a patient waits for one exact time, not for any time that day. When it becomes free, it is held only once a patient presses **Take this time**.
- **Real WhatsApp needs Twilio:** until an account is set up, a demo phone on the website stands in for it.
- **Reminders are sent by reception:** a button sends them for today and tomorrow. There is no automatic schedule, because the demo date is fixed.

## Project documents

- [REQUIREMENTS.md](REQUIREMENTS.md): what we set out to build
- [ARCHITECTURE.md](ARCHITECTURE.md): design decisions and database
- [frontend/README.md](frontend/README.md): screens and the API they use
