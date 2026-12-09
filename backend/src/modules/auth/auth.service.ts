import bcrypt from 'bcrypt';
import { env } from '../../config/env';
import { prisma } from '../../database/prisma';
import { generateRandomToken, sha256Hex } from '../../utils/crypto';
import { AppError } from '../../utils/errors';

const AVATAR_COLORS = [
  '#197278',
  '#283d3b',
  '#3d5b59',
  '#c44536',
  '#772e25',
  '#0f5c61',
  '#9e3a2e',
  '#4f6d6a',
];
const BCRYPT_ROUNDS = env.isTest ? 4 : 12;

function pickAvatarColor(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) {
    sum += seed.charCodeAt(i);
  }
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

export function serializeUser(user: {
  id: string;
  username: string;
  displayName: string;
  role: string;
  avatarColor: string;
  isOnline: boolean;
  lastSeenAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    avatarColor: user.avatarColor,
    isOnline: user.isOnline,
    lastSeenAt: user.lastSeenAt ? user.lastSeenAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function createUserSession(params: {
  userId: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const rawToken = generateRandomToken(32);
  const tokenHash = sha256Hex(rawToken);
  const csrfToken = generateRandomToken(24);
  const expiresAt = new Date(Date.now() + env.sessionTtlDays * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      tokenHash,
      csrfToken,
      userId: params.userId,
      userAgent: params.userAgent?.slice(0, 255),
      ipAddress: params.ipAddress?.slice(0, 64),
      expiresAt,
    },
  });

  return { session, rawToken, csrfToken, expiresAt };
}

export async function registerUser(input: {
  username: string;
  displayName: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const usernameLower = input.username.toLowerCase();
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  const user = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { usernameLower } });
    if (existing) {
      throw new AppError(409, 'USERNAME_TAKEN', 'This username is already taken.');
    }

    const totalUsers = await tx.user.count();
    const role = totalUsers === 0 ? 'HOST_ADMIN' : 'USER';

    return tx.user.create({
      data: {
        username: input.username,
        usernameLower,
        displayName: input.displayName,
        passwordHash,
        role,
        avatarColor: pickAvatarColor(usernameLower),
      },
    });
  });

  const sessionData = await createUserSession({
    userId: user.id,
    userAgent: input.userAgent,
    ipAddress: input.ipAddress,
  });

  return { user: serializeUser(user), ...sessionData };
}

export async function loginUser(input: {
  username: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const usernameLower = input.username.toLowerCase();
  const user = await prisma.user.findUnique({ where: { usernameLower } });

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
  }

  const sessionData = await createUserSession({
    userId: user.id,
    userAgent: input.userAgent,
    ipAddress: input.ipAddress,
  });

  return { user: serializeUser(user), ...sessionData };
}

export async function getAuthMeDetails(userId: string) {
  const membership = await prisma.circleMembership.findFirst({
    where: { userId, status: 'ACTIVE' },
    include: {
      circle: {
        include: {
          conversations: {
            where: { type: 'GROUP' },
            take: 1,
          },
        },
      },
    },
  });

  const pendingRequest = membership
    ? null
    : await prisma.joinRequest.findFirst({
        where: { userId, status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        include: {
          circle: { select: { id: true, name: true } },
        },
      });

  return {
    membership: membership
      ? {
          circleId: membership.circleId,
          circleName: membership.circle.name,
          role: membership.role,
          status: membership.status,
          groupConversationId: membership.circle.conversations[0]?.id ?? null,
        }
      : null,
    pendingRequest: pendingRequest
      ? {
          id: pendingRequest.id,
          circleId: pendingRequest.circleId,
          circleName: pendingRequest.circle.name,
          status: pendingRequest.status,
          createdAt: pendingRequest.createdAt.toISOString(),
        }
      : null,
  };
}

