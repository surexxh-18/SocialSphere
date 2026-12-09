import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { AppError } from './errors';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export function getUploadDir(): string {
  const dir = path.resolve(__dirname, '../../uploads/photos');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function detectImageMimeFromSignature(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // GIF: GIF87a or GIF89a
  const header6 = buffer.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return 'image/gif';
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return 'image/webp';
  }

  return null;
}

export function saveValidatedPhoto(params: {
  buffer: Buffer;
  claimedMimeType: string;
  originalName: string;
}): {
  attachmentKey: string;
  attachmentMime: string;
  attachmentSize: number;
  attachmentName: string;
} {
  if (params.buffer.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'Uploaded image file is empty.');
  }
  if (params.buffer.length > MAX_PHOTO_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'Photo size cannot exceed 5 MB.');
  }

  const normalizedClaimed = params.claimedMimeType.toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TO_EXT[normalizedClaimed]) {
    throw new AppError(
      400,
      'INVALID_IMAGE_TYPE',
      'Only JPEG, PNG, WebP, and GIF images are supported.'
    );
  }

  const detectedMime = detectImageMimeFromSignature(params.buffer);
  if (!detectedMime || detectedMime !== normalizedClaimed) {
    throw new AppError(
      400,
      'INVALID_IMAGE_SIGNATURE',
      'File content does not match a valid JPEG, PNG, WebP, or GIF image.'
    );
  }

  const ext = ALLOWED_IMAGE_MIME_TO_EXT[detectedMime];
  const attachmentKey = `${crypto.randomUUID()}.${ext}`;
  const safePath = resolveAttachmentPath(attachmentKey);
  fs.writeFileSync(safePath, params.buffer);

  const sanitizedName = path
    .basename(params.originalName || `photo.${ext}`)
    .replace(/[^\w.\- ]+/g, '_')
    .slice(0, 100);

  return {
    attachmentKey,
    attachmentMime: detectedMime,
    attachmentSize: params.buffer.length,
    attachmentName: sanitizedName || `photo.${ext}`,
  };
}

export function resolveAttachmentPath(attachmentKey: string): string {
  const baseDir = getUploadDir();
  const safeKey = path.basename(attachmentKey);
  if (safeKey !== attachmentKey || !/^[0-9a-f-]+\.(jpg|png|webp|gif)$/i.test(safeKey)) {
    throw new AppError(400, 'INVALID_ATTACHMENT_KEY', 'Invalid attachment identifier.');
  }
  return path.join(baseDir, safeKey);
}

export function deleteAttachmentFile(attachmentKey: string | null | undefined): void {
  if (!attachmentKey) return;
  try {
    const filePath = resolveAttachmentPath(attachmentKey);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors for missing files
  }
}

