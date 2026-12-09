import crypto from 'crypto';
import { prisma } from '../../database/prisma';
import {
  disconnectUserSockets,
  emitToCircle,
  emitToUser,
  getSocketIO,
} from '../../socket/hub';
import {
  decryptInviteCode,
  encryptInviteCode,
  generateInviteCode,
  hashInviteCode,
} from '../../utils/crypto';
import { AppError } from '../../utils/errors';

const MAX_CIRCLE_MEMBERS = 15;

const circleApprovalLocks = new Map<string, Promise<unknown>>();

function withCircleLock<T>(circleId: string, fn: () => Promise<T>): Promise<T> {
  const prev = circleApprovalLocks.get(circleId) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  circleApprovalLocks.set(circleId, next);
  return next.finally(() => {
    if (circleApprovalLocks.get(circleId) === next) {
      circleApprovalLocks.delete(circleId);
    }
  });
}

export async function createCircle(params: {
  userId: string;
  name: string;
  description?: string;
}) {
  const existingMembership = await prisma.circleMembership.findFirst({
    where: { userId: params.userId, status: 'ACTIVE' },
  });
  if (existingMembership) {
    throw new AppError(409, 'ALREADY_IN_CIRCLE', 'You are already an active member of a circle.');
  }

  const existingCircle = await prisma.circle.findFirst();
  if (existingCircle) {
    throw new AppError(409, 'CIRCLE_ALREADY_EXISTS', 'A private circle already exists on this host.');
  }

  const circleId = crypto.randomUUID();
  const plainInviteCode = generateInviteCode();
  const inviteCodeHash = hashInviteCode(plainInviteCode);
  const encryptedInvite = encryptInviteCode(plainInviteCode, circleId);

  const result = await prisma.$transaction(async (tx) => {
    const circle = await tx.circle.create({
      data: {
        id: circleId,
        name: params.name,
        description: params.description || null,
        inviteCodeHash,
        inviteCodeCiphertext: encryptedInvite.ciphertext,
        inviteCodeIv: encryptedInvite.iv,
        inviteCodeAuthTag: encryptedInvite.authTag,
        maxMembers: MAX_CIRCLE_MEMBERS,
        createdById: params.userId,
      },
    });

    await tx.circleMembership.create({
      data: {
        circleId: circle.id,
        userId: params.userId,
        role: 'ADMIN',
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    });

    const groupConv = await tx.conversation.create({
      data: {
        circleId: circle.id,
        type: 'GROUP',
        title: `${params.name} Group`,
      },
    });

    await tx.conversationParticipant.create({
      data: {
        conversationId: groupConv.id,
        userId: params.userId,
      },
    });

    return { circle, groupConv };
  });

  // Join any connected sockets of the creator to the new circle and group conversation rooms
  const io = getSocketIO();
  if (io) {
    const sockets = await io.in(`user:${params.userId}`).fetchSockets();
    for (const sock of sockets) {
      sock.join(`circle:${result.circle.id}`);
      sock.join(`conversation:${result.groupConv.id}`);
    }
  }

  return {
    id: result.circle.id,
    name: result.circle.name,
    description: result.circle.description,
    maxMembers: result.circle.maxMembers,
    memberCount: 1,
    remainingSlots: Math.max(0, result.circle.maxMembers - 1),
    groupConversationId: result.groupConv.id,
    inviteCode: plainInviteCode,
    createdAt: result.circle.createdAt.toISOString(),
  };
}

export async function getCurrentCircle(circleId: string, isAdmin: boolean) {
  const circle = await prisma.circle.findUnique({
    where: { id: circleId },
    include: {
      conversations: {
        where: { type: 'GROUP' },
        take: 1,
      },
    },
  });

  if (!circle) {
    throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found.');
  }

  const memberCount = await prisma.circleMembership.count({
    where: { circleId: circle.id, status: 'ACTIVE' },
  });

  const inviteCode = isAdmin
    ? decryptInviteCode({
        ciphertext: circle.inviteCodeCiphertext,
        iv: circle.inviteCodeIv,
        authTag: circle.inviteCodeAuthTag,
        circleId: circle.id,
      })
    : undefined;

  return {
    id: circle.id,
    name: circle.name,
    description: circle.description,
    maxMembers: circle.maxMembers,
    memberCount,
    remainingSlots: Math.max(0, circle.maxMembers - memberCount),
    groupConversationId: circle.conversations[0]?.id ?? null,
    ...(inviteCode ? { inviteCode } : {}),
    createdAt: circle.createdAt.toISOString(),
  };
}

export async function rotateInviteCode(circleId: string) {
  const plainInviteCode = generateInviteCode();
  const inviteCodeHash = hashInviteCode(plainInviteCode);
  const encryptedInvite = encryptInviteCode(plainInviteCode, circleId);

  await prisma.circle.update({
    where: { id: circleId },
    data: {
      inviteCodeHash,
      inviteCodeCiphertext: encryptedInvite.ciphertext,
      inviteCodeIv: encryptedInvite.iv,
      inviteCodeAuthTag: encryptedInvite.authTag,
    },
  });

  return { inviteCode: plainInviteCode };
}

export async function submitJoinRequest(params: {
  userId: string;
  inviteCode: string;
  note?: string;
}) {
  const activeMembership = await prisma.circleMembership.findFirst({
    where: { userId: params.userId, status: 'ACTIVE' },
  });
  if (activeMembership) {
    throw new AppError(409, 'ALREADY_A_MEMBER', 'You are already an active member of a circle.');
  }

  const codeHash = hashInviteCode(params.inviteCode);
  const circle = await prisma.circle.findUnique({
    where: { inviteCodeHash: codeHash },
  });

  if (!circle) {
    throw new AppError(404, 'INVALID_INVITE_CODE', 'Invalid invitation code.');
  }

  const membership = await prisma.circleMembership.findUnique({
    where: { circleId_userId: { circleId: circle.id, userId: params.userId } },
  });

  if (membership?.status === 'BLOCKED') {
    throw new AppError(403, 'USER_BLOCKED', 'You have been blocked from joining this circle.');
  }

  const activeCount = await prisma.circleMembership.count({
    where: { circleId: circle.id, status: 'ACTIVE' },
  });

  if (activeCount >= circle.maxMembers) {
    throw new AppError(
      409,
      'CIRCLE_FULL',
      `This circle is full (maximum ${circle.maxMembers} members).`
    );
  }

  const existingPending = await prisma.joinRequest.findFirst({
    where: {
      circleId: circle.id,
      userId: params.userId,
      status: 'PENDING',
    },
  });

  if (existingPending) {
    throw new AppError(
      409,
      'REQUEST_ALREADY_PENDING',
      'Your join request is already pending admin approval.'
    );
  }

  const request = await prisma.joinRequest.create({
    data: {
      circleId: circle.id,
      userId: params.userId,
      status: 'PENDING',
      note: params.note || null,
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarColor: true,
        },
      },
    },
  });

  const payload = {
    id: request.id,
    circleId: request.circleId,
    userId: request.userId,
    username: request.user.username,
    displayName: request.user.displayName,
    avatarColor: request.user.avatarColor,
    status: request.status,
    note: request.note,
    createdAt: request.createdAt.toISOString(),
    reviewedAt: null,
  };

  // Notify circle admins in real time
  const admins = await prisma.circleMembership.findMany({
    where: { circleId: circle.id, role: 'ADMIN', status: 'ACTIVE' },
    select: { userId: true },
  });
  for (const admin of admins) {
    emitToUser(admin.userId, 'circle:request_created', { request: payload });
  }

  return payload;
}

