# Final Improvements

Team Dual Byte: Muhammad Ali, Muhammad Suleman

All required features and both bonuses (Roman Urdu and change history) are built. The challenge pack lists no marks for other extras, so this plan makes what we have **faster and more reliable for the judge** first. New features come second.

Tick an item only after testing it on the live link.

## Before judging, in this order

Run the judge tests on the live link before changing anything, so we know the current version works.

| # | Task | Owner | Why | Marks it supports |
|---|---|---|---|---|
| 1 | Add a second Groq key | Suleman | Our current keys share one quota. If it runs out, the chat falls back to basic understanding | All chat tests |
| 2 | Refresh My appointments automatically | Ali | After a reset in another tab, it shows old data until the page is reloaded | Login and reset (10), saving (15) |
| 3 | Test 10-15 different phrasings with Groq | Both | People word the same request in many ways | Understanding (15), edge case (5) |
| 4 | Highlight changed appointments for reception | Suleman | A change is visible without opening the history | Reception view (15), interface (10) |
| 5 | Check every screen on a real phone | Both | The app may be opened on a phone | Interface (10) |
| 6 | Open the app a few minutes before judging | Suleman | The first load is slow after the database has been idle | Overall |

### 1. Second Groq key
- [ ] Create a key in Suleman's own Groq account
- [ ] Add it to `GROQ_API_KEYS` in Vercel, after a comma, then redeploy
- [ ] Never put the key in this repository or in a chat

### 2. My appointments refresh
- [ ] The panel updates by itself after a reset or a change made in another tab or on another device
- [ ] It does not flicker or show an error during a short connection problem

### 3. Different phrasings
- [ ] Reschedule, book and cancel, each worded in several ways
- [ ] Different patients, doctors, days and times
- [ ] Roman Urdu, including mixed Urdu and English
- [ ] Follow-ups, such as "11:30 is fine" and "No, leave it"
- [ ] Fix any misunderstanding and add a test for it

This uses the daily Groq quota, so do it after adding the second key and keep enough for judging.

### 4. Reception highlight
- [ ] Show a short note on changed rows, such as "Moved from Thu 17 Dec 11:00"
- [ ] The note disappears after "Reset demo data"

### 5. Phone check
- [ ] Login, patient and reception screens, using mobile data
- [ ] Every demo account can log in

### 6. Just before judging
- [ ] Press "Reset demo data"
- [ ] Open the live link and log in once

## If there is time left

Pick **one**. We prefer the first, because it helps real patients and builds on the AI we already have.

| Idea | Benefit | Watch out for |
|---|---|---|
| **Urdu script**, such as "جمعہ کو کر دیں" | Patients can write in the script they know | Emergency words need Urdu versions too |
| **Smarter time requests**, such as "any morning next week" or "the earliest dentist slot" | Fewer messages to find a time | Needs new rules and tests |
| **Voice input** | Helps patients who find typing hard | Not reliable in every browser or in a noisy room |
| **Calendar view for reception** | Shows the week at a glance | The day view already shows free and booked slots |

## Not planned for the hackathon

WhatsApp messages, payments and signup. They add risk close to the deadline, and the pack says signup is not needed.

## As a real product

This is our answer to "What would you build next?"

1. **Reach patients where they are:** booking and reminders on WhatsApp.
2. **Fewer missed appointments:** reminders, and a waiting list that offers cancelled slots to other patients.
3. **More for staff:** walk-in patients, editing appointments, and doctor leave and holidays.
4. **Family accounts:** Rabia books for her child, but the app has no separate record for the child.
5. **Ready for real patients:** login by phone number, privacy consent, and a log of who viewed which data.
6. **Growth:** several clinics, each with its own doctors and hours.

In a short demo, lead with **WhatsApp reminders and the waiting list**. They are easy to explain and address missed appointments and empty slots.

## When to stop

Finish the "Before judging" tasks, then record the demo video. After that, change only what is broken. Every push to `main` may redeploy the live app, so the last push must be before the deadline.
