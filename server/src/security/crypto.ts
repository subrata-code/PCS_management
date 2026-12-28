import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 12;
const ENCRYPTION_VERSION = 'v1';

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function generateInviteCode(): string {
  const raw = randomBytes(6).toString('hex').toUpperCase();
  return `OP-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/**
 * Encrypts sensitive fields (2FA secrets, Aadhaar, PAN, bank account numbers)
 * using AES-256-GCM with a random 96-bit IV per value.
 */
export function encryptField(plaintext: string, key: Buffer): string {
  if (key.length !== 32) {
    throw new Error('Encryption key must be 32 bytes');
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTION_VERSION}:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptField(encoded: string, key: Buffer): string {
  if (key.length !== 32) {
    throw new Error('Encryption key must be 32 bytes');
  }
  const parts = encoded.split(':');
  if (parts.length !== 4 || parts[0] !== ENCRYPTION_VERSION) {
    throw new Error('Malformed encrypted field value');
  }
  const [, ivB64, tagB64, ctB64] = parts;
  if (!ivB64 || !tagB64 || !ctB64) {
    throw new Error('Malformed encrypted field segments');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ctB64, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskSensitiveValue(value: string, visibleTail = 4): string {
  const clean = value.replace(/\s+/g, '');
  if (clean.length <= visibleTail) {
    return '•'.repeat(Math.max(clean.length, 4));
  }
  return `${'•'.repeat(Math.max(clean.length - visibleTail, 4))}${clean.slice(-visibleTail)}`;
}

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|authorization|cookie|aadhaar|pan|bank|accountnumber|ifsc|cvv|backupcode/i;

export function sanitizeAuditMetadata(
  input: Record<string, unknown> = {},
): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      output[key] = '[REDACTED]';
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      output[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
      continue;
    }
    output[key] = value;
  }
  return output;
}
