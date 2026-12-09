import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { assertSecureTransport } from '../src/config/env';
import {
  assertFirstAdminBootstrapAccess,
  getSessionCookieOptions,
} from '../src/modules/auth/auth.routes';
import { registerUserAgent, resetDb } from './helpers';

describe('Authentication & Session Security', () => {
  const app = createApp();
  const setupSecret = process.env.HOST_ADMIN_SETUP_SECRET!;

  beforeEach(async () => {
    await resetDb();
  });

  it('requires the configured one-time secret for bootstrap, regardless of forwarded headers', async () => {
    expect(() => assertFirstAdminBootstrapAccess(0, undefined, setupSecret)).toThrowError(
      expect.objectContaining({ code: 'HOST_ADMIN_SETUP_SECRET_INVALID' })
    );
    expect(() => assertFirstAdminBootstrapAccess(0, 'wrong-secret', setupSecret)).toThrowError(
      expect.objectContaining({ code: 'HOST_ADMIN_SETUP_SECRET_INVALID' })
    );
    expect(() => assertFirstAdminBootstrapAccess(0, setupSecret, setupSecret)).not.toThrow();
    expect(() => assertFirstAdminBootstrapAccess(0, setupSecret, null)).toThrowError(
      expect.objectContaining({ code: 'HOST_ADMIN_SETUP_NOT_CONFIGURED' })
    );
    expect(() => assertFirstAdminBootstrapAccess(1, undefined, null)).not.toThrow();

    const spoofedForwardedAddress = await request(app)
      .post('/api/auth/register')
      .set('forwarded', 'for=127.0.0.1')
      .set('x-real-ip', '127.0.0.1')
      .send({
        username: 'spoofed',
        displayName: 'Spoofed',
        password: 'StrongPassword123',
      });
    expect(spoofedForwardedAddress.status).toBe(403);
    expect(spoofedForwardedAddress.body.error.code).toBe('HOST_ADMIN_SETUP_SECRET_INVALID');
  });

  it('marks session cookies Secure only when HTTPS is enabled', () => {
    const expiresAt = new Date(Date.now() + 60_000);
    expect(getSessionCookieOptions(expiresAt, true)).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
    });
    expect(getSessionCookieOptions(expiresAt, false).secure).toBe(false);
  });

  it('refuses HTTP on LAN interfaces but permits loopback development', () => {
    expect(() => assertSecureTransport('127.0.0.1', false)).not.toThrow();
    expect(() => assertSecureTransport('localhost', false)).not.toThrow();
    expect(() => assertSecureTransport('0.0.0.0', false)).toThrow(/Refusing to serve.*over HTTP/);
    expect(() => assertSecureTransport('192.168.1.20', true)).not.toThrow();
  });

  it('bootstraps the first user as HOST_ADMIN and subsequent users as USER', async () => {
    const statusBefore = await request(app).get('/api/auth/setup-status');
    expect(statusBefore.status).toBe(200);
    expect(statusBefore.body.initialized).toBe(false);

    const admin = await registerUserAgent(app, {
      username: 'HostAlice',
      displayName: 'Alice',
      password: 'StrongPassword123',
    });
    expect(admin.user.role).toBe('HOST_ADMIN');

    const statusAfter = await request(app).get('/api/auth/setup-status');
    expect(statusAfter.body.initialized).toBe(true);

    const friend = await registerUserAgent(app, {
      username: 'BobFriend',
      displayName: 'Bob',
      password: 'StrongPassword123',
    });
    expect(friend.user.role).toBe('USER');

    const normalRegistration = await request(app).post('/api/auth/register').send({
      username: 'NoSecretNeeded',
      displayName: 'Normal User',
      password: 'StrongPassword123',
    });
    expect(normalRegistration.status).toBe(201);
    expect(normalRegistration.body.user.role).toBe('USER');
  });

  it('enforces case-insensitive unique usernames', async () => {
    await registerUserAgent(app, {
      username: 'Alice',
      displayName: 'Alice',
      password: 'Password1234',
    });

    const dupRes = await request(app).post('/api/auth/register').send({
      username: 'alice',
      displayName: 'Alice 2',
      password: 'Password1234',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('USERNAME_TAKEN');
  });

  it('rejects invalid passwords and enforces CSRF + session invalidation on logout', async () => {
    await registerUserAgent(app, {
      username: 'charlie',
      displayName: 'Charlie',
      password: 'MySecretPassword9',
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      username: 'charlie',
      password: 'WrongPassword',
    });
    expect(badLogin.status).toBe(401);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      username: 'charlie',
      password: 'MySecretPassword9',
    });
    expect(loginRes.status).toBe(200);
    const csrfToken = loginRes.body.csrfToken;

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.username).toBe('charlie');

    // Missing CSRF header must be rejected
    const logoutNoCsrf = await agent.post('/api/auth/logout');
    expect(logoutNoCsrf.status).toBe(403);

    // Valid CSRF logs out and invalidates session
    const logoutOk = await agent
      .post('/api/auth/logout')
      .set('x-csrf-token', csrfToken);
    expect(logoutOk.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('revokes other sessions after changing the password while keeping the current session active', async () => {
    const user = await registerUserAgent(app, {
      username: 'passwordchange',
      displayName: 'Password Change',
      password: 'OldPassword123',
    });

    const otherSession = request.agent(app);
    const otherLogin = await otherSession.post('/api/auth/login').send({
      username: 'passwordchange',
      password: 'OldPassword123',
    });
    expect(otherLogin.status).toBe(200);

    const changePassword = await user.agent
      .patch('/api/users/me')
      .set('x-csrf-token', user.csrfToken)
      .send({
        currentPassword: 'OldPassword123',
        newPassword: 'NewPassword123',
      });
    expect(changePassword.status).toBe(200);

    expect((await user.agent.get('/api/auth/me')).status).toBe(200);
    expect((await otherSession.get('/api/auth/me')).status).toBe(401);

    const oldPasswordLogin = await request(app).post('/api/auth/login').send({
      username: 'passwordchange',
      password: 'OldPassword123',
    });
    expect(oldPasswordLogin.status).toBe(401);
  });
});

