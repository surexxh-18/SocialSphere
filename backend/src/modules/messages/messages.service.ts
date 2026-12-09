import crypto from 'crypto';
import fs from 'fs';
import { prisma } from '../../database/prisma';
import { emitToConversation } from '../../socket/hub';
import { decryptMessageContent, encryptMessageContent } from '../../utils/crypto';
import { AppError } from '../../utils/errors';
import { deleteAttachmentFile, resolveAttachmentPath } from '../../utils/uploads';

export async function verifyConversationAccess(userId: string, conversationId: string) {
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId },
    },
    include: {
      conversation: true,
    },
  });

  if (!participant) {
    throw new AppError(403, 'CONVERSATION_FORBIDDEN', 'You do not have access to this conversation.');
  }

  const membership = await prisma.circleMembership.findUnique({
    where: {
      circleId_userId: {
        circleId: participant.conversation.circleId,
        userId,
      },
    },
  });

  if (!membership || membership.status !== 'ACTIVE') {
    throw new AppError(403, 'NOT_A_CIRCLE_MEMBER', 'Your circle membership is not active.');
  }

  return {
    conversation: participant.conversation,
    membership,
  };
}

function serializeMessage(
  msg: {
    id: string;
    conversationId: string;
    senderId: string;
    clientMessageId: string | null;
    messageType: string;
    stickerId: string | null;
    ciphertext: string;
    iv: string;
    authTag: string;
    attachmentKey: string | null;
    attachmentMime: string | null;
    attachmentSize: number | null;
    attachmentName: string | null;
    deletedAt: Date | null;
    createdAt: Date;
    sender: {
      username: string;
      displayName: string;
      avatarColor: string;
    };
    receipts: Array<{ userId: string; deliveredAt: Date | null }>;
  },
  circleId: string
) {
  const isDeleted = msg.deletedAt !== null;
  let content = 'This message was deleted';

  if (!isDeleted) {
    content = decryptMessageContent({
      ciphertext: msg.ciphertext,
      iv: msg.iv,
      authTag: msg.authTag,
      messageId: msg.id,
      conversationId: msg.conversationId,
      senderId: msg.senderId,
      circleId,
    });
  }

  const deliveredCount = msg.receipts.filter((r) => r.deliveredAt !== null).length;

  return {
    id: msg.id,
    conversationId: msg.conversationId,
    senderId: msg.senderId,
    senderUsername: msg.sender.username,
    senderDisplayName: msg.sender.displayName,
    senderAvatarColor: msg.sender.avatarColor,
    clientMessageId: msg.clientMessageId,
    messageType: isDeleted ? 'TEXT' : msg.messageType,
    stickerId: isDeleted ? null : msg.stickerId,
    content,
    attachment:
      !isDeleted && msg.attachmentKey && msg.attachmentMime && msg.attachmentSize
        ? {
            url: `/api/messages/${msg.id}/attachment`,
            mimeType: msg.attachmentMime,
            size: msg.attachmentSize,
            name: msg.attachmentName || 'photo',
          }
        : null,
    deliveredCount,
    isDelivered: deliveredCount > 0,
    isDeleted,
    createdAt: msg.createdAt.toISOString(),
  };
}

export async function listUserConversations(userId: string, circleId: string) {
  const conversations = await prisma.conversation.findMany({
    where: {
      circleId,
      participants: {
        some: { userId },
      },
    },
    orderBy: { updatedAt: 'desc' },
    include: {
      participants: {
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarColor: true,
              isOnline: true,
            },
          },
        },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: {
          sender: {
            select: { username: true, displayName: true, avatarColor: true },
          },
          receipts: {
            select: { userId: true, deliveredAt: true },
          },
        },
      },
    },
  });

  return conversations.map((conv) => ({
    id: conv.id,
    circleId: conv.circleId,
    type: conv.type,
    title: conv.title,
    createdAt: conv.createdAt.toISOString(),
    updatedAt: conv.updatedAt.toISOString(),
    participants: conv.participants.map((p) => ({
      userId: p.user.id,
      username: p.user.username,
      displayName: p.user.displayName,
      avatarColor: p.user.avatarColor,
      isOnline: p.user.isOnline,
    })),
    lastMessage: conv.messages[0] ? serializeMessage(conv.messages[0], circleId) : null,
  }));
}

