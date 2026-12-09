# CircleConnect — System Architecture & Security Design

## 1. Overview

**CircleConnect** is an offline-first, Local Area Network (LAN) private messaging web application designed for circles of up to **15 members total, including the host admin**, connected to the same Wi-Fi router or mobile hotspot.

- **No internet required**: Once dependencies are installed and built, all HTTP requests, WebSocket traffic, authentication, encryption, and message storage stay completely inside the local network.
- **Zero cloud dependencies**: One laptop runs the backend server, database, and compiled frontend bundle. Friends connect from Android phones or other laptops using their web browser at `https://<HOST_LOCAL_IP>:<PORT>`.

---

## 2. Network & Deployment Architecture

```text
+-------------------------------------------------------------------+
|                  Local Wi-Fi / Mobile Hotspot LAN                  |
|                    (No Internet Required)                         |
+-------------------------------------------------------------------+
        ^                               ^                 ^
        | HTTPS + WSS (Same-Origin)     |                 |
        v                               v                 v
+-------------------+         +------------------+  +---------------+
| Host Laptop       |         | Android Phone 1  |  | Friend Laptop |
| 0.0.0.0:3000      |         | Browser          |  | Browser       |
| - Express API     |         | https://IP:3000  |  | https://IP:3000|
| - Socket.IO       |         +------------------+  +---------------+
| - Static React UI |
| - SQLite + Prisma |
+-------------------+
```

### Why Single-Origin Serving Matters on LAN
In production mode (used on the LAN), the Express server serves:
1. Static frontend assets from `frontend/dist` at `/`
2. REST API endpoints under `/api/*`
3. Real-time WebSocket/Socket.IO transport at `/socket.io/*`

Serving everything from the same origin (`https://<HOST_LOCAL_IP>:<PORT>`):
- Prevents Cross-Origin Resource Sharing (CORS) blocks on mobile browsers.
- Allows `HttpOnly; Secure; SameSite=Lax` session cookies over HTTPS without third-party cookie rejections.
- Simplifies firewall configuration to a single TCP port (default `3000`, configurable via `PORT`).

During local development (`vite dev`), Vite runs on `http://localhost:5173` and proxies `/api` and `/socket.io` to `http://localhost:3000` so behavior matches production.

### Hotspot Isolation & Network Restrictions
Not all mobile hotspots allow connected devices to talk to each other:
- **AP/Client Isolation**: Some carrier hotspots or guest Wi-Fi networks block device-to-device traffic (`192.168.43.x` or `172.20.10.x`) at the Wi-Fi layer.
- **Windows Network Profile**: If Windows marks a hotspot as a **Public** network, Windows Defender Firewall blocks incoming connections to Node.js by default.
- **Diagnostic Procedure** (documented in detail in `docs/SETUP.md`):
  1. Confirm host IP (`ipconfig`) and verify server binds to `0.0.0.0:<PORT>`.
  2. Test `https://localhost:<PORT>/api/health` on the host first.
  3. Test `https://<HOST_LOCAL_IP>:<PORT>/api/health` from the host, then from an Android phone.
  4. Verify Windows Firewall inbound TCP rule for `<PORT>` (or Private network profile).
  5. If host self-test works and firewall allows `<PORT>`, yet phone times out, the hotspot has **AP Isolation** enabled — switch to Windows Mobile Hotspot (hosted directly by the host laptop) or a standard local Wi-Fi router without client isolation.

---

## 3. Database Design (SQLite + Prisma ORM)

SQLite runs in **WAL (Write-Ahead Logging)** mode with foreign keys enabled (`PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;`) for reliable concurrent reads/writes across HTTP and Socket.IO handlers.

### Entities & Relationships

1. **`User`**
   - `id` (UUID, PK)
   - `username` (String — display casing preserved)
   - `usernameLower` (String, Unique — prevents case-colliding usernames like `Alice` vs `alice`)
   - `displayName` (String)
   - `passwordHash` (String — bcrypt, cost 12)
   - `role` (`HOST_ADMIN` | `USER`) — first registered user atomically becomes `HOST_ADMIN`
   - `avatarColor` (String)
   - `isOnline` (Boolean)
   - `lastSeenAt` (DateTime, nullable)
   - `createdAt`, `updatedAt`

2. **`Session`**
   - `id` (UUID, PK)
   - `tokenHash` (String, Unique — SHA-256 hash of 32-byte random opaque token)
   - `csrfToken` (String — 32-byte random hex token tied to this session)
   - `userId` (FK -> `User.id`, Cascade)
   - `userAgent`, `ipAddress` (nullable)
   - `expiresAt` (DateTime)
   - `createdAt`

3. **`Circle`**
   - `id` (UUID, PK)
   - `name` (String)
   - `description` (String, nullable)
   - `inviteCodeHash` (String, Unique — HMAC-SHA256 of normalized invitation code for lookup without storing plaintext)
   - `inviteCodeCiphertext` (String) + `inviteCodeIv` (String) + `inviteCodeAuthTag` (String) — encrypted invitation code so the Admin can view/copy it securely
   - `maxMembers` (Int, default `4`, enforced `<= 4`)
   - `createdById` (FK -> `User.id`)
   - `createdAt`, `updatedAt`

