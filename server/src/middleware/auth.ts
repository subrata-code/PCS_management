import type { NextFunction, Request, Response } from 'express';
import {
  hasAnyPermission,
  hasPermission,
  isSelfApprovalBlocked,
  type Permission,
  type Role,
  type SelfApprovalProtectedAction,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { CSRF_COOKIE_NAME } from '../security/cookies.js';
import { safeEqualString } from '../security/crypto.js';
import { verifyAccessToken } from '../security/jwt.js';
import type { AuthStore, UserRecord } from '../services/authStore.js';
import { AppError } from './errorHandler.js';

declare module 'express-serve-static-core' {
  interface Request {
    authUser?: UserRecord;
  }
}

export function createAuthMiddleware(store: AuthStore, config: AppConfig) {
  async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
      const header = req.header('authorization');
      if (!header || !header.startsWith('Bearer ')) {
        throw new AppError(401, 'AUTH_REQUIRED', 'Authentication token is required');
      }

      const token = header.slice('Bearer '.length).trim();
      if (!token) {
        throw new AppError(401, 'AUTH_REQUIRED', 'Authentication token is required');
      }

      let payload;
      try {
        payload = verifyAccessToken(token, config);
      } catch {
        throw new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired');
      }

      // Always re-read role and status from the database — never trust the browser or stale JWT alone.
      const user = await store.findUserById(payload.sub);
      if (!user || user.isDeleted) {
        throw new AppError(401, 'ACCOUNT_NOT_FOUND', 'Account is no longer active');
      }
      if (user.status !== 'active') {
        throw new AppError(403, 'ACCOUNT_NOT_ACTIVE', `Account status is ${user.status}`);
      }
      if (config.requireAdminTwoFactor && user.role === 'admin' && !user.twoFactorEnabled) {
        // Admin accounts without 2FA may only access 2FA setup/me/logout routes.
        const allowedPath =
          req.originalUrl.startsWith('/api/auth/2fa/') ||
          req.originalUrl.startsWith('/api/auth/me') ||
          req.originalUrl.startsWith('/api/auth/logout');
        if (!allowedPath) {
          throw new AppError(
            403,
            'TWO_FACTOR_SETUP_REQUIRED',
            'Admin accounts must enable two-factor authentication before accessing this resource',
          );
        }
      }

      req.authUser = user;
      next();
    } catch (err) {
      next(err);
    }
  }

  function requirePermission(permission: Permission) {
    return (req: Request, _res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        next(new AppError(401, 'AUTH_REQUIRED', 'Authentication required'));
        return;
      }
      if (!hasPermission(req.authUser.role, permission)) {
        next(
          new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action'),
        );
        return;
      }
      next();
    };
  }

  function requireAnyPermission(permissions: ReadonlyArray<Permission>) {
    return (req: Request, _res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        next(new AppError(401, 'AUTH_REQUIRED', 'Authentication required'));
        return;
      }
      if (!hasAnyPermission(req.authUser.role, permissions)) {
        next(
          new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action'),
        );
        return;
      }
      next();
    };
  }

  function requireRole(...roles: Role[]) {
    return (req: Request, _res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        next(new AppError(401, 'AUTH_REQUIRED', 'Authentication required'));
        return;
      }
      if (!roles.includes(req.authUser.role)) {
        next(new AppError(403, 'FORBIDDEN', 'Role is not permitted to access this resource'));
        return;
      }
      next();
    };
  }

  function requireNotSelf(
    getTargetUserId: (req: Request) => string | undefined,
    action: SelfApprovalProtectedAction,
  ) {
    return (req: Request, _res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        next(new AppError(401, 'AUTH_REQUIRED', 'Authentication required'));
        return;
      }
      const targetUserId = getTargetUserId(req);
      if (targetUserId && isSelfApprovalBlocked(req.authUser.id, targetUserId)) {
        next(
          new AppError(
            403,
            'SELF_APPROVAL_BLOCKED',
            `You cannot approve or modify your own ${action.replace('_', ' ')}`,
          ),
        );
        return;
      }
      next();
    };
  }

  function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
    const origin = req.header('origin');
    if (origin && !config.corsOrigins.includes(origin)) {
      next(new AppError(403, 'CSRF_ORIGIN_DENIED', 'Request origin is not trusted'));
      return;
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
    const headerToken = req.header('x-csrf-token');

    if (!cookieToken || !headerToken || !safeEqualString(cookieToken, headerToken)) {
      next(new AppError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token'));
      return;
    }

    next();
  }

  return {
    authenticate,
    requirePermission,
    requireAnyPermission,
    requireRole,
    requireNotSelf,
    requireCsrf,
  };
}
