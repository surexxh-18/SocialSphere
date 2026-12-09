# CircleConnect — REST API & Socket.IO Contract

All API routes are prefixed with `/api`. Authentication uses an `HttpOnly` session cookie (`cc_session`), and state-changing authenticated requests require the `X-CSRF-Token` header.

---

## 1. Standard Response & Error Format

### Success
Returns JSON with HTTP `200` / `201` and resource payload.

### Error
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable description",
    "details": []
  }
}
```
Common HTTP status codes:
- `400` — Invalid input (Zod validation failure)
- `401` — Unauthenticated (missing/expired session)
- `403` — Forbidden (invalid CSRF token, insufficient role, blocked, or not a circle member)
- `404` — Resource not found
- `409` — Conflict (username taken, circle full, duplicate request)
- `429` — Rate limit exceeded (login, registration, or invite code brute-force protection)
- `503` — First Host Admin setup secret is not configured on the server

---

## 2. Health & Network Info

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ status: "ok", timestamp, uptimeSeconds }` |
| `GET` | `/api/network/info` | Auth | Returns host LAN IPv4 addresses and server port so the host admin can share the configured HTTPS LAN URL |

---

## 3. Authentication (`/api/auth`)

| Method | Path | Auth / CSRF | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/setup-status` | Public | Returns `{ initialized: boolean }` (whether a Host Admin account exists yet) |
| `POST` | `/api/auth/register` | Public (Rate-limited) | Register user (`username`, `displayName`, `password`). The first account requires the `X-Host-Admin-Setup-Secret` header configured on the server and becomes `HOST_ADMIN`; later registrations do not require it. Sets `cc_session` cookie and returns `{ user, csrfToken }`. |
| `POST` | `/api/auth/login` | Public (Rate-limited) | Login (`username`, `password`). Sets `cc_session` cookie and returns `{ user, csrfToken }`. |
| `POST` | `/api/auth/logout` | Auth + CSRF | Deletes session in SQLite, clears `cc_session` cookie, disconnects active sockets for that session. |
| `GET` | `/api/auth/me` | Auth | Returns `{ user, csrfToken, membership, pendingRequest }` for current authenticated session. |
| `PATCH` | `/api/users/me` | Auth + CSRF | Update `displayName`, `avatarColor`, or change password (`currentPassword`, `newPassword`). |

---

## 4. Private Circle & Membership (`/api/circles`, `/api/members`)

| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/circles` | Auth (`HOST_ADMIN`) + CSRF | Create a private circle (`name`, `description`). Generates random invitation code, adds creator as `ADMIN` `ACTIVE` member, and creates the circle `GROUP` conversation. |
| `GET` | `/api/circles/current` | Auth (Active Member) | Returns circle info, member count (`N / 4`), group conversation ID, and (for `ADMIN` only) decrypted `inviteCode`. |
| `POST` | `/api/circles/invite/rotate` | Auth (Circle `ADMIN`) + CSRF | Generates a new invitation code, invalidating the old one. |
| `POST` | `/api/circles/join` | Auth + CSRF (Strict Rate Limit) | Submit a join request using `inviteCode` and optional `note`. Rejects if circle already has 4 active members, user is `BLOCKED`, or user already belongs to a circle. |
| `GET` | `/api/circles/requests` | Auth (Circle `ADMIN`) | Lists pending (and recent) join requests. |
| `POST` | `/api/circles/requests/:requestId/approve` | Auth (Circle `ADMIN`) + CSRF | Transactionally checks active member count `< 4`, approves request, creates `ACTIVE` `CircleMembership`, adds user to the circle `GROUP` conversation, and creates `DIRECT` conversations or allows on-demand 1:1 creation. |
| `POST` | `/api/circles/requests/:requestId/reject` | Auth (Circle `ADMIN`) + CSRF | Marks join request `REJECTED`. |
| `GET` | `/api/members` | Auth (Active Member) | Lists active circle members (ID, username, displayName, role, avatarColor, isOnline, lastSeenAt). Circle `ADMIN` also sees removed/blocked list if requested. |
| `DELETE` | `/api/members/:userId` | Auth (Circle `ADMIN`) + CSRF | Removes an active member (`status = REMOVED`), deletes their sessions, and disconnects their active sockets. |
| `POST` | `/api/members/:userId/block` | Auth (Circle `ADMIN`) + CSRF | Blocks a member (`status = BLOCKED`), deletes their sessions, and disconnects their active sockets so they cannot rejoin. |
| `POST` | `/api/members/:userId/unblock` | Auth (Circle `ADMIN`) + CSRF | Unblocks a previously blocked user (`status = REMOVED`) so they may request to join again. |

