import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../database/prisma';
import {
  requireActiveCircleMember,
  requireAuth,
  requireCircleAdmin,
  requireCsrf,
} from '../../middleware/auth';
import { AppError } from '../../utils/errors';
import { removeOrBlockMember } from '../circles/circles.service';

export const membersRouter = Router();

membersRouter.use(requireAuth, requireActiveCircleMember);

membersRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.circleMembership!.role === 'ADMIN';
    const statuses = isAdmin && req.query.includeAll === 'true'
      ? ['ACTIVE', 'REMOVED', 'BLOCKED']
      : ['ACTIVE'];

    const memberships = await prisma.circleMembership.findMany({
      where: {
        circleId: req.circleMembership!.circleId,
        status: { in: statuses },
      },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarColor: true,
            isOnline: true,
            lastSeenAt: true,
          },
        },
      },
    });

    res.json({
      members: memberships.map((m) => ({
        id: m.id,
        userId: m.userId,
        username: m.user.username,
        displayName: m.user.displayName,
        role: m.role,
        status: m.status,
        avatarColor: m.user.avatarColor,
        isOnline: m.user.isOnline,
        lastSeenAt: m.user.lastSeenAt ? m.user.lastSeenAt.toISOString() : null,
        joinedAt: m.joinedAt ? m.joinedAt.toISOString() : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

membersRouter.delete(
  '/:userId',
  requireCsrf,
  requireCircleAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await removeOrBlockMember({
        circleId: req.circleMembership!.circleId,
        targetUserId: req.params.userId,
        actorUserId: req.auth!.user.id,
        nextStatus: 'REMOVED',
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

membersRouter.post(
  '/:userId/block',
  requireCsrf,
  requireCircleAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await removeOrBlockMember({
        circleId: req.circleMembership!.circleId,
        targetUserId: req.params.userId,
        actorUserId: req.auth!.user.id,
        nextStatus: 'BLOCKED',
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

membersRouter.post(
  '/:userId/unblock',
  requireCsrf,
  requireCircleAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const membership = await prisma.circleMembership.findUnique({
        where: {
          circleId_userId: {
            circleId: req.circleMembership!.circleId,
            userId: req.params.userId,
          },
        },
      });
      if (!membership || membership.status !== 'BLOCKED') {
        throw new AppError(404, 'BLOCKED_MEMBER_NOT_FOUND', 'Blocked member not found.');
      }

      await prisma.circleMembership.update({
        where: { id: membership.id },
        data: { status: 'REMOVED' },
      });

      res.json({ ok: true, status: 'REMOVED' });
    } catch (err) {
      next(err);
    }
  }
);

