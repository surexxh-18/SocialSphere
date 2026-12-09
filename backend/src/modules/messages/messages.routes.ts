import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { requireActiveCircleMember, requireAuth, requireCsrf } from '../../middleware/auth';
import { emitToConversation, getSocketIO } from '../../socket/hub';
import { AppError } from '../../utils/errors';
import { deleteAttachmentFile, MAX_PHOTO_BYTES, saveValidatedPhoto } from '../../utils/uploads';
import {
  createDirectConversationSchema,
  photoCaptionSchema,
  sendMessageSchema,
} from './messages.schema';
import {
  createAndPersistMessage,
  deleteMessage,
  getAuthorizedMessageAttachment,
  getOrCreateDirectConversation,
  listConversationMessages,
  listUserConversations,
} from './messages.service';

export const conversationsRouter = Router();
export const messagesRouter = Router();

const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PHOTO_BYTES,
    files: 1,
  },
});

conversationsRouter.use(requireAuth, requireActiveCircleMember);
messagesRouter.use(requireAuth, requireActiveCircleMember);

conversationsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const conversations = await listUserConversations(
      req.auth!.user.id,
      req.circleMembership!.circleId
    );
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post(
  '/direct',
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDirectConversationSchema.parse(req.body);
      const conversation = await getOrCreateDirectConversation({
        circleId: req.circleMembership!.circleId,
        userId: req.auth!.user.id,
        targetUserId: parsed.targetUserId,
      });

      const io = getSocketIO();
      if (io) {
        const [mySockets, targetSockets] = await Promise.all([
          io.in(`user:${req.auth!.user.id}`).fetchSockets(),
          io.in(`user:${parsed.targetUserId}`).fetchSockets(),
        ]);
        for (const s of [...mySockets, ...targetSockets]) {
          s.join(`conversation:${conversation.id}`);
        }
      }

      res.json({ conversationId: conversation.id });
    } catch (err) {
      next(err);
    }
  }
);

conversationsRouter.get(
  '/:conversationId/messages',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 100;
      const messages = await listConversationMessages({
        conversationId: req.params.conversationId,
        userId: req.auth!.user.id,
        limit: Number.isFinite(limit) ? limit : 100,
      });
      res.json({ messages });
    } catch (err) {
      next(err);
    }
  }
);

conversationsRouter.post(
  '/:conversationId/messages',
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = sendMessageSchema.parse(req.body);
      const { message, deduplicated } = await createAndPersistMessage({
        conversationId: req.params.conversationId,
        senderId: req.auth!.user.id,
        content: parsed.messageType === 'STICKER' ? (parsed.content || '[Sticker]') : parsed.content,
        messageType: parsed.messageType,
        stickerId: parsed.stickerId,
        clientMessageId: parsed.clientMessageId,
      });

      if (!deduplicated) {
        emitToConversation(req.params.conversationId, 'message:new', message);
      }

      res.status(201).json({ message });
    } catch (err) {
      next(err);
    }
  }
);

conversationsRouter.post(
  '/:conversationId/photos',
  requireCsrf,
  uploadPhoto.single('photo'),
  async (req: Request, res: Response, next: NextFunction) => {
    let savedKey: string | null = null;
    try {
      if (!req.file) {
        throw new AppError(400, 'NO_FILE', 'Please select an image file to upload.');
      }

      const parsed = photoCaptionSchema.parse(req.body ?? {});
      const saved = saveValidatedPhoto({
        buffer: req.file.buffer,
        claimedMimeType: req.file.mimetype,
        originalName: req.file.originalname,
      });
      savedKey = saved.attachmentKey;

      const { message, deduplicated } = await createAndPersistMessage({
        conversationId: req.params.conversationId,
        senderId: req.auth!.user.id,
        content: parsed.caption || '',
        clientMessageId: parsed.clientMessageId,
        attachment: saved,
      });

      if (deduplicated) {
        deleteAttachmentFile(savedKey);
      } else {
        emitToConversation(req.params.conversationId, 'message:new', message);
      }

      res.status(201).json({ message });
    } catch (err) {
      if (savedKey) {
        deleteAttachmentFile(savedKey);
      }
      next(err);
    }
  }
);

messagesRouter.get(
  '/:messageId/attachment',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = await getAuthorizedMessageAttachment({
        messageId: req.params.messageId,
        userId: req.auth!.user.id,
      });
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.sendFile(file.filePath);
    } catch (err) {
      next(err);
    }
  }
);

messagesRouter.delete(
  '/:messageId',
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await deleteMessage({
        messageId: req.params.messageId,
        actorUserId: req.auth!.user.id,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);
