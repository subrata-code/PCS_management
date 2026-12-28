import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  typ: 'access';
  jti: string;
}

export interface RefreshTokenPayload {
  sub: string;
  familyId: string;
  typ: 'refresh';
  jti: string;
}

export function signAccessToken(
  user: { id: string; role: Role },
  config: AppConfig,
): { token: string; expiresInSeconds: number; jti: string } {
  const jti = randomUUID();
  const payload: AccessTokenPayload = {
    sub: user.id,
    role: user.role,
    typ: 'access',
    jti,
  };
  const token = jwt.sign(payload, config.jwtAccessSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtAccessExpiresInSeconds,
    issuer: config.appName,
  });
  return { token, expiresInSeconds: config.jwtAccessExpiresInSeconds, jti };
}

export function verifyAccessToken(token: string, config: AppConfig): AccessTokenPayload {
  const decoded = jwt.verify(token, config.jwtAccessSecret, {
    algorithms: ['HS256'],
    issuer: config.appName,
  }) as Partial<AccessTokenPayload>;

  if (decoded.typ !== 'access' || !decoded.sub || !decoded.role || !decoded.jti) {
    throw new Error('Invalid access token claims');
  }
  return decoded as AccessTokenPayload;
}

export function signRefreshToken(
  params: { userId: string; familyId: string },
  config: AppConfig,
): { token: string; jti: string; expiresAt: Date } {
  const jti = randomUUID();
  const payload: RefreshTokenPayload = {
    sub: params.userId,
    familyId: params.familyId,
    typ: 'refresh',
    jti,
  };
  const token = jwt.sign(payload, config.jwtRefreshSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtRefreshExpiresInSeconds,
    issuer: config.appName,
  });
  const expiresAt = new Date(Date.now() + config.jwtRefreshExpiresInSeconds * 1000);
  return { token, jti, expiresAt };
}

export function verifyRefreshToken(token: string, config: AppConfig): RefreshTokenPayload {
  const decoded = jwt.verify(token, config.jwtRefreshSecret, {
    algorithms: ['HS256'],
    issuer: config.appName,
  }) as Partial<RefreshTokenPayload>;

  if (decoded.typ !== 'refresh' || !decoded.sub || !decoded.familyId || !decoded.jti) {
    throw new Error('Invalid refresh token claims');
  }
  return decoded as RefreshTokenPayload;
}
