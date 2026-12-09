import http from 'http';
import { AddressInfo } from 'net';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import { initSocketServer } from '../src/socket/socket';
import { decryptMessageContent } from '../src/utils/crypto';
import { registerUserAgent, resetDb } from './helpers';

function connectSocket(
  url: string,
  cookieHeader?: string,
  origin = url
): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client = ioClient(url, {
      transports: ['websocket'],
      extraHeaders: {
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        Origin: origin,
      },
      autoConnect: true,
      reconnection: false,
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => {
      client.close();
      reject(err);
    });
  });
}

describe('Real-Time Messaging, Encryption at Rest, Authorization & Restart Persistence', () => {
  let server: http.Server | null = null;
  let ioServer: ReturnType<typeof initSocketServer> | null = null;
  let clients: ClientSocket[] = [];

  async function startTestServer(sessionValidationIntervalMs = 60_000) {
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const url = `http://127.0.0.1:${port}`;
    ioServer = initSocketServer(server, {
      allowedOrigins: [url],
      sessionValidationIntervalMs,
    });
    return { app, url };
  }

  async function stopTestServer() {
    for (const c of clients) {
      c.removeAllListeners();
      c.close();
    }
    clients = [];
    if (ioServer) {
      const closingIo = ioServer;
      ioServer = null;
      closingIo.disconnectSockets(true);
      server?.closeAllConnections?.();
      await new Promise<void>((resolve) => closingIo.close(() => resolve()));
      server = null;
    } else if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  }

  async function waitForPresence(userId: string, isOnline: boolean) {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { isOnline: true },
      });
      if (user?.isOnline === isOnline) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`User presence did not become ${isOnline ? 'online' : 'offline'}`);
  }

  beforeEach(async () => {
    await resetDb();
  });

  afterEach(async () => {
    await stopTestServer();
  });

  it('enforces socket auth, delivers encrypted real-time messages, blocks outsiders, and persists across server restart', async () => {
    const { app, url } = await startTestServer();

    const admin = await registerUserAgent(app, {
      username: 'alice_host',
      displayName: 'Alice Host',
      password: 'Password1234',
    });
    const bob = await registerUserAgent(app, {
      username: 'bob_phone',
      displayName: 'Bob Phone',
      password: 'Password1234',
    });
    const outsider = await registerUserAgent(app, {
      username: 'eve_outsider',
      displayName: 'Eve',
      password: 'Password1234',
    });

    // Create circle & approve Bob
    const circleRes = await admin.agent
      .post('/api/circles')
      .set('x-csrf-token', admin.csrfToken)
      .send({ name: 'LAN Friends' });
    const circle = circleRes.body.circle;
    const groupConvId = circle.groupConversationId as string;

    const joinRes = await bob.agent
      .post('/api/circles/join')
      .set('x-csrf-token', bob.csrfToken)
      .send({ inviteCode: circle.inviteCode });
    await admin.agent
      .post(`/api/circles/requests/${joinRes.body.request.id}/approve`)
      .set('x-csrf-token', admin.csrfToken);

    // 1. Unauthenticated Socket.IO connection must fail
    await expect(connectSocket(url)).rejects.toThrow(/UNAUTHENTICATED/);

    // 2. Connect Admin, Bob, and Outsider sockets
    const adminSock = await connectSocket(url, admin.cookieHeader);
    const bobSock = await connectSocket(url, bob.cookieHeader);
    const outsiderSock = await connectSocket(url, outsider.cookieHeader);
    clients.push(adminSock, bobSock, outsiderSock);

    await expect(
      connectSocket(url, bob.cookieHeader, 'https://attacker.example')
    ).rejects.toThrow(/ORIGIN_NOT_ALLOWED/);

    // 3. Outsider cannot join circle conversation room or read/post messages via HTTP
    const outsiderJoinAck = await new Promise<{ ok: boolean }>((resolve) => {
      outsiderSock.emit('conversation:join', { conversationId: groupConvId }, resolve);
    });
    expect(outsiderJoinAck.ok).toBe(false);

    const outsiderHttpGet = await outsider.agent.get(`/api/conversations/${groupConvId}/messages`);
    expect(outsiderHttpGet.status).toBe(403);

    // 4. Admin sends real-time message -> Bob receives it, Outsider does NOT
    const secretText = 'Meet at coffee shop at 6pm!';
    let outsiderReceived = false;
    outsiderSock.on('message:new', () => {
      outsiderReceived = true;
    });

    const bobReceivedPromise = new Promise<{ id: string; content: string }>((resolve) => {
      bobSock.once('message:new', (msg) => resolve(msg));
    });

    const sendAck = await new Promise<{ ok: boolean; message: { id: string; content: string } }>(
      (resolve) => {
        adminSock.emit(
          'message:send',
          {
            conversationId: groupConvId,
            content: secretText,
            clientMessageId: 'client-msg-1',
          },
          resolve
        );
      }
    );

    expect(sendAck.ok).toBe(true);
    expect(sendAck.message.content).toBe(secretText);

    const bobMsg = await bobReceivedPromise;
    expect(bobMsg.id).toBe(sendAck.message.id);
    expect(bobMsg.content).toBe(secretText);
    expect(outsiderReceived).toBe(false);

    // 5. Verify SQLite stores AES-256-GCM ciphertext (not plaintext) and AAD checks integrity
    const dbMsg = await prisma.message.findUnique({ where: { id: sendAck.message.id } });
    expect(dbMsg).not.toBeNull();
    expect(dbMsg!.ciphertext).not.toContain(secretText);
    expect(dbMsg!.iv.length).toBeGreaterThan(10);
    expect(dbMsg!.authTag.length).toBeGreaterThan(10);

    // Tampering with AAD (wrong conversationId) must fail GCM authentication
    expect(() =>
      decryptMessageContent({
        ciphertext: dbMsg!.ciphertext,
        iv: dbMsg!.iv,
        authTag: dbMsg!.authTag,
        messageId: dbMsg!.id,
        conversationId: '00000000-0000-0000-0000-000000000000',
        senderId: dbMsg!.senderId,
        circleId: circle.id,
      })
    ).toThrow();

    // 6. Unauthorized delete (Bob cannot delete Alice's message)
    const bobDeleteRes = await bob.agent
      .delete(`/api/messages/${dbMsg!.id}`)
      .set('x-csrf-token', bob.csrfToken);
    expect(bobDeleteRes.status).toBe(403);

    // 7. Simulate full server restart and verify persisted history loads cleanly
    await stopTestServer();
    const restarted = await startTestServer();
    const bobSock2 = await connectSocket(restarted.url, bob.cookieHeader);
    clients.push(bobSock2);

    const historyRes = await bob.agent.get(`/api/conversations/${groupConvId}/messages`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.messages).toHaveLength(1);
    expect(historyRes.body.messages[0].content).toBe(secretText);
  });

  it('disconnects sockets immediately when logout revokes their session', async () => {
    const { app, url } = await startTestServer();
    const user = await registerUserAgent(app, {
      username: 'socket_logout',
      displayName: 'Socket Logout',
      password: 'Password1234',
    });
    const client = await connectSocket(url, user.cookieHeader);
    clients.push(client);
    await waitForPresence(user.user.id, true);

    const disconnected = new Promise<void>((resolve) => {
      client.once('disconnect', () => resolve());
    });
    const logout = await user.agent
      .post('/api/auth/logout')
      .set('x-csrf-token', user.csrfToken);

    expect(logout.status).toBe(200);
    await disconnected;
    await waitForPresence(user.user.id, false);
    await expect(connectSocket(url, user.cookieHeader)).rejects.toThrow(/UNAUTHENTICATED/);
  });

  it('disconnects passive sockets when their session is revoked outside the socket route', async () => {
    const { app, url } = await startTestServer(25);
    const user = await registerUserAgent(app, {
      username: 'socket_revoked',
      displayName: 'Socket Revoked',
      password: 'Password1234',
    });
    const client = await connectSocket(url, user.cookieHeader);
    clients.push(client);
    await waitForPresence(user.user.id, true);

    const disconnected = new Promise<void>((resolve) => {
      client.once('disconnect', () => resolve());
    });
    await prisma.session.deleteMany({ where: { userId: user.user.id } });
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const disconnectTimeout = new Promise<void>((_, reject) => {
      timeout = setTimeout(
        () => reject(new Error('Revoked socket was not disconnected')),
        3000
      );
    });
    try {
      await Promise.race([disconnected, disconnectTimeout]);
    } finally {
      if (timeout) clearTimeout(timeout);
    }

    expect(client.connected).toBe(false);
    await waitForPresence(user.user.id, false);
  });
});
