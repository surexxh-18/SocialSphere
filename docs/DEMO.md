# CircleConnect — 5-Minute Live Demo Script

**Goal**: Demonstrate offline LAN messaging between a host laptop (Arjun) and a friend's Android phone or second laptop (Kavin), including private circle approval, real-time group + 1:1 chat, and disconnect/reconnect recovery.

---

## Before Starting (0:00)
1. If this is a fresh database, start the default localhost-only server, open `http://localhost:3000/register` on the host laptop, and create the Host Admin account. Then stop the server.
2. Configure and trust the LAN TLS certificate using [the setup guide](SETUP.md), then start the server with HTTPS enabled:
   ```powershell
   npm start
   ```
   Note the printed HTTPS LAN URL (for example, `https://10.102.66.50:3000`).
3. Connect both the host laptop and the friend's phone/laptop to the same Wi-Fi router or Windows Mobile Hotspot.

---

## Minute 1 — Host Admin Registration & Circle Creation (0:00 – 1:15)
1. On the **Host Laptop**, open the printed HTTPS URL (or `https://localhost:3000` if the host trusts the certificate) and log in as the Host Admin created during initial setup.
2. On the Dashboard, click **Create Circle**, name it **`Weekend Friends`**, and submit.
3. Point out the generated **10-character invitation code** and the **LAN URL** card.

---

## Minute 2 — Friend Joins from Android / Second Device (1:15 – 2:30)
1. On the **Android Phone**, open Chrome and navigate to `https://<HOST_LOCAL_IP>:3000` after installing the host CA certificate.
2. Click **Create Account**, register **Kavin** (`kavin` / `Kavin` / password).
3. Click **Enter Invite Code**, type Arjun's invitation code + optional note, and submit.
4. Show that Kavin sees **Pending Approval** and cannot access any chats yet.
5. On **Arjun's Laptop**, open **Approvals**, show the real-time incoming request, and click **Approve**.
6. Point out that Kavin's screen automatically updates (`1/15` -> `2/15` members) and unlocks **Open Circle Chat**.

---

## Minute 3 — Real-Time Group & 1:1 Private Chat (2:30 – 3:45)
1. Both devices open **Weekend Friends Group** in **Chats**.
2. Send a message from Arjun -> point out instant delivery, timestamp, and typing indicator on Kavin's phone.
3. Reply from Kavin's phone -> point out the double checkmark (`Delivered`) on Arjun's screen.
4. Tap **Direct Message a Friend -> Kavin** to open a **1:1 private chat** and send a private message. Explain: *other circle members (e.g. Rahul or Sanjay) cannot see or fetch this 1:1 conversation*.

---

## Minute 4 — Offline Reconnect & Presence Recovery (3:45 – 4:45)
1. On Kavin's phone, temporarily toggle **Wi-Fi OFF** (or close the browser tab).
2. Show Arjun's **Members** list: Kavin's green dot switches to **Offline**.
3. While Kavin is offline, send `"Catch you when you're back!"` from Arjun.
4. Turn **Wi-Fi ON** on Kavin's phone and reopen `https://<HOST_LOCAL_IP>:3000/chat`.
5. Show:
   - Kavin's status switches back to **Online**.
   - The missed message appears automatically from SQLite (decrypted at read time from `AES-256-GCM` ciphertext).

---

## Minute 5 — Wrap-Up & Security Summary (4:45 – 5:00)
- **What stays offline**: Zero internet, zero cloud servers, zero CDN assets.
- **Security honesty**: Stored messages are encrypted at rest in SQLite (`AES-256-GCM`), passwords use `bcrypt`, and every API/Socket.IO call is server-authorized. LAN traffic uses HTTPS/WSS; messages are not end-to-end encrypted.

