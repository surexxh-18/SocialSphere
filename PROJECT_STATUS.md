# CircleConnect — Project Status

## Current Phase
- **Current Phase**: Fast MVP Complete — Verified Build, Tests, and LAN Production Serving
- **Last Updated**: 2026-12-08

## Completed Milestones
- [x] **PHASE 0 — Planning**: Architecture, database schema, API/Socket.IO contracts, setup/diagnostic docs, and folder tree created.
- [x] **Step 1 — Setup**: Root, `shared/types`, `backend` (Express + TypeScript + Socket.IO + Prisma + Vitest), and `frontend` (React 19 + TypeScript + Vite + Tailwind CSS + React Router) initialized and dependencies installed.
- [x] **Step 2 — Database & Authentication**: SQLite WAL mode + Prisma migration (`20261207162620_init`), `bcrypt` password hashing, atomic first-user `HOST_ADMIN` bootstrap protected by a server-only one-time secret, `HttpOnly; SameSite=Lax` DB-backed session cookies, and `X-CSRF-Token` validation.
- [x] **Step 3 — Private Circle**: Circle creation (`HOST_ADMIN`), high-entropy encrypted + HMAC-hashed invitation codes, invite code rotation, join request submission with rate limiting, admin approval/rejection inside a transaction enforcing the **15-member maximum (including the host admin)**, and member remove/block/unblock with immediate session & socket revocation.
- [x] **Step 4 — Real-Time Messaging**: Cookie-authenticated Socket.IO server, synchronous room joining on connect, group chat & 1:1 direct chat, SQLite message persistence, delivery receipts, typing indicators, live online/offline presence, soft message deletion, and reconnect history reload.
- [x] **Step 5 — Frontend**: Responsive WhatsApp-inspired dark/light UI (`Welcome`, `Register`, `Login`, `Dashboard`, `CreateCircle`, `JoinCircle`, `Approval`, `Chat`, `Members`, `Settings`) wired to real backend APIs and Socket.IO.
- [x] **Step 6 — Security & Testing**: AES-256-GCM + HKDF-SHA256 authenticated encryption at rest with AAD binding, Zod input validation, Helmet CSP/headers, rate limiting, Vitest + Supertest + Socket.IO integration tests, and HTTPS LAN serving.
- [x] **Step 11 — Final Security Hardening**: One-time Host Admin setup secret, exact Socket.IO origin allowlist, and socket session revalidation for revoked/expired sessions.

## Files Created
- **Root / Shared**: `package.json`, `.gitignore`, `README.md`, `PROJECT_STATUS.md`, `shared/types/index.ts`
- **Docs**: `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/SETUP.md`
- **Backend**:
  - `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts`, `backend/.env.example`, `backend/.env`
  - `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261207162620_init/migration.sql`
  - `backend/src/config/env.ts`, `backend/src/database/prisma.ts`
  - `backend/src/utils/crypto.ts`, `backend/src/utils/errors.ts`
  - `backend/src/middleware/auth.ts`, `backend/src/middleware/errorHandler.ts`, `backend/src/middleware/rateLimiters.ts`
  - `backend/src/modules/auth/auth.schema.ts`, `auth.service.ts`, `auth.routes.ts`
  - `backend/src/modules/users/users.routes.ts`
  - `backend/src/modules/circles/circles.schema.ts`, `circles.service.ts`, `circles.routes.ts`
  - `backend/src/modules/members/members.routes.ts`
  - `backend/src/modules/messages/messages.schema.ts`, `messages.service.ts`, `messages.routes.ts`
  - `backend/src/socket/hub.ts`, `backend/src/socket/socket.ts`
  - `backend/src/app.ts`, `backend/src/server.ts`
  - `backend/tests/setup.ts`, `backend/tests/helpers.ts`, `backend/tests/auth.test.ts`, `backend/tests/circle.test.ts`, `backend/tests/messaging_and_security.test.ts`
- **Frontend**:
  - `frontend/package.json`, `frontend/tsconfig.json`, `frontend/tailwind.config.js`, `frontend/postcss.config.js`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/src/index.css`
  - `frontend/src/types/index.ts`, `frontend/src/services/api.ts`, `frontend/src/services/socket.ts`
  - `frontend/src/context/ThemeContext.tsx`, `frontend/src/context/AuthContext.tsx`
  - `frontend/src/components/common/Avatar.tsx`, `frontend/src/components/layout/AppShell.tsx`
  - `frontend/src/pages/Welcome.tsx`, `Register.tsx`, `Login.tsx`, `Dashboard.tsx`, `CreateCircle.tsx`, `JoinCircle.tsx`, `Approval.tsx`, `Chat.tsx`, `Members.tsx`, `Settings.tsx`
  - `frontend/src/App.tsx`, `frontend/src/main.tsx`

## Tests Executed and Results
- `frontend`: `npm run build` (`tsc --noEmit && vite build`) — **PASSED** (0 errors, built `dist/` in 6.86s).
- `backend`: `npm run build` (`tsc`) — **PASSED** (0 errors).
- `backend`: `npm test` (`vitest run`) — **PASSED** (6 test files, 15/15 tests passed in the latest run):
  - `tests/auth.test.ts`: 7/7 passed (one-time-secret first-admin bootstrap, forwarded-header rejection, HTTPS cookie flags and LAN HTTP refusal, login/logout, case-insensitive username uniqueness, CSRF, and password-change session revocation).
  - `tests/circle.test.ts`: 2/2 passed (admin-only circle creation, join requests, 15-member cap and concurrent approval enforcement, member block, and invite-code rate limiting).
  - `tests/messaging_and_security.test.ts`: 1/1 passed (Socket.IO authorization, real-time messaging, outsider access rejection, encryption checks, deletion authorization, and restart persistence).
  - `tests/photos.test.ts`, `tests/stickers.test.ts`, and `tests/qa_journey.test.ts`: 1/1 each passed.
- **Android integration**: No Capacitor, WebView wrapper, PWA manifest, Android Gradle project, or Android SDK/device is configured in this workspace. Physical Android phone testing over Wi-Fi or mobile hotspot remains pending.
- **LAN transport**: LAN binding requires native HTTPS/WSS and a certificate trusted by client devices; plain HTTP is limited to loopback development and first-admin setup.
- **Bootstrap and sockets**: First-account registration requires `HOST_ADMIN_SETUP_SECRET`; Socket.IO browser Origins must match `SOCKET_IO_ALLOWED_ORIGINS`, and revoked/expired sessions are disconnected and revalidated.

## Known Limitations / Notes
- Automated multi-client tests run on the local Windows host; physical Android browser testing has not been performed.
- Message encryption uses **server-managed AES-256-GCM at rest** (so SQLite on disk is encrypted), not browser-to-browser zero-knowledge E2EE. The host server can read message content while processing it.