4. **`CircleMembership`**
   - `id` (UUID, PK)
   - `circleId` (FK -> `Circle.id`, Cascade)
   - `userId` (FK -> `User.id`, Cascade)
   - `role` (`ADMIN` | `MEMBER`)
   - `status` (`ACTIVE` | `REMOVED` | `BLOCKED`)
   - `joinedAt`, `updatedAt`
   - **Constraint**: Unique `(circleId, userId)`.
   - **Rule**: Maximum `4` rows with `status = 'ACTIVE'` per circle (enforced inside a database transaction on approval).

5. **`JoinRequest`**
   - `id` (UUID, PK)
   - `circleId` (FK -> `Circle.id`, Cascade)
   - `userId` (FK -> `User.id`, Cascade)
   - `status` (`PENDING` | `APPROVED` | `REJECTED`)
   - `note` (String, nullable)
   - `reviewedById` (FK -> `User.id`, nullable)
   - `reviewedAt` (DateTime, nullable)
   - `createdAt`, `updatedAt`

6. **`Conversation`**
   - `id` (UUID, PK)
   - `circleId` (FK -> `Circle.id`, Cascade)
   - `type` (`DIRECT` | `GROUP`)
   - `title` (String, nullable — used for `GROUP`)
   - `directKey` (String, nullable — sorted `userA:userB` for `DIRECT` chats to prevent duplicate 1:1 threads)
   - `createdAt`, `updatedAt`
   - **Constraint**: Unique `(circleId, directKey)` when `directKey` is present.

7. **`ConversationParticipant`**
   - `id` (UUID, PK)
   - `conversationId` (FK -> `Conversation.id`, Cascade)
   - `userId` (FK -> `User.id`, Cascade)
   - `lastReadAt` (DateTime, nullable)
   - `joinedAt`
   - **Constraint**: Unique `(conversationId, userId)`.

8. **`Message`**
   - `id` (UUID, PK)
   - `conversationId` (FK -> `Conversation.id`, Cascade)
   - `senderId` (FK -> `User.id`)
   - `clientMessageId` (String, nullable — client UUID for idempotency on Socket.IO reconnect)
   - `ciphertext` (String, Base64 — AES-256-GCM encrypted message body)
   - `iv` (String, Base64 — 12-byte random nonce)
   - `authTag` (String, Base64 — 16-byte GCM authentication tag)
   - `keyVersion` (Int, default `1`)
   - `deletedAt` (DateTime, nullable — soft delete preserving audit structure and removing plaintext)
   - `deletedById` (String, nullable)
   - `createdAt`
   - **Constraint**: Unique `(senderId, clientMessageId)` for replay/duplicate send protection.

9. **`MessageReceipt`**
   - `id` (UUID, PK)
   - `messageId` (FK -> `Message.id`, Cascade)
   - `userId` (FK -> `User.id`, Cascade)
   - `deliveredAt` (DateTime, nullable)
   - `readAt` (DateTime, nullable)
   - **Constraint**: Unique `(messageId, userId)`.

---

## 4. Security & Encryption Architecture

### 4.1 Authentication & Session Security
- **Password Hashing**: `bcrypt` with 12 salt rounds. Passwords are never logged or returned in API responses.
- **Initial Admin Bootstrap**: When `User` count is `0`, registration requires the server-only `HOST_ADMIN_SETUP_SECRET` header value, compared in constant time. The server never trusts forwarded IP headers or proxy loopback connections for bootstrap authorization. Once an account exists, the secret is not consulted and subsequent registrations receive `USER` role regardless of client payload.
- **Session Cookies**:
  - High-entropy 256-bit random token (`crypto.randomBytes(32).toString('hex')`).
  - Only the SHA-256 hash (`tokenHash`) is stored in SQLite (`Session` table).
  - Delivered via `HttpOnly; SameSite=Lax; Path=/` cookie (`cc_session`). `Secure` is enabled automatically when `ENABLE_HTTPS=true`.
  - Logout, member removal, or member blocking immediately deletes/invalidates sessions and disconnects active sockets.
- **CSRF Protection**:
  - Each session carries a 256-bit `csrfToken`.
  - Mutating API requests (`POST`, `PUT`, `PATCH`, `DELETE` — except `/api/auth/login` and `/api/auth/register` prior to session establishment) must provide a matching `X-CSRF-Token` header verified with `crypto.timingSafeEqual`.
- **Socket.IO Authorization**:
  - Browser Origins are checked against the exact `SOCKET_IO_ALLOWED_ORIGINS` list before session authentication.
  - Socket sessions are revalidated on incoming events and periodically; logout, password changes, member removal, and member blocking disconnect the affected sockets.
- **Rate Limiting & Brute-Force Defense**:
  - Dedicated strict rate limits on `/api/auth/login`, `/api/auth/register`, and `/api/circles/join` (invitation code guessing protection).
  - Invitation codes use cryptographically random characters (`crypto.randomBytes`) with high entropy (e.g. 10 alphanumeric characters from an unambiguous alphabet, ~51 bits of entropy) and are compared via HMAC-SHA256.

