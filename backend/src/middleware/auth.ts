import { NextFunction, Request, Response } from 'express';
import { prisma } from '../database/prisma';
import { safeEqualStrings, sha256Hex } from '../utils/crypto';
import { AppError } from '../utils/errors';

export const SESSION_COOKIE_NAME = 'cc_session';

export interface AuthContext {
  sessionId: string;
  csrfToken: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    role: string;
    avatarColor: string;
    isOnline: boolean;
    lastSeenAt: Date | null;
    createdAt: Date;
  };
}

export interface CircleMembershipContext {
  id: string;
  circleId: string;
  userId: string;
  role: string;
  status: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      circleMembership?: CircleMembershipContext;
    }
  }
}

export async function authenticateSessionToken(rawToken: string | undefined): Promise<AuthContext | null> {
  if (!rawToken || rawToken.length < 32) {
    return null;
  }

  const tokenHash = sha256Hex(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          displayName: true,
          role: true,
          avatarColor: true,
          isOnline: true,
          lastSeenAt: true,
          createdAt: true,
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  return {
    sessionId: session.id,
    csrfToken: session.csrfToken,
    user: session.user,
  };
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const auth = await authenticateSessionToken(rawToken);
    if (!auth) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required. Please log in.');
    }
    req.auth = auth;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  if (!req.auth) {
    next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required.'));
    return;
  }

  const headerToken = req.header('x-csrf-token');
  if (!headerToken || !safeEqualStrings(headerToken, req.auth.csrfToken)) {
    next(new AppError(403, 'INVALID_CSRF_TOKEN', 'Invalid or missing CSRF token.'));
    return;
  }

  next();
}

export function requireHostAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.user.role !== 'HOST_ADMIN') {
    next(new AppError(403, 'FORBIDDEN', 'Only the host administrator can perform this action.'));
    return;
  }
  next();
}

export async function requireActiveCircleMember(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
    }

    const membership = await prisma.circleMembership.findFirst({
      where: {
        userId: req.auth.user.id,
        status: 'ACTIVE',
      },
      select: {
        id: true,
        circleId: true,
        userId: true,
        role: true,
        status: true,
      },
    });

    if (!membership) {
      throw new AppError(403, 'NOT_A_CIRCLE_MEMBER', 'You are not an active member of a circle.');
    }

    req.circleMembership = membership;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireCircleAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.circleMembership || req.circleMembership.role !== 'ADMIN') {
    next(new AppError(403, 'CIRCLE_ADMIN_REQUIRED', 'Circle administrator privileges required.'));
    return;
  }
  next();
}