export async function listJoinRequests(circleId: string) {
  const requests = await prisma.joinRequest.findMany({
    where: { circleId },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: {
      user: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarColor: true,
        },
      },
    },
  });

  return requests.map((r) => ({
    id: r.id,
    circleId: r.circleId,
    userId: r.userId,
    username: r.user.username,
    displayName: r.user.displayName,
    avatarColor: r.user.avatarColor,
    status: r.status,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
  }));
}

export async function approveJoinRequest(params: {
  circleId: string;
  requestId: string;
  reviewerId: string;
}) {
  const result = await withCircleLock(params.circleId, () =>
    prisma.$transaction(async (tx) => {
    const joinRequest = await tx.joinRequest.findFirst({
      where: { id: params.requestId, circleId: params.circleId },
    });

    if (!joinRequest) {
      throw new AppError(404, 'REQUEST_NOT_FOUND', 'Join request not found.');
    }

    if (joinRequest.status !== 'PENDING') {
      throw new AppError(409, 'REQUEST_ALREADY_REVIEWED', 'This join request has already been processed.');
    }

    const circle = await tx.circle.findUnique({ where: { id: params.circleId } });
    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found.');
    }

    const existingMembership = await tx.circleMembership.findUnique({
      where: { circleId_userId: { circleId: params.circleId, userId: joinRequest.userId } },
    });

    if (existingMembership?.status === 'BLOCKED') {
      throw new AppError(403, 'USER_BLOCKED', 'This user is blocked from this circle.');
    }

    const activeCount = await tx.circleMembership.count({
      where: { circleId: params.circleId, status: 'ACTIVE' },
    });

    if (activeCount >= circle.maxMembers) {
      throw new AppError(
        409,
        'CIRCLE_FULL',
        `Cannot approve: circle already has the maximum ${circle.maxMembers} active members.`
      );
    }

    const updatedRequest = await tx.joinRequest.update({
      where: { id: joinRequest.id },
      data: {
        status: 'APPROVED',
        reviewedById: params.reviewerId,
        reviewedAt: new Date(),
      },
    });

    await tx.circleMembership.upsert({
      where: { circleId_userId: { circleId: params.circleId, userId: joinRequest.userId } },
      update: {
        status: 'ACTIVE',
        role: 'MEMBER',
        joinedAt: new Date(),
      },
      create: {
        circleId: params.circleId,
        userId: joinRequest.userId,
        role: 'MEMBER',
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    });

    const groupConv = await tx.conversation.findFirst({
      where: { circleId: params.circleId, type: 'GROUP' },
    });

    if (groupConv) {
      await tx.conversationParticipant.upsert({
        where: {
          conversationId_userId: {
            conversationId: groupConv.id,
            userId: joinRequest.userId,
          },
        },
        update: {},
        create: {
          conversationId: groupConv.id,
          userId: joinRequest.userId,
        },
      });
    }

      return { updatedRequest, groupConvId: groupConv?.id ?? null };
    })
  );

  // Subscribe the newly approved user's connected sockets to circle & group rooms
  const io = getSocketIO();
  if (io) {
    const sockets = await io.in(`user:${result.updatedRequest.userId}`).fetchSockets();
    for (const sock of sockets) {
      sock.join(`circle:${params.circleId}`);
      if (result.groupConvId) {
        sock.join(`conversation:${result.groupConvId}`);
      }
    }
  }

  emitToUser(result.updatedRequest.userId, 'circle:membership_updated', {
    status: 'ACTIVE',
    circleId: params.circleId,
    groupConversationId: result.groupConvId,
  });

  emitToCircle(params.circleId, 'circle:member_joined', {
    userId: result.updatedRequest.userId,
    circleId: params.circleId,
  });

  return { ok: true, status: 'APPROVED' };
}

