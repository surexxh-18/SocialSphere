import crypto from 'crypto';
import { env } from '../config/env';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRandomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

export function generateInviteCode(): string {
  const bytes = crypto.randomBytes(10);
  let chars = '';
  for (let i = 0; i < 10; i++) {
    chars += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

export function hashInviteCode(rawCode: string): string {
  const normalized = normalizeInviteCode(rawCode);
  return crypto
    .createHmac('sha256', env.hmacSecret)
    .update(normalized, 'utf8')
    .digest('hex');
}

function deriveKey(salt: string, info: string): Buffer {
  const derived = crypto.hkdfSync(
    'sha256',
    env.messageEncryptionKey,
    Buffer.from(salt, 'utf8'),
    Buffer.from(info, 'utf8'),
    32
  );
  return Buffer.from(derived);
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion: number;
}

export function encryptMessageContent(params: {
  plaintext: string;
  messageId: string;
  conversationId: string;
  senderId: string;
  circleId: string;
}): EncryptedPayload {
  const key = deriveKey(params.circleId, 'circleconnect-message-v1');
  const iv = crypto.randomBytes(12);
  const aad = Buffer.from(
    `${params.messageId}|${params.conversationId}|${params.senderId}|${params.circleId}`,
    'utf8'
  );

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad);

  const encrypted = Buffer.concat([
    cipher.update(params.plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyVersion: 1,
  };
}

export function decryptMessageContent(params: {
  ciphertext: string;
  iv: string;
  authTag: string;
  messageId: string;
  conversationId: string;
  senderId: string;
  circleId: string;
}): string {
  const key = deriveKey(params.circleId, 'circleconnect-message-v1');
  const iv = Buffer.from(params.iv, 'base64');
  const authTag = Buffer.from(params.authTag, 'base64');
  const ciphertext = Buffer.from(params.ciphertext, 'base64');
  const aad = Buffer.from(
    `${params.messageId}|${params.conversationId}|${params.senderId}|${params.circleId}`,
    'utf8'
  );

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function encryptInviteCode(code: string, circleId: string): Omit<EncryptedPayload, 'keyVersion'> {
  const key = deriveKey(circleId, 'circleconnect-invite-v1');
  const iv = crypto.randomBytes(12);
  const aad = Buffer.from(`invite|${circleId}`, 'utf8');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad);
  const encrypted = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptInviteCode(params: {
  ciphertext: string;
  iv: string;
  authTag: string;
  circleId: string;
}): string {
  const key = deriveKey(params.circleId, 'circleconnect-invite-v1');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(params.iv, 'base64')
  );
  decipher.setAAD(Buffer.from(`invite|${params.circleId}`, 'utf8'));
  decipher.setAuthTag(Buffer.from(params.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(params.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