export async function getOrCreateDirectConversation(params: {
  circleId: string;
  userId: string;
  targetUserId: string;
}) {
  if (params.userId === params.targetUserId) {
    throw new AppError(400, 'INVALID_TARGET', 'Cannot start a direct chat with yourself.');
  }

  const targetMembership = await prisma.circleMembership.findUnique({
    where: {
      circleId_userId: { circleId: params.circleId, userId: params.targetUserId },
    },
  });

  if (!targetMembership || targetMembership.status !== 'ACTIVE') {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Target user is not an active member of your circle.');
  }

  const [a, b] = [params.userId, params.targetUserId].sort();
  const directKey = `${a}:${b}`;

  let conv = await prisma.conversation.findUnique({
    where: {
      circleId_directKey: {
        circleId: params.circleId,
        directKey,
      },
    },
  });

  if (!conv) {
    conv = await prisma.$transaction(async (tx) => {
      const created = await tx.conversation.create({
        data: {
          circleId: params.circleId,
          type: 'DIRECT',
          directKey,
        },
      });
      await tx.conversationParticipant.createMany({
        data: [
          { conversationId: created.id, userId: params.userId },
          { conversationId: created.id, userId: params.targetUserId },
        ],
      });
      return created;
    });
  }

  return conv;
}

export async function listConversationMessages(params: {
  conversationId: string;
  userId: string;
  limit?: number;
}) {
  const { conversation } = await verifyConversationAccess(params.userId, params.conversationId);
  const take = Math.min(Math.max(params.limit ?? 100, 1), 200);

  const messages = await prisma.message.findMany({
    where: { conversationId: params.conversationId },
    orderBy: { createdAt: 'desc' },
    take,
    include: {
      sender: {
        select: { username: true, displayName: true, avatarColor: true },
      },
      receipts: {
        select: { userId: true, deliveredAt: true },
      },
    },
  });

  // Mark messages from other senders as delivered for this user
  const now = new Date();
  const toAck = messages.filter(
    (m) =>
      m.senderId !== params.userId &&
      !m.receipts.some((r) => r.userId === params.userId && r.deliveredAt !== null)
  );

  if (toAck.length > 0) {
    for (const m of toAck) {
      await prisma.messageReceipt.upsert({
        where: {
          messageId_userId: { messageId: m.id, userId: params.userId },
        },
        update: { deliveredAt: now },
        create: {
          messageId: m.id,
          userId: params.userId,
          deliveredAt: now,
        },
      });
      m.receipts.push({ userId: params.userId, deliveredAt: now });
      emitToConversation(params.conversationId, 'message:status', {
        messageId: m.id,
        conversationId: params.conversationId,
        userId: params.userId,
        status: 'DELIVERED',
        timestamp: now.toISOString(),
      });
    }
  }

  // Return in chronological order (oldest -> newest)
  return messages.reverse().map((m) => serializeMessage(m, conversation.circleId));
}

