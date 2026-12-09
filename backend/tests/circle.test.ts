import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { registerUserAgent, resetDb } from './helpers';

describe('Private Circle, 15-Member Limit, Concurrency & Authorization', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDb();
  });

  it('allows 15 total members (including admin), rejects 16th, handles concurrent approvals, and ensures rejected users do not occupy slots', async () => {
    const admin = await registerUserAgent(app, {
      username: 'admin1',
      displayName: 'Admin One',
      password: 'Password1234',
    });

    // Create 16 friend accounts (users 2..17)
    const friends = [];
    for (let i = 2; i <= 17; i++) {
      friends.push(
        await registerUserAgent(app, {
          username: `friend_${i}`,
          displayName: `Friend ${i}`,
          password: 'Password1234',
        })
      );
    }

    // Non-host-admin cannot create circle
    const nonAdminCreate = await friends[0].agent
      .post('/api/circles')
      .set('x-csrf-token', friends[0].csrfToken)
      .send({ name: 'Rogue Circle' });
    expect(nonAdminCreate.status).toBe(403);

    // Host admin creates circle (1/15 filled, 14 remaining)
    const createRes = await admin.agent
      .post('/api/circles')
      .set('x-csrf-token', admin.csrfToken)
      .send({ name: 'Squad Fifteen', description: 'Offline LAN squad' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.circle.maxMembers).toBe(15);
    expect(createRes.body.circle.remainingSlots).toBe(14);
    const inviteCode = createRes.body.circle.inviteCode as string;

    // Rejecting a user does NOT occupy a member slot
    const rejectedUserJoin = await friends[0].agent
      .post('/api/circles/join')
      .set('x-csrf-token', friends[0].csrfToken)
      .send({ inviteCode });
    expect(rejectedUserJoin.status).toBe(201);

    const rejectRes = await admin.agent
      .post(`/api/circles/requests/${rejectedUserJoin.body.request.id}/reject`)
      .set('x-csrf-token', admin.csrfToken);
    expect(rejectRes.status).toBe(200);

    const afterRejectCircle = await admin.agent.get('/api/circles/current');
    expect(afterRejectCircle.body.circle.memberCount).toBe(1);
    expect(afterRejectCircle.body.circle.remainingSlots).toBe(14);

    // Friends 1..13 (13 users) join and get approved -> 1 + 13 = 14 active members
    for (let i = 0; i < 13; i++) {
      const jr = await friends[i].agent
        .post('/api/circles/join')
        .set('x-csrf-token', friends[i].csrfToken)
        .send({ inviteCode });
      expect(jr.status).toBe(201);

      const appRes = await admin.agent
        .post(`/api/circles/requests/${jr.body.request.id}/approve`)
        .set('x-csrf-token', admin.csrfToken);
      expect(appRes.status).toBe(200);
    }

    // Friends 14 & 15 both submit requests while 14/15 slots are filled.
    // Concurrent approvals MUST allow strictly 1 (15th) and reject the other (409 CIRCLE_FULL)!
    const jr14 = await friends[13].agent
      .post('/api/circles/join')
      .set('x-csrf-token', friends[13].csrfToken)
      .send({ inviteCode });
    const jr15 = await friends[14].agent
      .post('/api/circles/join')
      .set('x-csrf-token', friends[14].csrfToken)
      .send({ inviteCode });
    expect(jr14.status).toBe(201);
    expect(jr15.status).toBe(201);

    const [c1, c2] = await Promise.all([
      admin.agent
        .post(`/api/circles/requests/${jr14.body.request.id}/approve`)
        .set('x-csrf-token', admin.csrfToken),
      admin.agent
        .post(`/api/circles/requests/${jr15.body.request.id}/approve`)
        .set('x-csrf-token', admin.csrfToken),
    ]);
    expect([c1.status, c2.status].sort()).toEqual([200, 409]);

    const fullCircle = await admin.agent.get('/api/circles/current');
    expect(fullCircle.body.circle.memberCount).toBe(15);
    expect(fullCircle.body.circle.remainingSlots).toBe(0);

    // 16th friend trying to submit a join request is rejected with 409 CIRCLE_FULL
    const jr16 = await friends[15].agent
      .post('/api/circles/join')
      .set('x-csrf-token', friends[15].csrfToken)
      .send({ inviteCode });
    expect(jr16.status).toBe(409);
    expect(jr16.body.error.code).toBe('CIRCLE_FULL');

    // Admin blocks friend[1] -> session immediately invalidated & slot opens (14/15)
    const blockRes = await admin.agent
      .post(`/api/members/${friends[1].user.id}/block`)
      .set('x-csrf-token', admin.csrfToken);
    expect(blockRes.status).toBe(200);

    const blockedMe = await friends[1].agent.get('/api/auth/me');
    expect(blockedMe.status).toBe(401);

    // Now 16th friend can join and get approved since active count dropped to 14
    const jr16Ok = await friends[15].agent
      .post('/api/circles/join')
      .set('x-csrf-token', friends[15].csrfToken)
      .send({ inviteCode });
    expect(jr16Ok.status).toBe(201);

    const approve16 = await admin.agent
      .post(`/api/circles/requests/${jr16Ok.body.request.id}/approve`)
      .set('x-csrf-token', admin.csrfToken);
    expect(approve16.status).toBe(200);
  });

  it('rate-limits brute-force invitation code guessing', async () => {
    const admin = await registerUserAgent(app, {
      username: 'rate_admin',
      displayName: 'Rate Admin',
      password: 'Password1234',
    });
    await admin.agent
      .post('/api/circles')
      .set('x-csrf-token', admin.csrfToken)
      .send({ name: 'Protected Circle' });

    const attacker = await registerUserAgent(app, {
      username: 'attacker',
      displayName: 'Attacker',
      password: 'Password1234',
    });

    let hit429 = false;
    for (let i = 0; i < 10; i++) {
      const res = await attacker.agent
        .post('/api/circles/join')
        .set('x-csrf-token', attacker.csrfToken)
        .send({ inviteCode: `WRONG-${i}1234` });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});
