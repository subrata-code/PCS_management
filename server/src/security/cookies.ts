import type { Response } from 'express';
import type { AppConfig } from '../config/env.js';
import { generateOpaqueToken } from './crypto.js';

export const REFRESH_COOKIE_NAME = 'op_refresh';
export const CSRF_COOKIE_NAME = 'op_csrf';

export function issueCsrfToken(): string {
  return generateOpaqueToken(24);
}

export function setAuthCookies(
  res: Response,
  params: { refreshToken: string; csrfToken: string; config: AppConfig },
): void {
  const maxAgeMs = params.config.jwtRefreshExpiresInSeconds * 1000;

  res.cookie(REFRESH_COOKIE_NAME, params.refreshToken, {
    httpOnly: true,
    secure: params.config.cookieSecure,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: maxAgeMs,
  });

  res.cookie(CSRF_COOKIE_NAME, params.csrfToken, {
    httpOnly: false,
    secure: params.config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  });
}

export function clearAuthCookies(res: Response, config: AppConfig): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/api/auth',
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
  });
}