export async function createAndPersistMessage(params: {
  conversationId: string;
  senderId: string;
  content: string;
  messageType?: 'TEXT' | 'PHOTO' | 'STICKER';
  stickerId?: string;
  clientMessageId?: string;
  attachment?: {
    attachmentKey: string;
    attachmentMime: string;
    attachmentSize: number;
    attachmentName: string;
  };
}) {
  const { conversation } = await verifyConversationAccess(params.senderId, params.conversationId);

  if (params.clientMessageId) {
    const existing = await prisma.message.findUnique({
      where: {
        senderId_clientMessageId: {
          senderId: params.senderId,
          clientMessageId: params.clientMessageId,
        },
      },
      include: {
        sender: {
          select: { username: true, displayName: true, avatarColor: true },
        },
        receipts: {
          select: { userId: true, deliveredAt: true },
        },
      },
    });
    if (existing) {
      return {
        message: serializeMessage(existing, conversation.circleId),
        deduplicated: true,
      };
    }
  }

  const messageId = crypto.randomUUID();
  const encrypted = encryptMessageContent({
    plaintext: params.content,
    messageId,
    conversationId: params.conversationId,
    senderId: params.senderId,
    circleId: conversation.circleId,
  });

  const saved = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        id: messageId,
        conversationId: params.conversationId,
        senderId: params.senderId,
        clientMessageId: params.clientMessageId || null,
        messageType: params.attachment ? 'PHOTO' : (params.messageType ?? 'TEXT'),
        stickerId: params.stickerId ?? null,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        keyVersion: encrypted.keyVersion,
        attachmentKey: params.attachment?.attachmentKey ?? null,
        attachmentMime: params.attachment?.attachmentMime ?? null,
        attachmentSize: params.attachment?.attachmentSize ?? null,
        attachmentName: params.attachment?.attachmentName ?? null,
      },
      include: {
        sender: {
          select: { username: true, displayName: true, avatarColor: true },
        },
        receipts: {
          select: { userId: true, deliveredAt: true },
        },
      },
    });

    await tx.conversation.update({
      where: { id: params.conversationId },
      data: { updatedAt: new Date() },
    });

    return msg;
  });

  const dto = serializeMessage(saved, conversation.circleId);
  return { message: dto, deduplicated: false };
}

export async function markMessageDelivered(params: {
  messageId: string;
  conversationId: string;
  userId: string;
}) {
  await verifyConversationAccess(params.userId, params.conversationId);
  const msg = await prisma.message.findFirst({
    where: { id: params.messageId, conversationId: params.conversationId },
    select: { id: true, senderId: true },
  });

  if (!msg || msg.senderId === params.userId) {
    return null;
  }

  const now = new Date();
  await prisma.messageReceipt.upsert({
    where: {
      messageId_userId: { messageId: params.messageId, userId: params.userId },
    },
    update: { deliveredAt: now },
    create: {
      messageId: params.messageId,
      userId: params.userId,
      deliveredAt: now,
    },
  });

  return {
    messageId: params.messageId,
    conversationId: params.conversationId,
    userId: params.userId,
    status: 'DELIVERED',
    timestamp: now.toISOString(),
  };
}

export async function getAuthorizedMessageAttachment(params: {
  messageId: string;
  userId: string;
}) {
  const msg = await prisma.message.findUnique({
    where: { id: params.messageId },
  });

  if (!msg || msg.deletedAt || !msg.attachmentKey || !msg.attachmentMime) {
    throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Photo attachment not found.');
  }

  await verifyConversationAccess(params.userId, msg.conversationId);

  const filePath = resolveAttachmentPath(msg.attachmentKey);
  if (!fs.existsSync(filePath)) {
    throw new AppError(404, 'ATTACHMENT_FILE_MISSING', 'Photo file is no longer available.');
  }

  return {
    filePath,
    mimeType: msg.attachmentMime,
    fileName: msg.attachmentName || 'photo',
  };
}

export async function deleteMessage(params: {
  messageId: string;
  actorUserId: string;
}) {
  const msg = await prisma.message.findUnique({
    where: { id: params.messageId },
    include: { conversation: true },
  });

  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found.');
  }

  const { membership } = await verifyConversationAccess(params.actorUserId, msg.conversationId);

  if (msg.senderId !== params.actorUserId && membership.role !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'You can only delete your own messages.');
  }

  if (msg.attachmentKey) {
    deleteAttachmentFile(msg.attachmentKey);
  }

  const deletedAt = new Date();
  await prisma.message.update({
    where: { id: msg.id },
    data: {
      deletedAt,
      deletedById: params.actorUserId,
      messageType: 'TEXT',
      stickerId: null,
      ciphertext: '',
      iv: '',
      authTag: '',
      attachmentKey: null,
      attachmentMime: null,
      attachmentSize: null,
      attachmentName: null,
    },
  });

  const payload = {
    messageId: msg.id,
    conversationId: msg.conversationId,
    deletedById: params.actorUserId,
    deletedAt: deletedAt.toISOString(),
  };
  emitToConversation(msg.conversationId, 'message:deleted', payload);

  return payload;
}

