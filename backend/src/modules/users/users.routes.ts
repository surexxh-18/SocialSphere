import bcrypt from 'bcrypt';
import { Router, Request, Response, NextFunction } from 'express';
import { env } from '../../config/env';
import { prisma } from '../../database/prisma';
import { requireAuth, requireCsrf } from '../../middleware/auth';
import { disconnectSessionSockets } from '../../socket/hub';
import { AppError } from '../../utils/errors';
import { updateProfileSchema } from '../auth/auth.schema';
import { serializeUser } from '../auth/auth.service';

export const usersRouter = Router();
const BCRYPT_ROUNDS = env.isTest ? 4 : 12;

usersRouter.patch('/me', requireAuth, requireCsrf, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    const userId = req.auth!.user.id;

    const updateData: {
      displayName?: string;
      avatarColor?: string;
      passwordHash?: string;
    } = {};

    if (parsed.displayName) {
      updateData.displayName = parsed.displayName;
    }
    if (parsed.avatarColor) {
      updateData.avatarColor = parsed.avatarColor;
    }

    if (parsed.newPassword) {
      if (!parsed.currentPassword) {
        throw new AppError(400, 'CURRENT_PASSWORD_REQUIRED', 'Current password is required to set a new password.');
      }
      const userRecord = await prisma.user.findUnique({ where: { id: userId } });
      if (!userRecord) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
      }
      const matches = await bcrypt.compare(parsed.currentPassword, userRecord.passwordHash);
      if (!matches) {
        throw new AppError(403, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect.');
      }
      updateData.passwordHash = await bcrypt.hash(parsed.newPassword, BCRYPT_ROUNDS);
    }

    const revokedSessionIds: string[] = [];
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: updateData,
      });

      if (parsed.newPassword) {
        const otherSessions = await tx.session.findMany({
          where: { userId, id: { not: req.auth!.sessionId } },
          select: { id: true },
        });
        revokedSessionIds.push(...otherSessions.map((session) => session.id));
        await tx.session.deleteMany({
          where: { userId, id: { not: req.auth!.sessionId } },
        });
      }

      return user;
    });

    await Promise.all(revokedSessionIds.map((sessionId) => disconnectSessionSockets(sessionId)));
    res.json({ user: serializeUser(updated) });
  } catch (err) {
    next(err);
  }
});

