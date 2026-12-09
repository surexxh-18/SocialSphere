import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const limitResponse = (message: string) => ({
  error: {
    code: 'RATE_LIMIT_EXCEEDED',
    message,
  },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest ? 50 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitResponse('Too many authentication attempts. Please wait a few minutes and try again.'),
});

export const inviteJoinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  keyGenerator: (req) => req.auth?.user?.id ?? req.ip ?? 'unknown',
  standardHeaders: true,
  legacyHeaders: false,
  message: limitResponse('Too many invitation code attempts. Please try again later.'),
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 1000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitResponse('Too many requests. Please slow down.'),
});

