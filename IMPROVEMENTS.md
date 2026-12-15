# Final Improvements

Team Dual Byte: Muhammad Ali, Muhammad Suleman

All required features and both bonuses (Roman Urdu and change history) are built. The challenge pack lists no marks for other extras, so this plan focuses on making what we have more reliable and easier to see.

Tick an item only after testing it on the live link.

## To do, in this order

| # | Task | Owner | Why | Marks it supports |
|---|---|---|---|---|
| 1 | Add a second Groq key | Suleman | The AI keeps working if one account runs out of quota | All chat tests |
| 2 | Test 10-15 different phrasings with Groq | Both | People word the same request in many ways | Understanding (15), edge case (5) |
| 3 | Highlight changed appointments for reception | Suleman | A change is visible without opening the history | Reception view (15), interface (10) |
| 4 | Check every screen on a real phone | Both | The app may be opened on a phone | Interface (10) |
| 5 | Open the app a few minutes before judging | Suleman | The first load is slow after the database has been idle | Overall |

### 1. Second Groq key
- [ ] Create a key in Suleman's own Groq account
- [ ] Add it to `GROQ_API_KEYS` in Vercel, after a comma, then redeploy
- [ ] Never put the key in this repository or in a chat

### 2. Different phrasings
- [ ] Reschedule, book and cancel, each worded in several ways
- [ ] Different patients, doctors, days and times
- [ ] Roman Urdu, including mixed Urdu and English
- [ ] Follow-ups, such as "11:30 is fine" and "No, leave it"
- [ ] Fix any misunderstanding and add a test for it

This uses the daily Groq quota, so do it after adding the second key and keep enough for judging.

### 3. Reception highlight
- [ ] Show a short note on changed rows, such as "Moved from Thu 17 Dec 11:00"
- [ ] The note disappears after "Reset demo data"

### 4. Phone check
- [ ] Login, patient and reception screens, using mobile data
- [ ] Every demo account can log in

### 5. Before judging
- [ ] Press "Reset demo data"
- [ ] Open the live link and log in once

## Only if there is plenty of time

| Idea | Why it can wait |
|---|---|
| Voice input | Does not work reliably in every browser |
| Calendar view for reception | The day view already shows free and booked slots |

## Not planned

WhatsApp reminders, payments and signup. They add risk close to the deadline, and the pack says signup is not needed.

## When to stop

Finish tasks 1 to 4, then record the demo video. After that, change only what is broken. Every push to `main` may redeploy the live app, so the last push must be before the deadline.
