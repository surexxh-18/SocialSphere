import http from 'http';
import { AddressInfo } from 'net';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { initSocketServer } from '../src/socket/socket';
import { registerUserAgent, resetDb } from './helpers';

function connectSocket(url: string, cookieHeader: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client = ioClient(url, {
      transports: ['websocket'],
      extraHeaders: { Cookie: cookieHeader },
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

describe('Live Stickers in Group & 1:1 Chat', () => {
  let server: http.Server | null = null;
  let ioServer: ReturnType<typeof initSocketServer> | null = null;
  let sockets: ClientSocket[] = [];

  async function startServer() {
    const app = createApp();
    server = http.createServer(app);
    ioServer = initSocketServer(server);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    return { app, url: `http://127.0.0.1:${port}` };
  }

  async function stopServer() {
    for (const s of sockets) {
      s.removeAllListeners();
      s.close();
    }
    sockets = [];
    if (ioServer) {
      const closing = ioServer;
      ioServer = null;
      closing.disconnectSockets(true);
      server?.closeAllConnections?.();
      await new Promise<void>((resolve) => closing.close(() => resolve()));
      server = null;
    }
  }

  beforeEach(async () => {
    await resetDb();
  });

  afterEach(async () => {
    await stopServer();
  });

  it('sends, receives, validates, and persists animated stickers across group and 1:1 chats', async () => {
    const { app, url } = await startServer();

    const arjun = await registerUserAgent(app, {
      username: 'arjun_stk',
      displayName: 'Arjun',
      password: 'Password1234',
    });
    const kavin = await registerUserAgent(app, {
      username: 'kavin_stk',
      displayName: 'Kavin',
      password: 'Password1234',
    });

    const circleRes = await arjun.agent
      .post('/api/circles')
      .set('x-csrf-token', arjun.csrfToken)
      .send({ name: 'Sticker Squad' });
    const circle = circleRes.body.circle;
    const groupConvId = circle.groupConversationId as string;

    const joinRes = await kavin.agent
      .post('/api/circles/join')
      .set('x-csrf-token', kavin.csrfToken)
      .send({ inviteCode: circle.inviteCode });
    await arjun.agent
      .post(`/api/circles/requests/${joinRes.body.request.id}/approve`)
      .set('x-csrf-token', arjun.csrfToken);

    const arjunSock = await connectSocket(url, arjun.cookieHeader);
    const kavinSock = await connectSocket(url, kavin.cookieHeader);
    sockets.push(arjunSock, kavinSock);

    // Invalid stickerId rejected
    const badAck = await new Promise<{ ok: boolean }>((resolve) => {
      arjunSock.emit(
        'message:send',
        {
          conversationId: groupConvId,
          content: '[Sticker]',
          messageType: 'STICKER',
          stickerId: 'unknown_sticker',
        },
        resolve
      );
    });
    expect(badAck.ok).toBe(false);

    // Valid sticker delivered in real time in group chat
    const kavinGroupPromise = new Promise<{ messageType: string; stickerId: string }>((r) =>
      kavinSock.once('message:new', r)
    );
    const okAck = await new Promise<{ ok: boolean }>((resolve) => {
      arjunSock.emit(
        'message:send',
        {
          conversationId: groupConvId,
          content: '[Sticker]',
          messageType: 'STICKER',
          stickerId: 'party',
          clientMessageId: 'stk-1',
        },
        resolve
      );
    });
    expect(okAck.ok).toBe(true);
    const received = await kavinGroupPromise;
    expect(received.messageType).toBe('STICKER');
    expect(received.stickerId).toBe('party');

    // Sticker in 1:1 DM persists in history
    const dmRes = await arjun.agent
      .post('/api/conversations/direct')
      .set('x-csrf-token', arjun.csrfToken)
      .send({ targetUserId: kavin.user.id });
    const dmConvId = dmRes.body.conversationId as string;

    const dmSend = await kavin.agent
      .post(`/api/conversations/${dmConvId}/messages`)
      .set('x-csrf-token', kavin.csrfToken)
      .send({ messageType: 'STICKER', stickerId: 'coffee', content: '[Sticker]' });
    expect(dmSend.status).toBe(201);

    const dmHistory = await arjun.agent.get(`/api/conversations/${dmConvId}/messages`);
    expect(dmHistory.status).toBe(200);
    expect(dmHistory.body.messages[0].messageType).toBe('STICKER');
    expect(dmHistory.body.messages[0].stickerId).toBe('coffee');
  });
});