### 4.2 Authorization Model (Zero Trust of Frontend)
- The backend never accepts `userId`, `role`, or `circleId` authority from the client without verifying the authenticated `Session` and active `CircleMembership` in SQLite.
- **Socket.IO Authorization**:
  - Socket handshake parses `cc_session` from cookies, validates session expiry in SQLite, and verifies the user is not blocked.
  - Joining a conversation room (`conversation:join`) verifies the user is an `ACTIVE` member of the circle AND a participant in that `Conversation`.
  - Sending or deleting a message checks active membership, conversation participation, and sender/admin delete rights.

### 4.3 Message Encryption Design (Honest Threat Model)
- **Mechanism**: **Authenticated Encryption at Rest** using Node.js `crypto` (`AES-256-GCM`) and `HKDF-SHA256` (`crypto.hkdfSync`).
- **Key Management**:
  - A 256-bit master key (`MESSAGE_ENCRYPTION_KEY`, 64 hex chars) is loaded from `backend/.env` (auto-generated into local config if first run in dev/setup, never hardcoded in source code or committed to git).
  - Per-circle subkeys are derived via `HKDF-SHA256(masterKey, salt=circleId, info="circleconnect-message-v1")`.
  - Every message generates a fresh 96-bit (`12-byte`) CSPRNG IV (`crypto.randomBytes(12)`).
  - **Additional Authenticated Data (AAD)**: `messageId|conversationId|senderId|circleId` is passed into AES-256-GCM AAD. This binds each ciphertext to its exact conversation and sender so database tampering or ciphertext transplantation fails authentication.
- **What this protects against**:
  - Someone copying `circleconnect.db` off the host laptop cannot read message history without `MESSAGE_ENCRYPTION_KEY`.
  - Silent modification of stored messages in SQLite is detected by the GCM authentication tag.
- **Limitations & Transparency (Why we do NOT claim End-to-End Encryption)**:
  - LAN use requires HTTPS, so modern browsers can provide secure-context Web Crypto APIs; however, CircleConnect does not implement client-side end-to-end encryption.
  - The host server must access message metadata and plaintext to enforce authorization, push messages over Socket.IO, and serve history to newly reconnected browsers.
  - Therefore, **CircleConnect provides authenticated encryption at rest (server-managed), NOT zero-knowledge end-to-end encryption (E2EE)**. The host laptop admin/process can read plaintext in memory while the server is running.
- **Key Recovery Implications**:
  - If `MESSAGE_ENCRYPTION_KEY` is lost or deleted, previously encrypted messages in SQLite **cannot be decrypted or recovered**. Back up `backend/.env` alongside `prisma/dev.db` (or configured SQLite path) if message history retention is desired.
- **Transport Security**:
  - LAN binding (`HOST` other than localhost/loopback) is refused over HTTP. Configure `ENABLE_HTTPS=true`, `HTTPS_CERT_PATH`, and `HTTPS_KEY_PATH` for native HTTPS/WSS.
  - Plain HTTP is allowed only on loopback for local development and initial administrator setup. A TLS-terminating reverse proxy is not a supported substitute for native HTTPS.
  - On Android, the browser must trust a certificate whose subject alternative names include the host LAN IP. A local development CA (for example, mkcert) must be installed and trusted on the device.
  - **Messages remain encrypted only at rest** in SQLite and are not end-to-end encrypted (E2EE); the host server can read plaintext while processing messages.

### 4.4 Input Validation & Output Encoding
- Every HTTP request body/params/query and every Socket.IO payload is validated with **Zod** schemas shared or aligned with `shared/types`.
- React automatically escapes rendered text (no `dangerouslySetInnerHTML`), preventing stored XSS.
- Helmet security headers (`X-Content-Type-Options`, `X-Frame-Options`, strict `Content-Security-Policy`) are enabled on Express.

---

## 5. Development Roadmap

| Phase | Name | Goal |
| :--- | :--- | :--- |
| **0** | Planning | Workspace inspection, folder structure, architecture, DB & API specs |
| **1** | Project Setup | Initialize npm workspaces/packages, TypeScript, Vite, Tailwind, shared types |
| **2** | Database | Prisma schema, SQLite WAL setup, migrations, DB unit tests |
| **3** | Authentication | Register, login, logout, host admin bootstrap, session + CSRF middleware, tests |
| **4** | Private Circle | Create circle, invite code, join requests, admin approval, 15-member cap, remove/block, tests |
| **5** | Real-Time Messaging | Socket.IO auth, 1:1 & group chats, persistence, receipts, typing, online status, reconnect tests |
| **6** | Frontend | All 11 UI pages, dark/light WhatsApp-inspired theme, mobile-first layout, Socket.IO client |
| **7** | Encryption & Security | AES-256-GCM + HKDF at rest, authz penetration tests, rate-limit & security verification |
| **8** | Integration Testing | Multi-client E2E tests, restart persistence, offline LAN & Android/laptop browser testing |
| **9** | Finalization | Production build, full test suite pass, setup & troubleshooting docs, final status report |

