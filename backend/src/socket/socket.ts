import http from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { prisma } from '../database/prisma';
import { authenticateSessionToken, SESSION_COOKIE_NAME } from '../middleware/auth';
import {
  socketAckDeliveredSchema,
  socketJoinConversationSchema,
  socketSendMessageSchema,
  socketTypingSchema,
} from '../modules/messages/messages.schema';
import {
  createAndPersistMessage,
  markMessageDelivered,
  verifyConversationAccess,
} from '../modules/messages/messages.service';
import { env } from '../config/env';
import { formatErrorResponse } from '../utils/errors';
import { setSocketIO } from './hub';

interface SocketUserData {
  userId: string;
  username: string;
  displayName: string;
  sessionId: string;
  circleId: string | null;
  conversationIds: string[];
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

export interface SocketServerOptions {
  allowedOrigins?: string[];
  sessionValidationIntervalMs?: number;
}

export function isAllowedSocketOrigin(
  origin: string | undefined,
  allowedOrigins: readonly string[]
): boolean {
  return !origin || allowedOrigins.includes(origin);
}

export function initSocketServer(
  httpServer: http.Server,
  options: SocketServerOptions = {}
): SocketIOServer {
  const allowedOrigins = options.allowedOrigins ?? env.socketIoAllowedOrigins;
  const sessionValidationIntervalMs = options.sessionValidationIntervalMs ?? 60_000;

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        callback(null, isAllowedSocketOrigin(origin, allowedOrigins));
      },
      credentials: true,
    },
    pingInterval: 20000,
    pingTimeout: 15000,
  });

  setSocketIO(io);

  io.use(async (socket, next) => {
    try {
      if (!isAllowedSocketOrigin(socket.handshake.headers.origin, allowedOrigins)) {
        next(new Error('ORIGIN_NOT_ALLOWED'));
        return;
      }

      const cookies = parseCookies(socket.handshake.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      const auth = await authenticateSessionToken(rawToken);

      if (!auth) {
        next(new Error('UNAUTHENTICATED'));
        return;
      }

      const membership = await prisma.circleMembership.findFirst({
        where: { userId: auth.user.id, status: 'ACTIVE' },
        select: { circleId: true },
      });

      let conversationIds: string[] = [];
      if (membership) {
        const participants = await prisma.conversationParticipant.findMany({
          where: {
            userId: auth.user.id,
            conversation: { circleId: membership.circleId },
          },
          select: { conversationId: true },
        });
        conversationIds = participants.map((p) => p.conversationId);
      }

      socket.data.auth = {
        userId: auth.user.id,
        username: auth.user.username,
        displayName: auth.user.displayName,
        sessionId: auth.sessionId,
        circleId: membership?.circleId ?? null,
        conversationIds,
      } satisfies SocketUserData;

      next();
    } catch {
      next(new Error('AUTHENTICATION_ERROR'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userData = socket.data.auth as SocketUserData;
    const { userId, sessionId, displayName, circleId, conversationIds } = userData;
    const rawToken = parseCookies(socket.handshake.headers.cookie)[SESSION_COOKIE_NAME];

    // Join rooms and register all event listeners synchronously before any async DB work
    socket.join(`user:${userId}`);
    socket.join(`session:${sessionId}`);
    if (circleId) {
      socket.join(`circle:${circleId}`);
      for (const convId of conversationIds) {
        socket.join(`conversation:${convId}`);
      }
    }

    socket.use((_, next) => {
      void authenticateSessionToken(rawToken)
        .then((auth) => {
          if (!auth || auth.sessionId !== sessionId || auth.user.id !== userId) {
            socket.disconnect(true);
            next(new Error('UNAUTHENTICATED'));
            return;
          }
          next();
        })
        .catch(() => {
          socket.disconnect(true);
          next(new Error('AUTHENTICATION_ERROR'));
        });
    });

    let checkingSession = false;
    const sessionValidationTimer = setInterval(() => {
      if (checkingSession) return;
      checkingSession = true;
      void authenticateSessionToken(rawToken)
        .then((auth) => {
          if (!auth || auth.sessionId !== sessionId || auth.user.id !== userId) {
            socket.disconnect(true);
          }
        })
        .catch(() => {
          socket.disconnect(true);
        })
        .finally(() => {
          checkingSession = false;
        });
    }, sessionValidationIntervalMs);
    sessionValidationTimer.unref();
    socket.once('disconnect', () => clearInterval(sessionValidationTimer));

    socket.on('conversation:join', async (rawPayload, callback?: (res: unknown) => void) => {
      try {
        const parsed = socketJoinConversationSchema.parse(rawPayload);
        await verifyConversationAccess(userId, parsed.conversationId);
        await socket.join(`conversation:${parsed.conversationId}`);
        callback?.({ ok: true });
      } catch (err) {
        const formatted = formatErrorResponse(err);
        callback?.({ ok: false, error: formatted.body.error });
      }
    });

    socket.on('message:send', async (rawPayload, callback?: (res: unknown) => void) => {
      try {
        const parsed = socketSendMessageSchema.parse(rawPayload);
        const { message, deduplicated } = await createAndPersistMessage({
          conversationId: parsed.conversationId,
          senderId: userId,
          content: parsed.messageType === 'STICKER' ? (parsed.content || '[Sticker]') : parsed.content,
          messageType: parsed.messageType,
          stickerId: parsed.stickerId,
          clientMessageId: parsed.clientMessageId,
        });

        await socket.join(`conversation:${parsed.conversationId}`);

        if (!deduplicated) {
          io.to(`conversation:${parsed.conversationId}`).emit('message:new', message);
        }

        callback?.({ ok: true, message });
      } catch (err) {
        const formatted = formatErrorResponse(err);
        callback?.({ ok: false, error: formatted.body.error });
      }
    });

    socket.on('message:ack_delivered', async (rawPayload) => {
      try {
        const parsed = socketAckDeliveredSchema.parse(rawPayload);
        const receipt = await markMessageDelivered({
          messageId: parsed.messageId,
          conversationId: parsed.conversationId,
          userId,
        });
        if (receipt) {
          io.to(`conversation:${parsed.conversationId}`).emit('message:status', receipt);
        }
      } catch {
        // Ignore invalid ack payloads silently
      }
    });

    socket.on('typing:start', async (rawPayload) => {
      try {
        const parsed = socketTypingSchema.parse(rawPayload);
        await verifyConversationAccess(userId, parsed.conversationId);
        socket.to(`conversation:${parsed.conversationId}`).emit('typing:update', {
          conversationId: parsed.conversationId,
          userId,
          displayName,
          isTyping: true,
        });
      } catch {
        // Ignore unauthorized typing events
      }
    });

    socket.on('typing:stop', async (rawPayload) => {
      try {
        const parsed = socketTypingSchema.parse(rawPayload);
        await verifyConversationAccess(userId, parsed.conversationId);
        socket.to(`conversation:${parsed.conversationId}`).emit('typing:update', {
          conversationId: parsed.conversationId,
          userId,
          displayName,
          isTyping: false,
        });
      } catch {
        // Ignore unauthorized typing events
      }
    });

    socket.on('disconnect', async () => {
      try {
        const remaining = await io.in(`user:${userId}`).fetchSockets();
        if (remaining.length > 0) {
          return;
        }

        const now = new Date();
        await prisma.user.updateMany({
          where: { id: userId },
          data: { isOnline: false, lastSeenAt: now },
        });

        const membership = await prisma.circleMembership.findFirst({
          where: { userId, status: 'ACTIVE' },
          select: { circleId: true },
        });

        if (membership) {
          io.to(`circle:${membership.circleId}`).emit('presence:update', {
            userId,
            isOnline: false,
            lastSeenAt: now.toISOString(),
          });
        }
      } catch {
        // Best-effort presence update on disconnect
      }
    });

    void (async () => {
      try {
        const now = new Date();
        await prisma.user.update({
          where: { id: userId },
          data: { isOnline: true, lastSeenAt: now },
        });

        if (circleId) {
          io.to(`circle:${circleId}`).emit('presence:update', {
            userId,
            isOnline: true,
            lastSeenAt: now.toISOString(),
          });

          if (conversationIds.length > 0) {
            const undelivered = await prisma.message.findMany({
              where: {
                conversationId: { in: conversationIds },
                senderId: { not: userId },
                deletedAt: null,
                receipts: {
                  none: { userId, deliveredAt: { not: null } },
                },
              },
              select: { id: true, conversationId: true },
              take: 100,
            });

            for (const msg of undelivered) {
              const receipt = await markMessageDelivered({
                messageId: msg.id,
                conversationId: msg.conversationId,
                userId,
              }).catch(() => null);
              if (receipt) {
                io.to(`conversation:${msg.conversationId}`).emit('message:status', receipt);
              }
            }
          }
        }
      } catch (err) {
        console.error('[Socket] Connection setup error:', err);
      }
    })();
  });

  return io;
}
