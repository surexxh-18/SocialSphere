import { Router, Request, Response, NextFunction } from 'express';
import type { CookieOptions } from 'express-serve-static-core';
import { env } from '../../config/env';
import { prisma } from '../../database/prisma';
import { requireAuth, requireCsrf, SESSION_COOKIE_NAME } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimiters';
import { disconnectSessionSockets } from '../../socket/hub';
import { safeEqualStrings } from '../../utils/crypto';
import { AppError } from '../../utils/errors';
import { loginSchema, registerSchema } from './auth.schema';
import { getAuthMeDetails, loginUser, registerUser, serializeUser } from './auth.service';

export const authRouter = Router();

export function assertFirstAdminBootstrapAccess(
  userCount: number,
  suppliedSecret: string | undefined,
  configuredSecret: string | null
): void {
  if (userCount > 0) {
    return;
  }

  if (!configuredSecret) {
    throw new AppError(
      503,
      'HOST_ADMIN_SETUP_NOT_CONFIGURED',
      'Host administrator setup is not configured. Set HOST_ADMIN_SETUP_SECRET on the server.'
    );
  }

  if (!suppliedSecret || !safeEqualStrings(suppliedSecret, configuredSecret)) {
    throw new AppError(
      403,
      'HOST_ADMIN_SETUP_SECRET_INVALID',
      'A valid one-time host administrator setup secret is required for the first account.'
    );
  }
}

export function getSessionCookieOptions(
  expiresAt: Date,
  secure = env.enableHttps
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    expires: expiresAt,
  };
}

function setSessionCookie(res: Response, rawToken: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE_NAME, rawToken, getSessionCookieOptions(expiresAt));
}

authRouter.get('/setup-status', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await prisma.user.count();
    res.json({ initialized: count > 0 });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/register', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    assertFirstAdminBootstrapAccess(
      await prisma.user.count(),
      req.header('x-host-admin-setup-secret'),
      env.hostAdminSetupSecret
    );

    const parsed = registerSchema.parse(req.body);
    const result = await registerUser({
      ...parsed,
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });

    setSessionCookie(res, result.rawToken, result.expiresAt);
    res.status(201).json({
      user: result.user,
      csrfToken: result.csrfToken,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser({
      ...parsed,
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });

    setSessionCookie(res, result.rawToken, result.expiresAt);
    res.json({
      user: result.user,
      csrfToken: result.csrfToken,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, requireCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sessionId = req.auth!.sessionId;
    await prisma.session.delete({ where: { id: sessionId } }).catch(() => {});
    await disconnectSessionSockets(sessionId);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const details = await getAuthMeDetails(req.auth!.user.id);
    res.json({
      user: serializeUser(req.auth!.user),
      csrfToken: req.auth!.csrfToken,
      membership: details.membership,
      pendingRequest: details.pendingRequest,
    });
  } catch (err) {
    next(err);
  }
});

