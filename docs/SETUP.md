# CircleConnect — Installation, LAN Hosting & Troubleshooting Guide

> This document covers installation, host networking, Windows Firewall, and hotspot isolation diagnostics. Physical Android testing over Wi-Fi and mobile hotspot remains pending; see [Project Status](../PROJECT_STATUS.md).

---

## 1. Host Laptop Prerequisites

- **Node.js**: v20 LTS or v22 LTS (verified `v22.23.1` in workspace)
- **npm**: v10+
- **Internet required only once**: During initial `npm install` to download dependencies. After `npm install` and building the frontend, CircleConnect runs **100% offline** on a local Wi-Fi network or mobile hotspot.
- Before first-run registration, set a private `HOST_ADMIN_SETUP_SECRET` in `backend\.env` (generate one with the command below). Leave `HOST=127.0.0.1`, start the server, and create the Host Admin at `http://localhost:3000/register` using that secret. The secret is required even on localhost, so a reverse proxy or forged forwarding headers cannot bypass bootstrap authorization.

Generate a 256-bit setup secret without printing it to application logs:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Paste the result into `backend\.env` as `HOST_ADMIN_SETUP_SECRET=<generated-value>`. Enter it only in the first-run registration form. Once the first account exists, it is no longer accepted or needed; remove it from `.env`.

---

## 2. Finding the Host Laptop's Local IP Address (Windows)

1. Connect the host laptop to the Wi-Fi router or enable Windows Mobile Hotspot (or connect to a phone hotspot).
2. Open PowerShell or Command Prompt and run:
   ```powershell
   ipconfig
   ```
3. Look for the active adapter (`Wireless LAN adapter Wi-Fi` or `Local Area Connection*` for Windows Hotspot) and copy the **IPv4 Address**, for example:
   - Wi-Fi router: `192.168.1.42`
   - Windows Mobile Hotspot: `192.168.137.1`
   - Android Hotspot: `192.168.43.x` or `10.x.x.x`

With TLS configured, friends open `https://<HOST_LOCAL_IP>:3000` (or the configured `PORT`) in their browser.

---

## 3. Enable HTTPS for LAN Access

The server allows plain HTTP only when bound to localhost. LAN binding requires native HTTPS. A reverse proxy must not expose the loopback HTTP listener directly to LAN clients or terminate TLS without preserving secure transport and cookie behavior.

1. Install [mkcert](https://github.com/FiloSottile/mkcert) on the host and create a local development CA:
   ```powershell
   mkcert -install
   New-Item -ItemType Directory -Force backend\certs
   ```
2. Create a certificate containing `localhost`, loopback, and the host's actual LAN IPv4 address (replace the example IP):
   ```powershell
   mkcert -cert-file backend\certs\lan.pem -key-file backend\certs\lan-key.pem localhost 127.0.0.1 ::1 192.168.1.42
   ```
3. Configure `backend\.env` (certificate paths are relative to the backend working directory):
   ```dotenv
   HOST=0.0.0.0
   ENABLE_HTTPS=true
   HTTPS_CERT_PATH=certs/lan.pem
   HTTPS_KEY_PATH=certs/lan-key.pem
   SOCKET_IO_ALLOWED_ORIGINS=https://192.168.1.42:3000
   ```
   List every trusted browser origin exactly, separated by commas (scheme, host, and port; no paths). Add one origin for each LAN IP clients use. Socket.IO rejects browser handshakes from any other origin. Local development defaults include the localhost Vite origin; production LAN origins must be configured explicitly.
4. Transfer only mkcert's `rootCA.pem` to the phone using a trusted method and install it as a user CA certificate. The root CA certificate is normally under `%LOCALAPPDATA%\mkcert`; keep the CA private key (`rootCA-key.pem`), the LAN certificate private key, and `backend\.env` on the host. Android certificate-install menus vary by version and manufacturer; verify the browser trusts the certificate before using Meshly.
5. Start Meshly. It prints HTTPS LAN URLs. Use those exact `https://` URLs; Socket.IO uses WSS automatically from the same origin.

Never commit or share the private key files. The generated `backend\certs` directory is ignored by Git.

## 4. Windows Defender Firewall Configuration (Safe LAN Rule)

To allow friends on the same Wi-Fi/hotspot to reach CircleConnect without disabling the firewall:

1. Set the current Wi-Fi/hotspot connection in Windows Settings -> Network & internet -> Properties to **Private network** (recommended for trusted friend circles).
2. Add an inbound TCP rule only for the configured HTTPS port (default `3000`) on Private profiles:
   ```powershell
   New-NetFirewallRule -DisplayName "CircleConnect LAN Server" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```
3. Never expose port `3000` via router port-forwarding to the public internet.

---

## 5. Hotspot Isolation & Connectivity Diagnostics

Some phone hotspots and public Wi-Fi routers enable **AP / Client Isolation**, which blocks devices on the same hotspot from communicating with each other.

### Step-by-Step Diagnostic Procedure
1. **Verify host server is listening**:
   - On host laptop, open `https://localhost:3000/api/health`. Should return `{ "status": "ok" }`.
2. **Verify LAN IP binding on host**:
   - On host laptop, open `https://<HOST_LOCAL_IP>:3000/api/health` and confirm the browser trusts the certificate.
3. **Check Windows Firewall**:
   - Temporarily test or confirm the `CircleConnect LAN Server` rule matches the active network profile (`Private` vs `Public`).
4. **Test from Android / Second Laptop**:
   - Confirm the client device is on the **exact same Wi-Fi SSID** (not cellular data / mobile fallback).
   - On Android, turn off "Switch to mobile data automatically" if the Wi-Fi has no internet, otherwise Android may route HTTP requests over 4G/5G instead of the offline hotspot!
   - Open `https://<HOST_LOCAL_IP>:3000/api/health` on the phone browser.
5. **Confirm AP Isolation**:
   - If host `https://<HOST_LOCAL_IP>:3000/api/health` works, Windows Firewall allows port `3000`, Android is on the same Wi-Fi with mobile data disabled, and the phone still times out, the hotspot has **AP Isolation** enabled.
   - **Fix**: Turn on **Windows Mobile Hotspot** on the host laptop and have the 3 friends connect directly to the laptop's hotspot (the laptop is `192.168.137.1` and does not isolate itself from clients), or use a standard home/portable Wi-Fi router with AP Isolation disabled.

---

## 6. Transport Security & Encryption Limits

- LAN access requires HTTPS/WSS. Plain HTTP is permitted only on loopback for local development. First-admin bootstrap requires the one-time server secret regardless of the connection address; forwarded headers are never used as proof of trust.
- Messages are encrypted only when stored in SQLite (`AES-256-GCM`); this is not end-to-end encryption. The host can read plaintext while processing messages.
- HTTPS protects credentials and messages in transit to the host, but use a trusted private Wi-Fi network or mobile hotspot.
- Existing installations configured with `HOST=0.0.0.0` and `ENABLE_HTTPS=false` must configure a certificate and enable HTTPS before starting the LAN server. Existing accounts, database records, and sessions are not migrated or deleted by this configuration change.

