import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

function loadOrCreateLocalEnv(): void {
  if (process.env.NODE_ENV === 'test') {
    return;
  }

  const envPath = path.resolve(__dirname, '../../.env');
  if (!fs.existsSync(envPath)) {
    const generatedEncKey = crypto.randomBytes(32).toString('hex');
    const generatedHmac = crypto.randomBytes(32).toString('hex');
    const content = [
      'NODE_ENV=development',
      'PORT=3000',
      'HOST=127.0.0.1',
      'DATABASE_URL="file:./dev.db"',
      `MESSAGE_ENCRYPTION_KEY="${generatedEncKey}"`,
      `HMAC_SECRET="${generatedHmac}"`,
      'SESSION_TTL_DAYS=14',
      'ENABLE_HTTPS=false',
      'HTTPS_CERT_PATH=',
      'HTTPS_KEY_PATH=',
      'HOST_ADMIN_SETUP_SECRET=',
      'SOCKET_IO_ALLOWED_ORIGINS=',
      '',
    ].join('\n');
    fs.writeFileSync(envPath, content, { encoding: 'utf8', mode: 0o600 });
  }

  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadOrCreateLocalEnv();

function requireHexKey(name: string, testFallback: string): Buffer {
  const value = process.env[name] ?? (process.env.NODE_ENV === 'test' ? testFallback : '');
  if (!/^[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(
      `[Config] ${name} must be a 64-character hex string (256-bit key). Check backend/.env.`
    );
  }
  return Buffer.from(value, 'hex');
}

const portNum = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
  throw new Error(`[Config] Invalid PORT: ${process.env.PORT}`);
}

const enableHttps = process.env.ENABLE_HTTPS === 'true';
const httpsCertPath = process.env.HTTPS_CERT_PATH?.trim();
const httpsKeyPath = process.env.HTTPS_KEY_PATH?.trim();
const hostAdminSetupSecret = process.env.HOST_ADMIN_SETUP_SECRET?.trim() || null;
const configuredSocketOrigins = (process.env.SOCKET_IO_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (enableHttps && (!httpsCertPath || !httpsKeyPath)) {
  throw new Error(
    '[Config] ENABLE_HTTPS=true requires HTTPS_CERT_PATH and HTTPS_KEY_PATH to point to a TLS certificate and private key.'
  );
}

if (hostAdminSetupSecret && hostAdminSetupSecret.length < 32) {
  throw new Error('[Config] HOST_ADMIN_SETUP_SECRET must be at least 32 characters long.');
}

function parseSocketOrigin(origin: string): string {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error(`[Config] Invalid origin in SOCKET_IO_ALLOWED_ORIGINS: ${origin}`);
  }
  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(`[Config] Invalid origin in SOCKET_IO_ALLOWED_ORIGINS: ${origin}`);
  }
  return parsed.origin;
}

const localOriginScheme = enableHttps ? 'https' : 'http';
const defaultSocketOrigins = [
  `${localOriginScheme}://localhost:${portNum}`,
  `${localOriginScheme}://127.0.0.1:${portNum}`,
];
if (process.env.NODE_ENV !== 'production' && !enableHttps) {
  defaultSocketOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
}
const socketIoAllowedOrigins = [
  ...new Set(
    (configuredSocketOrigins.length > 0 ? configuredSocketOrigins : defaultSocketOrigins)
      .map(parseSocketOrigin)
  ),
];

export function isLoopbackHost(host: string): boolean {
  return ['localhost', '127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(host.toLowerCase());
}

export function assertSecureTransport(host: string, useHttps: boolean): void {
  if (!useHttps && !isLoopbackHost(host)) {
    throw new Error(
      'Refusing to serve the application over HTTP on a network interface. Configure HTTPS_CERT_PATH and HTTPS_KEY_PATH, set ENABLE_HTTPS=true, or bind HOST to localhost for local development.'
    );
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isTest: process.env.NODE_ENV === 'test',
  isProd: process.env.NODE_ENV === 'production',
  port: portNum,
  host: process.env.HOST ?? '127.0.0.1',
  databaseUrl: process.env.DATABASE_URL ?? 'file:./dev.db',
  messageEncryptionKey: requireHexKey(
    'MESSAGE_ENCRYPTION_KEY',
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  ),
  hmacSecret: requireHexKey(
    'HMAC_SECRET',
    'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210'
  ),
  sessionTtlDays: Math.max(1, Number(process.env.SESSION_TTL_DAYS ?? 14)),
  enableHttps,
  httpsCertPath: httpsCertPath ? path.resolve(httpsCertPath) : null,
  httpsKeyPath: httpsKeyPath ? path.resolve(httpsKeyPath) : null,
  hostAdminSetupSecret,
  socketIoAllowedOrigins,
};

