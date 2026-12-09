import type { Express } from 'express';
import request from 'supertest';
import { prisma } from '../src/database/prisma';

export async function resetDb() {
  await prisma.messageReceipt.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversationParticipant.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.joinRequest.deleteMany();
  await prisma.circleMembership.deleteMany();
  await prisma.circle.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
}

export async function registerUserAgent(
  app: Express,
  input: { username: string; displayName: string; password: string }
) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .set('x-host-admin-setup-secret', process.env.HOST_ADMIN_SETUP_SECRET ?? '')
    .send(input);
  if (res.status !== 201) {
    throw new Error(`Failed to register ${input.username}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  const setCookie = res.headers['set-cookie'];
  const cookieHeader = Array.isArray(setCookie) ? setCookie.map((c) => c.split(';')[0]).join('; ') : '';
  return {
    agent,
    user: res.body.user,
    csrfToken: res.body.csrfToken as string,
    cookieHeader,
  };
}

