# ShifaCare AI Clinic Booking Assistant

Patients book, move and cancel clinic appointments by chatting in plain language. The backend checks the real schedule, and nothing changes until the patient confirms.

**Team:** Muhammad Ali, Muhammad Suleman

**Status:** the database is ready. Login, booking rules, chat and screens are next.

## Run it

Requires Node.js 22 or newer.

```bash
npm install
cp .env.example .env.local
npm run db:check   # create the database and print the demo data
npm test           # run the database tests
npm run dev        # start the app at http://localhost:3000
```

With `DATABASE_URL` empty, a local PostgreSQL database is created in `.data/`. To use Neon or Supabase, put its pooled connection string in `.env.local`. Tables and demo data are created on first use.

Stop `npm run dev` before running `npm run db:check` on the local database, because only one program can open it at a time.

## Documents

- [REQUIREMENTS.md](REQUIREMENTS.md): what we must build
- [ARCHITECTURE.md](ARCHITECTURE.md): how it works
- [WORK_SPLIT.md](WORK_SPLIT.md): who builds what
