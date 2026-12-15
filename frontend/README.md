# Frontend

Screens and components that run in the browser. **Nothing is built here yet.** The backend they need is finished and tested.

## Files to build

| File | Owner |
|---|---|
| `api.ts` (all requests to the backend) | Ali |
| `screens/patient-screen.tsx` | Ali |
| `components/chat-panel.tsx` | Ali |
| `components/chat-message.tsx` | Ali |
| `components/confirmation-card.tsx` | Ali |
| `screens/login-screen.tsx` | Suleman |
| `screens/reception-screen.tsx` | Suleman |
| `components/app-header.tsx` | Suleman |
| `components/my-appointments.tsx` | Suleman |
| `components/appointments-table.tsx` | Suleman |
| `components/reset-button.tsx` | Suleman |
| `components/status-badge.tsx` | Suleman |
| `components/change-history.tsx` | Suleman |
| `components/day-board.tsx` | Suleman |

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
