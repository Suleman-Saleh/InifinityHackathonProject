# Frontend

Screens and components that run in the browser. All screens are built.

## Files

| File | Owner | Status |
|---|---|---|
| `api.ts` (all requests to the backend) | Ali | Built |
| `screens/patient-screen.tsx` | Ali | Built |
| `components/chat-panel.tsx` | Ali | Built |
| `components/chat-message.tsx` | Ali | Built |
| `components/confirmation-card.tsx` | Ali | Built |
| `components/voice-button.tsx` | Suleman | Built |
| `screens/login-screen.tsx` | Suleman | Built |
| `screens/reception-screen.tsx` | Suleman | Built |
| `components/logo-mark.tsx` | Ali | Built |
| `components/app-header.tsx` | Suleman | Built |
| `components/my-appointments.tsx` | Suleman | Built |
| `components/appointments-table.tsx` | Suleman | Built |
| `components/reset-button.tsx` | Suleman | Built |
| `components/status-badge.tsx` | Suleman | Built |
| `components/change-history.tsx` | Suleman | Built |
| `components/day-board.tsx` | Suleman | Built |
| `components/week-calendar.tsx` | Suleman | Built |

## Rules

- Use `apiGet` and `apiPost` from `api.ts` for requests. They handle expired logins and error messages.
- Use the shared colours from `app/globals.css`, such as `bg-brand`, `text-muted` and `border-line`.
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
