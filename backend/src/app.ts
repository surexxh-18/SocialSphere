import cookieParser from 'cookie-parser';
import express, { Request, Response } from 'express';
import fs from 'fs';
import helmet from 'helmet';
import os from 'os';
import path from 'path';
import { env, isLoopbackHost } from './config/env';
import { requireAuth } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { apiLimiter } from './middleware/rateLimiters';
import { authRouter } from './modules/auth/auth.routes';
import { circlesRouter } from './modules/circles/circles.routes';
import { membersRouter } from './modules/members/members.routes';
import { conversationsRouter, messagesRouter } from './modules/messages/messages.routes';
import { usersRouter } from './modules/users/users.routes';

export function getLanUrls(port: number): { urls: string[]; hostnames: string[] } {
  if (!env.enableHttps || isLoopbackHost(env.host)) {
    return { urls: [], hostnames: [os.hostname()] };
  }

  const interfaces = os.networkInterfaces();
  const ips: string[] = [];

  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const addr of entries) {
      if (addr.family === 'IPv4' && !addr.internal) {
        ips.push(addr.address);
      }
    }
  }

  return {
    urls: ips.map((ip) => `https://${ip}:${port}`),
    hostnames: [os.hostname()],
  };
}

export function createApp() {
  const app = express();

  const defaultDirectives = helmet.contentSecurityPolicy.getDefaultDirectives();
  if (!env.enableHttps) {
    delete defaultDirectives['upgrade-insecure-requests'];
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          ...defaultDirectives,
          'img-src': ["'self'", 'blob:', 'data:'],
          'connect-src': ["'self'", 'ws:', 'wss:'],
        },
      },
      crossOriginOpenerPolicy: false,
      originAgentCluster: false,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/api/network/info', requireAuth, (_req: Request, res: Response) => {
    const info = getLanUrls(env.port);
    res.json({
      port: env.port,
      urls: info.urls,
      hostnames: info.hostnames,
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/circles', circlesRouter);
  app.use('/api/members', membersRouter);
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/messages', messagesRouter);

  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found.',
      },
    });
  });

  // Serve built frontend from the same origin when available
  const possibleDistPaths = [
    path.resolve(__dirname, '../../../frontend/dist'),
    path.resolve(__dirname, '../../../../frontend/dist'),
  ];
  const frontendDist = possibleDistPaths.find((p) => fs.existsSync(path.join(p, 'index.html')));

  if (frontendDist) {
    app.use(express.static(frontendDist));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}

