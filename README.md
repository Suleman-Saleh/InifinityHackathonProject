# ShifaCare AI Clinic Booking Assistant

Patients book, move and cancel clinic appointments by chatting in plain language. The backend checks the real schedule, and nothing changes until the patient confirms.

**Team:** Muhammad Ali, Muhammad Suleman

**Status:** the backend is finished and tested. The screens are next, so opening the app in a browser still shows the starter page.

## Run it

Requires Node.js 22 or newer.

```bash
npm install
cp .env.example .env.local
npm run db:check   # create the database and print the demo data
npm test           # run all tests, no AI key needed
npm run ai:check   # test 16 real messages with Groq, uses daily quota
npm run dev        # start the app at http://localhost:3000
```

With `DATABASE_URL` empty, a local PostgreSQL database is created in `.data/`. To use Neon or Supabase, put its pooled connection string in `.env.local`. Tables and demo data are created on first use.

Stop `npm run dev` before running `npm run db:check` on the local database, because only one program can open it at a time.

For real AI answers, put your Groq key in `.env.local` as `GROQ_API_KEYS`. Without a key, the chat uses its basic local parser.

## Folders

| Folder | Contains |
|---|---|
| `frontend/` | Screens and components |
| `backend/` | Database, login, booking rules, AI, chat and API code |
| `shared/` | Types and date helpers used by both |
| `app/` | Short files that connect web addresses to the other folders |

## Documents

- [REQUIREMENTS.md](REQUIREMENTS.md): what we must build
- [ARCHITECTURE.md](ARCHITECTURE.md): how it works
- [WORK_SPLIT.md](WORK_SPLIT.md): who builds what
- [frontend/README.md](frontend/README.md): screens to build and the API they use
