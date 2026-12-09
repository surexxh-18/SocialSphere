# CircleConnect

A private, WhatsApp-inspired **offline LAN messaging application** for circles of up to **15 members total, including the host**, connected to the same local Wi-Fi router or mobile hotspot.

One laptop runs the host server (Express + Socket.IO + SQLite + compiled React frontend), and friends join from Android phones or laptops through their browsers at `https://<HOST_LOCAL_IP>:<PORT>` — no internet access or cloud services required after setup.

---

## Features
- **Offline LAN First**: Zero external servers, zero cloud databases, zero CDN fonts/scripts, zero internet dependency at runtime.
- **Host Admin Bootstrap & Auth**: First registered user becomes `HOST_ADMIN` only with the server-configured one-time setup secret; `bcrypt` password hashing; `HttpOnly` DB-backed session cookies (`cc_session`); `X-CSRF-Token` protection.
- **Private Circle (Max 15 Members)**: Host Admin creates a private circle with a 10-character invitation code, approves or rejects join requests (enforced inside a SQLite transaction so concurrent approvals never exceed 15), and can remove or block members.
- **Real-Time Group & 1:1 Direct Messaging**: Socket.IO messaging with SQLite persistence, delivery indicators, typing indicators, online/offline presence, soft message deletion, and automatic history sync on reconnect or server restart.
- **Responsive Dark & Light UI**: Mobile-first WhatsApp-inspired green-and-black interface tested at `360px` phone width.

---

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, React Router, Lucide Icons
- **Backend**: Node.js, Express, TypeScript, Socket.IO, Helmet, `express-rate-limit`
- **Database**: SQLite (WAL mode) + Prisma ORM
- **Security & Validation**: `bcrypt`, Zod, Node `crypto` (`AES-256-GCM` + `HKDF-SHA256` + `HMAC-SHA256`)
- **Testing**: Vitest, Supertest, `socket.io-client`, headless Chrome CDP mobile viewport checks

---

## Architecture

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
| - SQLite (AES-GCM)|
+-------------------+
```

---

## Setup & Running

1. **Install dependencies** (requires internet once):
   ```powershell
   npm run install:all
   ```
2. **Initialize database & build** (from `CircleConnect/`):
   ```powershell
   npm --prefix backend run prisma:generate
   npm --prefix backend run prisma:migrate
   npm run build
   ```
3. **Start the host server**:
   ```powershell
   npm start
   ```
   The server prints its local URL. For LAN access, configure HTTPS first using [the TLS setup guide](docs/SETUP.md); LAN binding is refused over HTTP and client devices must trust the certificate authority.
4. **Allow port `3000` in Windows Firewall** (PowerShell as Administrator, Private network profile):
   ```powershell
   New-NetFirewallRule -DisplayName "CircleConnect LAN Server" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```

---

## Security Limits (Important)
- **LAN Transport**: LAN binding requires HTTPS/WSS with a configured certificate; plain HTTP is limited to loopback development and first-admin setup. Client devices must trust the certificate authority. Socket.IO browser Origins must be configured explicitly. HTTPS protects traffic in transit to the host but does not provide end-to-end encryption.
- **Encryption at Rest Only (Not E2EE)**: Message contents are encrypted **only when stored** in SQLite using `AES-256-GCM` (`MESSAGE_ENCRYPTION_KEY` in `backend/.env`). **This is not end-to-end encryption (E2EE)** — the host server process can read messages in memory while running.
- **Key Backup**: If `backend/.env` (`MESSAGE_ENCRYPTION_KEY`) is lost, previously stored messages in SQLite cannot be decrypted.

---

## Test Results
- **Backend Automated Suite (`npm test`)**: 6 test files, **14/14 tests passed** in the latest run, covering authentication/logout, secure bootstrap and transport, password-change session revocation, 15-member cap and concurrent approvals, messaging and authorization, photos, stickers, presence, and restart persistence.
- **Physical Android LAN test**: Still pending. Follow [the LAN setup guide](docs/SETUP.md) to verify access over Wi-Fi and mobile hotspot from a real Android device.

---

## Documentation
- [5-Minute Demo Script](docs/DEMO.md)
- [System Architecture & Security Design](docs/ARCHITECTURE.md)
- [REST API & Socket.IO Events](docs/API.md)
- [LAN Setup, Firewall & Hotspot Diagnostics](docs/SETUP.md)
- [Project Status](PROJECT_STATUS.md)
