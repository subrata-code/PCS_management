import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config/env.js';
import {
  decryptField,
  encryptField,
  maskSensitiveValue,
  sanitizeAuditMetadata,
} from './crypto.js';
import { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } from './jwt.js';
import {
  buildAuditReadScope,
  buildLeaveOrTaskReadScope,
  buildSalaryReadScope,
  buildUserReadScope,
} from './queryScopes.js';
import {
  base32Decode,
  base32Encode,
  buildOtpauthUrl,
  generateBackupCodes,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from './totp.js';

describe('security primitives', () => {
  it('encrypts, decrypts, detects tampering, and masks sensitive fields', () => {
    const key = randomBytes(32);
    const aadhaar = '1234 5678 9012';
    const ciphertext = encryptField(aadhaar, key);

    expect(ciphertext).not.toContain('9012');
    expect(ciphertext.startsWith('v1:')).toBe(true);
    expect(decryptField(ciphertext, key)).toBe(aadhaar);

    const tampered = `${ciphertext.slice(0, -2)}AA`;
    expect(() => decryptField(tampered, key)).toThrow();
    expect(maskSensitiveValue(aadhaar, 4)).toBe('••••••••9012');
  });

  it('redacts secrets recursively in audit metadata', () => {
    const sanitized = sanitizeAuditMetadata({
      email: 'a@example.com',
      password: 'plain',
      nested: { accessToken: 'xyz', bankAccountNumber: '123456', safe: 'ok' },
    });
    expect(sanitized).toEqual({
      email: 'a@example.com',
      password: '[REDACTED]',
      nested: { accessToken: '[REDACTED]', bankAccountNumber: '[REDACTED]', safe: 'ok' },
    });
  });

  it('encodes/decodes base32 and verifies RFC 6238 TOTP codes', () => {
    const raw = Buffer.from('OfficePulse2FA!');
    expect(base32Decode(base32Encode(raw)).toString()).toBe('OfficePulse2FA!');

    const secret = generateTotpSecret();
    const now = 1_767_000_000_000;
    const code = generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, code, now + 29_000)).toBe(true);
    expect(verifyTotpCode(secret, code, now + 120_000)).toBe(false);
    expect(verifyTotpCode(secret, '000000', now)).toBe(code === '000000');

    const url = buildOtpauthUrl({ secret, email: 'admin@officepulse.local' });
    expect(url).toContain('otpauth://totp/');
    expect(generateBackupCodes(8)).toHaveLength(8);
  });

  it('separates access and refresh token types strictly', () => {
    const config = loadConfig({ NODE_ENV: 'test' });
    const access = signAccessToken({ id: 'u1', role: 'employee' }, config);
    const refresh = signRefreshToken({ userId: 'u1', familyId: 'f1' }, config);

    expect(verifyAccessToken(access.token, config).sub).toBe('u1');
    expect(verifyRefreshToken(refresh.token, config).familyId).toBe('f1');
    expect(() => verifyAccessToken(refresh.token, config)).toThrow();
    expect(() => verifyRefreshToken(access.token, config)).toThrow();
  });

  it('builds database-level query scopes matching Section 5 rules', () => {
    expect(buildUserReadScope({ id: 'a1', role: 'admin' })).toEqual({ isDeleted: false });
    expect(buildUserReadScope({ id: 'e1', role: 'employee' })).toEqual({
      isDeleted: false,
      $or: [{ _id: 'e1' }, { status: 'active' }],
    });

    expect(buildLeaveOrTaskReadScope({ id: 'm1', role: 'employee' })).toEqual({
      isDeleted: false,
      $or: [{ userId: 'm1' }, { reportingManagerId: 'm1' }],
    });

    // Managers NEVER see team salary — strictly own userId only.
    expect(buildSalaryReadScope({ id: 'm1', role: 'employee' })).toEqual({
      isDeleted: false,
      userId: 'm1',
    });
    expect(buildSalaryReadScope({ id: 'h1', role: 'hr' })).toEqual({ isDeleted: false });

    expect(buildAuditReadScope({ id: 'a1', role: 'admin' })).toEqual({ isDeleted: false });
    expect(buildAuditReadScope({ id: 'h1', role: 'hr' })).toBeNull();
    expect(buildAuditReadScope({ id: 'e1', role: 'employee' })).toBeNull();
  });

  it('rejects weak production configuration', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow();
  });
});