---

## 5. Conversations & Messages (`/api/conversations`, `/api/messages`)

| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/conversations` | Auth (Active Member) | Lists all conversations the user participates in (`GROUP` + `DIRECT` 1:1 chats), including last message preview and unread count. |
| `POST` | `/api/conversations/direct` | Auth (Active Member) + CSRF | Get or create a `DIRECT` 1:1 conversation with another `ACTIVE` circle member (`targetUserId`). |
| `GET` | `/api/conversations/:conversationId/messages` | Auth (Participant) | Paginated message history (`cursor`, `limit`). Decrypts messages server-side after verifying membership and participation. Also marks fetched messages as `delivered` for this user. |
| `POST` | `/api/conversations/:conversationId/messages` | Auth (Participant) + CSRF | HTTP fallback / primary send endpoint (`content`, `clientMessageId`). Encrypts and stores message, returns decrypted message DTO, and emits `message:new` over Socket.IO. |
| `DELETE` | `/api/messages/:messageId` | Auth (Sender or Circle `ADMIN`) + CSRF | Soft-deletes message (replaces ciphertext/content state as deleted) and broadcasts `message:deleted` to the conversation room. |

---

## 6. Socket.IO Events

### Connection & Authentication
- Client connects to same origin (`/socket.io`) with `withCredentials: true`.
- Server validates the request Origin against the exact `SOCKET_IO_ALLOWED_ORIGINS` allowlist, then validates `cc_session` against SQLite `Session`. Incoming events revalidate the session, and connected sockets are periodically disconnected when their session expires or is revoked.
- Browser clients must use an explicitly configured origin. Clients without an Origin header (for example, non-browser clients) still require a valid session cookie.
- On connect:
  - Marks `User.isOnline = true`, updates `lastSeenAt`.
  - Automatically joins `user:<userId>`, `circle:<circleId>` (if active member), and all authorized `conversation:<conversationId>` rooms.
  - Marks pending undelivered messages in those conversations as delivered and emits `message:delivered` to senders.
  - Broadcasts `presence:update` to `circle:<circleId>`.

### Client -> Server Events (all payloads Zod-validated)
| Event | Payload | Authorization & Behavior |
| :--- | :--- | :--- |
| `conversation:join` | `{ conversationId }` | Verifies active membership + participant status; joins `conversation:<conversationId>`. |
| `message:send` | `{ conversationId, content, clientMessageId }` (with ack callback) | Verifies participant + active member, encrypts with AES-256-GCM, persists in SQLite (idempotent on `clientMessageId`), emits `message:new` to room, returns ack `{ ok: true, message }`. |
| `message:ack_delivered` | `{ messageId, conversationId }` | Records `deliveredAt` in `MessageReceipt` and notifies sender via `message:status`. |
| `typing:start` | `{ conversationId }` | Verifies participant; broadcasts `typing:update` (`isTyping: true`) to others in room. |
| `typing:stop` | `{ conversationId }` | Verifies participant; broadcasts `typing:update` (`isTyping: false`) to others in room. |

### Server -> Client Events
| Event | Payload | Purpose |
| :--- | :--- | :--- |
| `message:new` | `MessageDTO` | Delivers a new message to conversation room members. |
| `message:status` | `{ messageId, conversationId, userId, status: "DELIVERED" \| "READ", timestamp }` | Updates sent/delivered ticks in real time. |
| `message:deleted` | `{ messageId, conversationId, deletedById, deletedAt }` | Updates UI immediately when a message is deleted. |
| `typing:update` | `{ conversationId, userId, displayName, isTyping }` | Shows/hides typing indicator. |
| `presence:update` | `{ userId, isOnline, lastSeenAt }` | Updates green online dots across Dashboard, Members, and Chat headers. |
| `circle:request_created` | `{ request }` | Notifies Circle Admin in real time when a friend requests to join. |
| `circle:membership_updated` | `{ status, circleId }` | Notifies user when approved, rejected, removed, or blocked (forces disconnect if removed/blocked). |

