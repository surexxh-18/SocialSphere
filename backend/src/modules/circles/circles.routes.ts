import { Router, Request, Response, NextFunction } from 'express';
import {
  requireActiveCircleMember,
  requireAuth,
  requireCircleAdmin,
  requireCsrf,
  requireHostAdmin,
} from '../../middleware/auth';
import { inviteJoinLimiter } from '../../middleware/rateLimiters';
import { createCircleSchema, joinCircleSchema } from './circles.schema';
import {
  approveJoinRequest,
  createCircle,
  getCurrentCircle,
  listJoinRequests,
  rejectJoinRequest,
  rotateInviteCode,
  submitJoinRequest,
} from './circles.service';

export const circlesRouter = Router();

circlesRouter.use(requireAuth);

circlesRouter.post(
  '/',
  requireCsrf,
  requireHostAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createCircleSchema.parse(req.body);
      const circle = await createCircle({
        userId: req.auth!.user.id,
        name: parsed.name,
        description: parsed.description,
      });
      res.status(201).json({ circle });
    } catch (err) {
      next(err);
    }
  }
);

circlesRouter.get(
  '/current',
  requireActiveCircleMember,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const circle = await getCurrentCircle(
        req.circleMembership!.circleId,
        req.circleMembership!.role === 'ADMIN'
      );
      res.json({ circle });
    } catch (err) {
      next(err);
    }
  }
);

circlesRouter.post(
  '/invite/rotate',
  requireCsrf,
  requireActiveCircleMember,
  requireCircleAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await rotateInviteCode(req.circleMembership!.circleId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

circlesRouter.post(
  '/join',
  requireCsrf,
  inviteJoinLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = joinCircleSchema.parse(req.body);
      const request = await submitJoinRequest({
        userId: req.auth!.user.id,
        inviteCode: parsed.inviteCode,
        note: parsed.note,
      });
      res.status(201).json({ request });
    } catch (err) {
      next(err);
    }
  }
);

circlesRouter.get(
  '/requests',
  requireActiveCircleMember,
  requireCircleAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requests = await listJoinRequests(req.circleMembership!.circleId);
      res.json({ requests });
    } catch (err) {
      next(err);
    }
  }
);

circlesRouter.post(
  '/requests/:requestId/approve',
  requireCsrf,
  requireActiveCircleMember,
  requireCircleAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await approveJoinRequest({
        circleId: req.circleMembership!.circleId,
        requestId: req.params.requestId,
        reviewerId: req.auth!.user.id,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

circlesRouter.post(
  '/requests/:requestId/reject',
  requireCsrf,
  requireActiveCircleMember,
  requireCircleAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await rejectJoinRequest({
        circleId: req.circleMembership!.circleId,
        requestId: req.params.requestId,
        reviewerId: req.auth!.user.id,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

