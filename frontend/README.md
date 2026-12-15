# Frontend

Screens and components that run in the browser. The chat is built. The other screens are next, and the backend they need is finished and tested.

## Files

| File | Owner | Status |
|---|---|---|
| `api.ts` (all requests to the backend) | Ali | Built |
| `screens/patient-screen.tsx` | Ali | Built |
| `components/chat-panel.tsx` | Ali | Built |
| `components/chat-message.tsx` | Ali | Built |
| `components/confirmation-card.tsx` | Ali | Built |
| `screens/login-screen.tsx` | Suleman | To build |
| `screens/reception-screen.tsx` | Suleman | To build |
| `components/app-header.tsx` | Suleman | To build |
| `components/my-appointments.tsx` | Suleman | To build |
| `components/appointments-table.tsx` | Suleman | To build |
| `components/reset-button.tsx` | Suleman | To build |
| `components/status-badge.tsx` | Suleman | To build |
| `components/change-history.tsx` | Suleman | To build |
| `components/day-board.tsx` | Suleman | To build |

## Suleman: start here

1. Use `apiGet` and `apiPost` from `api.ts`. They already handle expired logins and error messages.
2. In `screens/patient-screen.tsx`, replace the temporary header and add My appointments where the comments are. Reload the panel whenever `version` changes.
3. Copy `app/patient/page.tsx` for the reception page. `/` still shows the starter page and should redirect to `/login`.
4. Use the shared colours from `app/globals.css`, such as `bg-brand`, `text-muted` and `border-line`.

## Rules

- Import only from `frontend/` and `shared/`, never from `backend/`.
- Pages in `app/` check the login with `getCurrentUser()` and pass the user and clinic date to the screen.
- Never use `new Date()` for "today". Use the clinic date passed to the screen.

## Backend requests

| Request | Returns |
|---|---|
| `POST /api/auth/login` with `{ email, password }` | `{ home }`, the page to open |
| `POST /api/auth/logout` | `{ ok }` |
| `GET /api/appointments` | `{ appointments }` for the logged-in patient |
| `GET /api/chat` | `{ messages }` |
| `POST /api/chat` with a `ChatAction` | A stream with one `ChatEvent` per line |
| `GET /api/reception/appointments?doctor=nadia&date=2026-12-17` | `{ appointments }`; both filters are optional |
| `GET /api/reception/history` | `{ history }` |
| `GET /api/reception/day?date=2026-12-17` | `{ date, board }` |
| `POST /api/reception/reset` | `{ ok }` |

Errors return `{ error }` with a message that can be shown to the user. Chat types are in `shared/chat.ts`, and appointment types in `shared/types.ts`.
