import { createHmac, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeEqualString } from './crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STORAGE_ROOT = path.resolve(__dirname, '../../../uploads/private');

export function sanitizeFileName(raw: string): string {
  const base = path.basename(raw).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'document.bin';
}

export async function savePrivateFile(params: {
  fileName: string;
  buffer: Buffer;
  storageRoot?: string;
}): Promise<{ storageKey: string; sizeBytes: number }> {
  const root = path.resolve(params.storageRoot ?? DEFAULT_STORAGE_ROOT);
  await fs.mkdir(root, { recursive: true });
  const storageKey = `${randomUUID()}-${sanitizeFileName(params.fileName)}`;
  const fullPath = path.resolve(root, storageKey);
  if (!fullPath.startsWith(root + path.sep)) {
    throw new Error('Invalid storage path');
  }
  await fs.writeFile(fullPath, params.buffer);
  return { storageKey, sizeBytes: params.buffer.length };
}

export async function readPrivateFile(params: {
  storageKey: string;
  storageRoot?: string;
}): Promise<Buffer> {
  const root = path.resolve(params.storageRoot ?? DEFAULT_STORAGE_ROOT);
  const safeKey = path.basename(params.storageKey);
  const fullPath = path.resolve(root, safeKey);
  if (!fullPath.startsWith(root + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return fs.readFile(fullPath);
}

/**
 * Signs an expiring HMAC-SHA256 download URL token for private documents.
 */
export function signDocumentDownloadToken(params: {
  documentId: string;
  ttlSeconds?: number;
  secret: string;
  nowMs?: number;
}): { token: string; expiresAt: number } {
  const ttl = params.ttlSeconds ?? 300; // 5 minutes default
  const expiresAt = (params.nowMs ?? Date.now()) + ttl * 1000;
  const payload = `${params.documentId}.${expiresAt}`;
  const sig = createHmac('sha256', params.secret).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

export function verifyDocumentDownloadToken(params: {
  documentId: string;
  token: string;
  secret: string;
  nowMs?: number;
}): boolean {
  const parts = params.token.split('.');
  if (parts.length !== 3) return false;
  const [docId, expStr, sig] = parts;
  if (!docId || !expStr || !sig) return false;
  if (docId !== params.documentId) return false;

  const expiresAt = Number(expStr);
  if (!Number.isFinite(expiresAt) || expiresAt < (params.nowMs ?? Date.now())) {
    return false;
  }

  const expected = createHmac('sha256', params.secret)
    .update(`${docId}.${expStr}`)
    .digest('base64url');
  return safeEqualString(expected, sig);
}
