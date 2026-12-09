
import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import { registerUserAgent, resetDb } from './helpers';

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);

describe('Photo Sharing Validation, Authorization, Persistence & Cleanup', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDb();
  });

  it('validates image signatures/size, enforces circle/DM authorization, persists history, and cleans up files on delete', async () => {
    const arjun = await registerUserAgent(app, {
      username: 'arjun_photo',
      displayName: 'Arjun',
      password: 'Password1234',
    });
    const kavin = await registerUserAgent(app, {
      username: 'kavin_photo',
      displayName: 'Kavin',
      password: 'Password1234',
    });
    const rahul = await registerUserAgent(app, {
      username: 'rahul_photo',
      displayName: 'Rahul',
      password: 'Password1234',
    });
    const outsider = await registerUserAgent(app, {
      username: 'eve_photo',
      displayName: 'Eve',
      password: 'Password1234',
    });

    const circleRes = await arjun.agent
      .post('/api/circles')
      .set('x-csrf-token', arjun.csrfToken)
      .send({ name: 'Photo Squad' });
    const circle = circleRes.body.circle;
    const groupConvId = circle.groupConversationId as string;

    for (const u of [kavin, rahul]) {
      const jr = await u.agent
        .post('/api/circles/join')
        .set('x-csrf-token', u.csrfToken)
        .send({ inviteCode: circle.inviteCode });
      await arjun.agent
        .post(`/api/circles/requests/${jr.body.request.id}/approve`)
        .set('x-csrf-token', arjun.csrfToken);
    }

    // 1. Reject spoofed MIME signature (plain text pretending to be image/png)
    const spoofRes = await arjun.agent
      .post(`/api/conversations/${groupConvId}/photos`)
      .set('x-csrf-token', arjun.csrfToken)
      .attach('photo', Buffer.from('not really a png image file'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(spoofRes.status).toBe(400);
    expect(spoofRes.body.error.code).toBe('INVALID_IMAGE_SIGNATURE');

    // 2. Reject unsupported MIME type (SVG)
    const svgRes = await arjun.agent
      .post(`/api/conversations/${groupConvId}/photos`)
      .set('x-csrf-token', arjun.csrfToken)
      .attach('photo', Buffer.from('<svg></svg>'), {
        filename: 'evil.svg',
        contentType: 'image/svg+xml',
      });
    expect(svgRes.status).toBe(400);
    expect(svgRes.body.error.code).toBe('INVALID_IMAGE_TYPE');

    // 3. Reject oversized file (> 5 MB)
    const bigBuf = Buffer.alloc(5 * 1024 * 1024 + 64, 0xff);
    bigBuf[0] = 0xff;
    bigBuf[1] = 0xd8;
    bigBuf[2] = 0xff;
    const bigRes = await arjun.agent
      .post(`/api/conversations/${groupConvId}/photos`)
      .set('x-csrf-token', arjun.csrfToken)
      .attach('photo', bigBuf, {
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
      });
    expect(bigRes.status).toBe(400);
    expect(bigRes.body.error.code).toBe('FILE_TOO_LARGE');

    // 4. Upload valid PNG to 1:1 DM between Arjun & Kavin
    const dmRes = await arjun.agent
      .post('/api/conversations/direct')
      .set('x-csrf-token', arjun.csrfToken)
      .send({ targetUserId: kavin.user.id });
    const dmConvId = dmRes.body.conversationId as string;

    const uploadRes = await arjun.agent
      .post(`/api/conversations/${dmConvId}/photos`)
      .set('x-csrf-token', arjun.csrfToken)
      .field('caption', 'Check this out!')
      .attach('photo', VALID_PNG_BYTES, {
        filename: 'sunset.png',
        contentType: 'image/png',
      });
    expect(uploadRes.status).toBe(201);
    const msg = uploadRes.body.message;
    expect(msg.attachment).not.toBeNull();
    expect(msg.attachment.mimeType).toBe('image/png');
    expect(msg.content).toBe('Check this out!');

    // Verify file exists on host disk
    const dbMsg = await prisma.message.findUnique({ where: { id: msg.id } });
    expect(dbMsg?.attachmentKey).toBeTruthy();
    const diskPath = path.resolve(__dirname, '../uploads/photos', dbMsg!.attachmentKey!);
    expect(fs.existsSync(diskPath)).toBe(true);

    // 5. Kavin (DM participant) can download photo; Rahul (not in DM) & Eve (outsider) get 403
    const kavinFetch = await kavin.agent.get(msg.attachment.url);
    expect(kavinFetch.status).toBe(200);
    expect(kavinFetch.headers['content-type']).toContain('image/png');

    const rahulFetch = await rahul.agent.get(msg.attachment.url);
    expect(rahulFetch.status).toBe(403);

    const outsiderFetch = await outsider.agent.get(msg.attachment.url);
    expect(outsiderFetch.status).toBe(403);

    // 6. Photo metadata persists in conversation history
    const historyRes = await kavin.agent.get(`/api/conversations/${dmConvId}/messages`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.messages[0].attachment.url).toBe(msg.attachment.url);

    // 7. Deleting message removes attachment file from disk and returns 404 on fetch
    const delRes = await arjun.agent
      .delete(`/api/messages/${msg.id}`)
      .set('x-csrf-token', arjun.csrfToken);
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(diskPath)).toBe(false);

    const afterDelFetch = await kavin.agent.get(msg.attachment.url);
    expect(afterDelFetch.status).toBe(404);
  });
});