export async function rejectJoinRequest(params: {
  circleId: string;
  requestId: string;
  reviewerId: string;
}) {
  const joinRequest = await prisma.joinRequest.findFirst({
    where: { id: params.requestId, circleId: params.circleId },
  });

  if (!joinRequest) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Join request not found.');
  }
  if (joinRequest.status !== 'PENDING') {
    throw new AppError(409, 'REQUEST_ALREADY_REVIEWED', 'This join request has already been processed.');
  }

  await prisma.joinRequest.update({
    where: { id: joinRequest.id },
    data: {
      status: 'REJECTED',
      reviewedById: params.reviewerId,
      reviewedAt: new Date(),
    },
  });

  emitToUser(joinRequest.userId, 'circle:membership_updated', {
    status: 'REJECTED',
    circleId: params.circleId,
  });

  return { ok: true, status: 'REJECTED' };
}

export async function removeOrBlockMember(params: {
  circleId: string;
  targetUserId: string;
  actorUserId: string;
  nextStatus: 'REMOVED' | 'BLOCKED';
}) {
  if (params.targetUserId === params.actorUserId) {
    throw new AppError(400, 'CANNOT_MODIFY_SELF', 'You cannot remove or block yourself.');
  }

  const membership = await prisma.circleMembership.findUnique({
    where: { circleId_userId: { circleId: params.circleId, userId: params.targetUserId } },
  });

  if (!membership) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this circle.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.circleMembership.update({
      where: { id: membership.id },
      data: { status: params.nextStatus },
    });

    if (params.nextStatus === 'BLOCKED') {
      await tx.joinRequest.updateMany({
        where: { circleId: params.circleId, userId: params.targetUserId, status: 'PENDING' },
        data: { status: 'REJECTED', reviewedById: params.actorUserId, reviewedAt: new Date() },
      });
    }

    const circleConvs = await tx.conversation.findMany({
      where: { circleId: params.circleId },
      select: { id: true },
    });
    const convIds = circleConvs.map((c) => c.id);

    if (convIds.length > 0) {
      await tx.conversationParticipant.deleteMany({
        where: {
          userId: params.targetUserId,
          conversationId: { in: convIds },
        },
      });
    }

    await tx.session.deleteMany({
      where: { userId: params.targetUserId },
    });
  });

  emitToUser(params.targetUserId, 'circle:membership_updated', {
    status: params.nextStatus,
    circleId: params.circleId,
  });
  await disconnectUserSockets(params.targetUserId);

  emitToCircle(params.circleId, 'circle:member_removed', {
    userId: params.targetUserId,
    status: params.nextStatus,
  });

  return { ok: true, status: params.nextStatus };
}

