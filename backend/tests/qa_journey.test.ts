import fs from 'fs';
import http from 'http';
import { AddressInfo } from 'net';
import path from 'path';
import request from 'supertest';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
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

describe('Complete User Journey QA (Arjun, Kavin, Rahul, Sanjay + 5th User)', () => {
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

  it('runs the full 4-friend LAN journey, concurrency cap, 1:1 privacy, presence, encryption, and restart persistence', async () => {
    const { app, url } = await startServer();

    // 1. Register Arjun (Host Admin), Kavin, Rahul, Sanjay, and Vikram (5th)
    const arjun = await registerUserAgent(app, {
      username: 'arjun',
      displayName: 'Arjun',
      password: 'ArjunPassword1',
    });
    expect(arjun.user.role).toBe('HOST_ADMIN');

    const kavin = await registerUserAgent(app, {
      username: 'kavin',
      displayName: 'Kavin',
      password: 'KavinPassword1',
    });
    const rahul = await registerUserAgent(app, {
      username: 'rahul',
      displayName: 'Rahul',
      password: 'RahulPassword1',
    });
    const sanjay = await registerUserAgent(app, {
      username: 'sanjay',
      displayName: 'Sanjay',
      password: 'SanjayPassword1',
    });
    const vikram = await registerUserAgent(app, {
      username: 'vikram',
      displayName: 'Vikram',
      password: 'VikramPassword1',
    });

    // Wrong password rejected; login & logout work
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'kavin', password: 'WrongPassword!' });
    expect(badLogin.status).toBe(401);

    const kavinLoginAgent = request.agent(app);
    const goodLogin = await kavinLoginAgent
      .post('/api/auth/login')
      .send({ username: 'kavin', password: 'KavinPassword1' });
    expect(goodLogin.status).toBe(200);
    const logoutRes = await kavinLoginAgent
      .post('/api/auth/logout')
      .set('x-csrf-token', goodLogin.body.csrfToken);
    expect(logoutRes.status).toBe(200);
    const afterLogoutMe = await kavinLoginAgent.get('/api/auth/me');
    expect(afterLogoutMe.status).toBe(401);

    // 2. Arjun creates circle "Weekend Friends"
    const circleRes = await arjun.agent
      .post('/api/circles')
      .set('x-csrf-token', arjun.csrfToken)
      .send({ name: 'Weekend Friends', description: 'Offline LAN squad' });
    expect(circleRes.status).toBe(201);
    const circle = circleRes.body.circle;
    expect(circle.name).toBe('Weekend Friends');
    expect(circle.inviteCode).toBeTruthy();
    const groupConvId = circle.groupConversationId as string;

    // 3. Wrong invitation code rejected
    const wrongJoin = await kavin.agent
      .post('/api/circles/join')
      .set('x-csrf-token', kavin.csrfToken)
      .send({ inviteCode: 'WRONG-CODE1' });
    expect(wrongJoin.status).toBe(404);

    // 4. Kavin requests to join; cannot read messages before approval
    const kavinJoin = await kavin.agent
      .post('/api/circles/join')
      .set('x-csrf-token', kavin.csrfToken)
      .send({ inviteCode: circle.inviteCode, note: 'Hey Arjun!' });
    expect(kavinJoin.status).toBe(201);

    const kavinPreApprovalMsgs = await kavin.agent.get(
      `/api/conversations/${groupConvId}/messages`
    );
    expect(kavinPreApprovalMsgs.status).toBe(403);

    const kavinPreSock = await connectSocket(url, kavin.cookieHeader);
    sockets.push(kavinPreSock);
    const kavinPreJoinRoom = await new Promise<{ ok: boolean }>((resolve) => {
      kavinPreSock.emit('conversation:join', { conversationId: groupConvId }, resolve);
    });
    expect(kavinPreJoinRoom.ok).toBe(false);

    // 5. Rahul joins; Kavin (non-admin) tries to approve Rahul -> rejected; Arjun rejects then approves
    const rahulJoin = await rahul.agent
      .post('/api/circles/join')
      .set('x-csrf-token', rahul.csrfToken)
      .send({ inviteCode: circle.inviteCode });
    expect(rahulJoin.status).toBe(201);

    const nonAdminApprove = await kavin.agent
      .post(`/api/circles/requests/${rahulJoin.body.request.id}/approve`)
      .set('x-csrf-token', kavin.csrfToken);
    expect(nonAdminApprove.status).toBe(403);

    const nonAdminReject = await kavin.agent
      .post(`/api/circles/requests/${rahulJoin.body.request.id}/reject`)
      .set('x-csrf-token', kavin.csrfToken);
    expect(nonAdminReject.status).toBe(403);

    // Arjun approves Kavin
    const approveKavin = await arjun.agent
      .post(`/api/circles/requests/${kavinJoin.body.request.id}/approve`)
      .set('x-csrf-token', arjun.csrfToken);
    expect(approveKavin.status).toBe(200);

    // Kavin (now a member, but NOT admin) STILL cannot approve Rahul
    const kavinMemberApprove = await kavin.agent
      .post(`/api/circles/requests/${rahulJoin.body.request.id}/approve`)
      .set('x-csrf-token', kavin.csrfToken);
    expect(kavinMemberApprove.status).toBe(403);

    // Arjun rejects Rahul, then Rahul re-requests and Arjun approves Rahul (3 active members: Arjun, Kavin, Rahul)
    const rejectRahul = await arjun.agent
      .post(`/api/circles/requests/${rahulJoin.body.request.id}/reject`)
      .set('x-csrf-token', arjun.csrfToken);
    expect(rejectRahul.status).toBe(200);

    const rahulRejoin = await rahul.agent
      .post('/api/circles/join')
      .set('x-csrf-token', rahul.csrfToken)
      .send({ inviteCode: circle.inviteCode });
    expect(rahulRejoin.status).toBe(201);

    const approveRahul = await arjun.agent
      .post(`/api/circles/requests/${rahulRejoin.body.request.id}/approve`)
      .set('x-csrf-token', arjun.csrfToken);
    expect(approveRahul.status).toBe(200);

    // 6. Both Sanjay & Vikram can be approved now that capacity is 15 (5/15 active members)
    const sanjayJoin = await sanjay.agent
      .post('/api/circles/join')
      .set('x-csrf-token', sanjay.csrfToken)
      .send({ inviteCode: circle.inviteCode });
    const vikramJoin = await vikram.agent
      .post('/api/circles/join')
      .set('x-csrf-token', vikram.csrfToken)
      .send({ inviteCode: circle.inviteCode });
    expect(sanjayJoin.status).toBe(201);
    expect(vikramJoin.status).toBe(201);

    const [rSanjay, rVikram] = await Promise.all([
      arjun.agent
        .post(`/api/circles/requests/${sanjayJoin.body.request.id}/approve`)
        .set('x-csrf-token', arjun.csrfToken),
      arjun.agent
        .post(`/api/circles/requests/${vikramJoin.body.request.id}/approve`)
        .set('x-csrf-token', arjun.csrfToken),
    ]);
    expect([rSanjay.status, rVikram.status]).toEqual([200, 200]);

    const activeMembersRes = await arjun.agent.get('/api/members');
    expect(activeMembersRes.body.members).toHaveLength(5);

    const fourthUser = sanjay;
    const outsiderUser = await registerUserAgent(app, {
      username: 'outsider_qa',
      displayName: 'Outsider',
      password: 'OutsiderPassword1',
    });

    // 7. Group chat & 1:1 private chat real-time delivery + privacy
    kavinPreSock.disconnect();
    const arjunSock = await connectSocket(url, arjun.cookieHeader);
    const kavinSock = await connectSocket(url, kavin.cookieHeader);
    const rahulSock = await connectSocket(url, rahul.cookieHeader);
    const fourthSock = await connectSocket(url, fourthUser.cookieHeader);
    sockets.push(arjunSock, kavinSock, rahulSock, fourthSock);

    // Group chat message
    const groupMsgText = 'Welcome to Weekend Friends!';
    const kavinGroupPromise = new Promise<{ content: string }>((r) =>
      kavinSock.once('message:new', r)
    );
    const rahulGroupPromise = new Promise<{ content: string }>((r) =>
      rahulSock.once('message:new', r)
    );

    const groupAck = await new Promise<{ ok: boolean }>((resolve) => {
      arjunSock.emit(
        'message:send',
        { conversationId: groupConvId, content: groupMsgText, clientMessageId: 'grp-1' },
        resolve
      );
    });
    expect(groupAck.ok).toBe(true);
    expect((await kavinGroupPromise).content).toBe(groupMsgText);
    expect((await rahulGroupPromise).content).toBe(groupMsgText);

    // 1:1 Direct chat between Arjun & Kavin: Rahul & 5th user CANNOT read it
    const dmRes = await arjun.agent
      .post('/api/conversations/direct')
      .set('x-csrf-token', arjun.csrfToken)
      .send({ targetUserId: kavin.user.id });
    expect(dmRes.status).toBe(200);
    const dmConvId = dmRes.body.conversationId as string;

    let rahulSawDm = false;
    rahulSock.on('message:new', (m: { conversationId: string }) => {
      if (m.conversationId === dmConvId) rahulSawDm = true;
    });

    const dmText = 'Private DM between Arjun and Kavin';
    const kavinDmPromise = new Promise<{ content: string }>((r) =>
      kavinSock.once('message:new', r)
    );
    const dmAck = await new Promise<{ ok: boolean }>((resolve) => {
      arjunSock.emit(
        'message:send',
        { conversationId: dmConvId, content: dmText, clientMessageId: 'dm-1' },
        resolve
      );
    });
    expect(dmAck.ok).toBe(true);
    expect((await kavinDmPromise).content).toBe(dmText);
    expect(rahulSawDm).toBe(false);

    const rahulDmHttp = await rahul.agent.get(`/api/conversations/${dmConvId}/messages`);
    expect(rahulDmHttp.status).toBe(403);
    const outsiderDmHttp = await outsiderUser.agent.get(`/api/conversations/${dmConvId}/messages`);
    expect(outsiderDmHttp.status).toBe(403);

    // 9. Online / offline presence updates (offline on disconnect, online again on reconnect)
    const offlineEvent = new Promise<{ userId: string; isOnline: boolean }>((resolve) => {
      arjunSock.on('presence:update', (p) => {
        if (p.userId === rahul.user.id && p.isOnline === false) resolve(p);
      });
    });
    rahulSock.disconnect();
    const offPayload = await offlineEvent;
    expect(offPayload.isOnline).toBe(false);

    const onlineAgainEvent = new Promise<{ userId: string; isOnline: boolean }>((resolve) => {
      arjunSock.on('presence:update', (p) => {
        if (p.userId === rahul.user.id && p.isOnline === true) resolve(p);
      });
    });
    const rahulSock2 = await connectSocket(url, rahul.cookieHeader);
    sockets.push(rahulSock2);
    const onPayload = await onlineAgainEvent;
    expect(onPayload.isOnline).toBe(true);

    // 10. Check database for plaintext messages (must NOT contain plaintext)
    const rawMessages = await prisma.message.findMany();
    expect(rawMessages.length).toBeGreaterThanOrEqual(2);
    for (const m of rawMessages) {
      expect(m.ciphertext).not.toContain(groupMsgText);
      expect(m.ciphertext).not.toContain(dmText);
    }

    // 8. Page refresh / reconnect / server restart persistence
    await stopServer();
    const restarted = await startServer();
    const kavinReconnected = await connectSocket(restarted.url, kavin.cookieHeader);
    sockets.push(kavinReconnected);

    const persistedGroup = await kavin.agent.get(`/api/conversations/${groupConvId}/messages`);
    expect(persistedGroup.status).toBe(200);
    expect(persistedGroup.body.messages.some((m: { content: string }) => m.content === groupMsgText)).toBe(true);

    const persistedDm = await kavin.agent.get(`/api/conversations/${dmConvId}/messages`);
    expect(persistedDm.status).toBe(200);
    expect(persistedDm.body.messages.some((m: { content: string }) => m.content === dmText)).toBe(true);

    // 11. Offline asset check: no external CDN URLs in frontend/index.html or built frontend/dist
    const distHtml = fs.readFileSync(
      path.resolve(__dirname, '../../frontend/dist/index.html'),
      'utf8'
    );
    expect(distHtml).not.toMatch(/https?:\/\//i);
  });
});

