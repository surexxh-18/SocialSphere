import { z } from 'zod';

export const ALLOWED_STICKER_IDS = [
  'wave',
  'party',
  'heart',
  'laugh',
  'thumbsup',
  'fire',
  'coffee',
  'rocket',
  'cool',
  'clap',
] as const;

export const sendMessageSchema = z
  .object({
    content: z.string().trim().max(4000, 'Message cannot exceed 4000 characters').default(''),
    messageType: z.enum(['TEXT', 'STICKER']).default('TEXT'),
    stickerId: z.enum(ALLOWED_STICKER_IDS).optional(),
    clientMessageId: z.string().trim().min(1).max(64).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.messageType === 'STICKER' && !data.stickerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'stickerId is required for sticker messages',
      });
    }
    if (data.messageType === 'TEXT' && data.content.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Message cannot be empty',
      });
    }
  });

export const photoCaptionSchema = z.object({
  caption: z
    .string()
    .trim()
    .max(1000, 'Caption cannot exceed 1000 characters')
    .optional(),
  clientMessageId: z.string().trim().min(1).max(64).optional(),
});

export const createDirectConversationSchema = z.object({
  targetUserId: z.string().uuid('Invalid target user ID'),
});

export const socketJoinConversationSchema = z.object({
  conversationId: z.string().uuid(),
});

export const socketSendMessageSchema = z
  .object({
    conversationId: z.string().uuid(),
    content: z.string().trim().max(4000, 'Message cannot exceed 4000 characters').default(''),
    messageType: z.enum(['TEXT', 'STICKER']).default('TEXT'),
    stickerId: z.enum(ALLOWED_STICKER_IDS).optional(),
    clientMessageId: z.string().trim().min(1).max(64).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.messageType === 'STICKER' && !data.stickerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'stickerId is required for sticker messages',
      });
    }
    if (data.messageType === 'TEXT' && data.content.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Message cannot be empty',
      });
    }
  });

export const socketAckDeliveredSchema = z.object({
  messageId: z.string().uuid(),
  conversationId: z.string().uuid(),
});

export const socketTypingSchema = z.object({
  conversationId: z.string().uuid(),
});
