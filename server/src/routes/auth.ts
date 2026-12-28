import { randomInt, randomUUID } from 'node:crypto';
import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import {
  changePasswordSchema,
  disableTwoFactorSchema,
  forgotPasswordSchema,
  loginSchema,
  registerEmployeeSchema,
  registerHrRequestSchema,
  resendLoginOtpSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyTwoFactorSetupSchema,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import {
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  issueCsrfToken,
  setAuthCookies,
} from '../security/cookies.js';
import {
  decryptField,
  encryptField,
  generateOpaqueToken,
  hashPassword,
  maskSensitiveValue,
  safeEqualString,
  sha256Hex,
  verifyPassword,
} from '../security/crypto.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../security/jwt.js';
import {
  buildOtpauthUrl,
  generateBackupCodes,
  generateTotpSecret,
  verifyTotpCode,
} from '../security/totp.js';
import type { AuthStore } from '../services/authStore.js';
import {
  defaultNotificationSink,
  toAuthUserDto,
  type NotificationSink,
} from '../services/authPresenters.js';
import { sendSuccess } from '../utils/respond.js';

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const EMAIL_OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_OTP_MAX_ATTEMPTS = 5;
const EMAIL_OTP_COOLDOWN_MS = 30 * 1000;
const DUMMY_PASSWORD_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

function maskEmailAddress(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, Math.min(local.length - visible.length, 4)))}@${domain}`;
}

function generateSixDigitOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

function auditRequestMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.header('user-agent')?.slice(0, 200) ?? null,
    requestId: req.requestId ?? null,
  };
}

export function createAuthRouter(
  config: AppConfig,
  store: AuthStore,
  notifications: NotificationSink = defaultNotificationSink,
): Router {
  const router = Router();
  const { authenticate, requireCsrf } = createAuthMiddleware(store, config);

  const authLimiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    max: config.authRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => config.nodeEnv === 'test',
    message: {
      success: false,
      error: {
        code: 'AUTH_RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again later.',
      },
    },
  });

  async function issueSession(
    req: Request,
    res: import('express').Response,
    userId: string,
    familyId = randomUUID(),
  ) {
    const user = await store.findUserById(userId);
    if (!user) throw new AppError(401, 'ACCOUNT_NOT_FOUND', 'Account not found');

    const access = signAccessToken({ id: user.id, role: user.role }, config);
    const refresh = signRefreshToken({ userId: user.id, familyId }, config);
    const csrfToken = issueCsrfToken();

    await store.createRefreshToken({
      userId: user.id,
      familyId,
      jti: refresh.jti,
      tokenHash: sha256Hex(refresh.token),
      expiresAt: refresh.expiresAt,
      revokedAt: null,
      replacedByJti: null,
    });

    setAuthCookies(res, { refreshToken: refresh.token, csrfToken, config });
    return {
      user: toAuthUserDto(user, config),
      accessToken: access.token,
      expiresInSeconds: access.expiresInSeconds,
      csrfToken,
    };
  }

  // POST /api/auth/register/employee
  router.post('/register/employee', authLimiter, async (req, res, next) => {
    try {
      const input = registerEmployeeSchema.parse(req.body);
      const existing = await store.findUserByEmail(input.email);
      if (existing) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      let inviteApprovedBy: string | null = null;
      if (input.inviteCode) {
        const invite = await store.consumeValidInvite(
          sha256Hex(input.inviteCode.trim().toUpperCase()),
          input.email,
          new Date(),
        );
        if (!invite) {
          throw new AppError(
            400,
            'INVALID_INVITE',
            'Invite code is invalid, expired, revoked, or already used',
          );
        }
        inviteApprovedBy = invite.createdBy;
      }

      const verifyToken = generateOpaqueToken(32);
      const passwordHash = await hashPassword(input.password);
      const user = await store.createUser({
        name: input.name,
        email: input.email,
        passwordHash,
        role: 'employee',
        status: 'pending_verification',
        department: input.department ?? null,
        emailVerified: false,
        emailVerificationTokenHash: sha256Hex(verifyToken),
        emailVerificationExpiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
        createdBy: inviteApprovedBy,
      });

      if (inviteApprovedBy) {
        await store.updateUser(user.id, {
          approvedBy: inviteApprovedBy,
          approvedAt: new Date(),
          approvalNote: 'Pre-approved via valid employee invite code',
        });
      }

      await notifications.sendVerificationEmail({
        email: user.email,
        name: user.name,
        token: verifyToken,
      });

      await store.createAuditLog({
        actorId: user.id,
        actorRole: 'employee',
        action: inviteApprovedBy ? 'auth.employee_registered_invite' : 'auth.employee_requested',
        targetType: 'User',
        targetId: user.id,
        metadata: { email: user.email, usedInvite: Boolean(inviteApprovedBy) },
        ...auditRequestMeta(req),
      });

      sendSuccess(
        req,
        res,
        {
          message: inviteApprovedBy
            ? 'Registration received. Verify your email to activate your account.'
            : 'Join request received. Verify your email, then wait for HR approval.',
          user: toAuthUserDto(user, config),
          approvalRequired: !inviteApprovedBy,
        },
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/register/hr-request (Admin approves ONLY)
  router.post('/register/hr-request', authLimiter, async (req, res, next) => {
    try {
      const input = registerHrRequestSchema.parse(req.body);
      const existing = await store.findUserByEmail(input.email);
      if (existing) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      const verifyToken = generateOpaqueToken(32);
      const passwordHash = await hashPassword(input.password);
      const user = await store.createUser({
        name: input.name,
        email: input.email,
        passwordHash,
        role: 'hr',
        status: 'pending_verification',
        department: input.department ?? 'Human Resources',
        joinRequestReason: input.reason ?? null,
        emailVerified: false,
        emailVerificationTokenHash: sha256Hex(verifyToken),
        emailVerificationExpiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
      });

      await notifications.sendVerificationEmail({
        email: user.email,
        name: user.name,
        token: verifyToken,
      });

      await store.createAuditLog({
        actorId: user.id,
        actorRole: 'hr',
        action: 'auth.hr_requested',
        targetType: 'User',
        targetId: user.id,
        metadata: { email: user.email },
        ...auditRequestMeta(req),
      });

      sendSuccess(
        req,
        res,
        {
          message: 'HR request submitted. Verify your email, then wait for Admin approval.',
          user: toAuthUserDto(user, config),
          approvalRequired: true,
          approverRole: 'admin',
        },
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/verify-email
  router.post('/verify-email', authLimiter, async (req, res, next) => {
    try {
      const { token } = verifyEmailSchema.parse(req.body);
      const user = await store.findUserByVerificationTokenHash(sha256Hex(token));
      if (
        !user ||
        !user.emailVerificationExpiresAt ||
        user.emailVerificationExpiresAt.getTime() < Date.now()
      ) {
        throw new AppError(
          400,
          'INVALID_VERIFICATION_TOKEN',
          'Verification link is invalid or has expired',
        );
      }

      const preApprovedByInvite = user.role === 'employee' && Boolean(user.approvedBy);
      const nextStatus = preApprovedByInvite ? 'active' : 'pending_approval';

      const updated = await store.updateUser(user.id, {
        emailVerified: true,
        emailVerificationTokenHash: null,
        emailVerificationExpiresAt: null,
        status: nextStatus,
      });

      if (!updated) throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');

      await store.createAuditLog({
        actorId: updated.id,
        actorRole: updated.role,
        action: 'auth.email_verified',
        targetType: 'User',
        targetId: updated.id,
        metadata: { nextStatus },
        ...auditRequestMeta(req),
      });

      sendSuccess(req, res, {
        message:
          nextStatus === 'active'
            ? 'Email verified. Your account is active and ready to sign in.'
            : 'Email verified. Your account is now waiting for approval.',
        user: toAuthUserDto(updated, config),
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/resend-verification
  router.post('/resend-verification', authLimiter, async (req, res, next) => {
    try {
      const { email } = resendVerificationSchema.parse(req.body);
      const user = await store.findUserByEmail(email);
      if (user && !user.emailVerified && user.status === 'pending_verification') {
        const token = generateOpaqueToken(32);
        await store.updateUser(user.id, {
          emailVerificationTokenHash: sha256Hex(token),
          emailVerificationExpiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
        });
        await notifications.sendVerificationEmail({ email: user.email, name: user.name, token });
      }
      sendSuccess(req, res, {
        message: 'If the account needs verification, a fresh link has been sent.',
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/login (door selected in UI is ignored; role comes strictly from DB)
  router.post('/login', authLimiter, async (req, res, next) => {
    try {
      const input = loginSchema.parse(req.body);
      const user = await store.findUserByEmail(input.email);

      if (!user) {
        await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
        await store.createAuditLog({
          actorId: null,
          actorRole: 'system',
          action: 'auth.login_failed',
          targetType: 'User',
          metadata: { email: input.email, reason: 'unknown_user' },
          ...auditRequestMeta(req),
        });
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
        const retryMinutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
        throw new AppError(
          423,
          'ACCOUNT_LOCKED',
          `Account is temporarily locked after repeated failures. Try again in ${retryMinutes} minute(s).`,
        );
      }

      const passwordOk = await verifyPassword(input.password, user.passwordHash);
      if (!passwordOk) {
        const nextAttempts = user.failedLoginAttempts + 1;
        const shouldLock = nextAttempts >= config.authMaxFailedAttempts;
        await store.updateUser(user.id, {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + config.authLockoutMinutes * 60_000)
            : null,
        });

        await store.createAuditLog({
          actorId: user.id,
          actorRole: user.role,
          action: shouldLock ? 'auth.account_locked' : 'auth.login_failed',
          targetType: 'User',
          targetId: user.id,
          metadata: { failedAttempts: nextAttempts },
          ...auditRequestMeta(req),
        });

        if (shouldLock) {
          throw new AppError(
            423,
            'ACCOUNT_LOCKED',
            `Too many failed attempts. Account locked for ${config.authLockoutMinutes} minutes.`,
          );
        }
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      if (user.status === 'pending_verification') {
        throw new AppError(
          403,
          'EMAIL_NOT_VERIFIED',
          'Please verify your email address before signing in.',
        );
      }
      if (user.status === 'pending_approval') {
        throw new AppError(
          403,
          'ACCOUNT_PENDING_APPROVAL',
          user.role === 'hr'
            ? 'Your HR account request is awaiting Admin approval.'
            : 'Your account request is awaiting HR approval.',
        );
      }
      if (user.status === 'rejected' || user.status === 'disabled') {
        throw new AppError(403, 'ACCOUNT_NOT_ACTIVE', `Account is ${user.status}. Contact HR or Admin.`);
      }

      // Email OTP challenge for Admin sign-in when AUTH_REQUIRE_ADMIN_EMAIL_OTP=true
      const emailOtpRequired = config.requireAdminEmailOtp && user.role === 'admin';
      if (emailOtpRequired) {
        if (!input.otpCode) {
          const otp = generateSixDigitOtp();
          const sent = await notifications.sendLoginOtpEmail({
            email: user.email,
            name: user.name,
            code: otp,
            expiresInMinutes: EMAIL_OTP_TTL_MS / 60_000,
          });
          await store.updateUser(user.id, {
            emailOtpHash: sha256Hex(otp),
            emailOtpExpiresAt: new Date(Date.now() + EMAIL_OTP_TTL_MS),
            emailOtpAttempts: 0,
            emailOtpLastSentAt: new Date(),
          });
          await store.createAuditLog({
            actorId: user.id,
            actorRole: user.role,
            action: 'auth.email_otp_sent',
            targetType: 'User',
            targetId: user.id,
            metadata: { deliverySent: Boolean(sent) },
            ...auditRequestMeta(req),
          });
          const maskedEmail = maskEmailAddress(user.email);
          sendSuccess(req, res, {
            requiresEmailOtp: true,
            maskedEmail,
            expiresInSeconds: EMAIL_OTP_TTL_MS / 1000,
            deliverySent: Boolean(sent),
            message: sent
              ? `We sent a 6-digit OTP to ${maskedEmail}. Enter it to sign in.`
              : `Enter the 6-digit OTP for ${maskedEmail}. (Email delivery could not be confirmed; check server logs in development.)`,
          });
          return;
        }

        if (
          !user.emailOtpHash ||
          !user.emailOtpExpiresAt ||
          user.emailOtpExpiresAt.getTime() < Date.now()
        ) {
          throw new AppError(
            401,
            'EMAIL_OTP_EXPIRED',
            'Your OTP has expired. Request a new code to sign in.',
          );
        }

        if (user.emailOtpAttempts >= EMAIL_OTP_MAX_ATTEMPTS) {
          await store.updateUser(user.id, {
            emailOtpHash: null,
            emailOtpExpiresAt: null,
            emailOtpAttempts: 0,
          });
          throw new AppError(
            401,
            'EMAIL_OTP_EXHAUSTED',
            'Too many wrong OTP attempts. Request a new code to sign in.',
          );
        }

        const otpOk = safeEqualString(sha256Hex(input.otpCode), user.emailOtpHash);
        if (!otpOk) {
          const nextOtpAttempts = user.emailOtpAttempts + 1;
          const nextLoginAttempts = user.failedLoginAttempts + 1;
          const shouldLock = nextLoginAttempts >= config.authMaxFailedAttempts;
          await store.updateUser(user.id, {
            emailOtpAttempts: nextOtpAttempts >= EMAIL_OTP_MAX_ATTEMPTS ? 0 : nextOtpAttempts,
            ...(nextOtpAttempts >= EMAIL_OTP_MAX_ATTEMPTS
              ? { emailOtpHash: null, emailOtpExpiresAt: null }
              : {}),
            failedLoginAttempts: shouldLock ? 0 : nextLoginAttempts,
            lockedUntil: shouldLock
              ? new Date(Date.now() + config.authLockoutMinutes * 60_000)
              : null,
          });
          await store.createAuditLog({
            actorId: user.id,
            actorRole: user.role,
            action: shouldLock ? 'auth.account_locked' : 'auth.email_otp_failed',
            targetType: 'User',
            targetId: user.id,
            ...auditRequestMeta(req),
          });
          if (shouldLock) {
            throw new AppError(
              423,
              'ACCOUNT_LOCKED',
              `Too many failed attempts. Account locked for ${config.authLockoutMinutes} minutes.`,
            );
          }
          throw new AppError(401, 'INVALID_EMAIL_OTP', 'Invalid 6-digit OTP code');
        }

        await store.updateUser(user.id, {
          emailOtpHash: null,
          emailOtpExpiresAt: null,
          emailOtpAttempts: 0,
          emailOtpLastSentAt: null,
        });
      }

      // Optional 2FA (mandatory for Admin accounts when AUTH_REQUIRE_ADMIN_2FA=true)
      if (!emailOtpRequired && user.twoFactorEnabled) {
        if (!input.totpCode && !input.backupCode) {
          sendSuccess(req, res, {
            requiresTwoFactor: true,
            message: 'Enter your 6-digit authenticator code or a backup code.',
          });
          return;
        }

        let secondFactorOk = false;
        let usedBackupHash: string | null = null;

        if (input.totpCode && user.twoFactorSecretEncrypted) {
          const secret = decryptField(user.twoFactorSecretEncrypted, config.dataEncryptionKey);
          secondFactorOk = verifyTotpCode(secret, input.totpCode);
        } else if (input.backupCode) {
          const normalizedHash = sha256Hex(input.backupCode.trim().toUpperCase());
          if (user.twoFactorBackupCodeHashes.includes(normalizedHash)) {
            secondFactorOk = true;
            usedBackupHash = normalizedHash;
          }
        }

        if (!secondFactorOk) {
          const nextAttempts = user.failedLoginAttempts + 1;
          const shouldLock = nextAttempts >= config.authMaxFailedAttempts;
          await store.updateUser(user.id, {
            failedLoginAttempts: shouldLock ? 0 : nextAttempts,
            lockedUntil: shouldLock
              ? new Date(Date.now() + config.authLockoutMinutes * 60_000)
              : null,
          });
          await store.createAuditLog({
            actorId: user.id,
            actorRole: user.role,
            action: shouldLock ? 'auth.account_locked' : 'auth.2fa_failed',
            targetType: 'User',
            targetId: user.id,
            ...auditRequestMeta(req),
          });
          throw new AppError(401, 'INVALID_TWO_FACTOR_CODE', 'Invalid verification code');
        }

        if (usedBackupHash) {
          await store.updateUser(user.id, {
            twoFactorBackupCodeHashes: user.twoFactorBackupCodeHashes.filter(
              (h) => h !== usedBackupHash,
            ),
          });
        }
      }

      await store.updateUser(user.id, {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      });

      const session = await issueSession(req, res, user.id);

      await store.createAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.login_succeeded',
        targetType: 'User',
        targetId: user.id,
        metadata: {
          selectedDoor: input.selectedDoor ?? null,
          actualRole: user.role,
          twoFactorUsed: !emailOtpRequired && user.twoFactorEnabled,
          emailOtpUsed: emailOtpRequired,
        },
        ...auditRequestMeta(req),
      });

      sendSuccess(req, res, session);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/resend-login-otp (requires matching password + cooldown)
  router.post('/resend-login-otp', authLimiter, async (req, res, next) => {
    try {
      const input = resendLoginOtpSchema.parse(req.body);
      const user = await store.findUserByEmail(input.email);
      if (!user || user.status !== 'active') {
        await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }
      if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
        throw new AppError(423, 'ACCOUNT_LOCKED', 'Account is temporarily locked.');
      }
      const passwordOk = await verifyPassword(input.password, user.passwordHash);
      if (!passwordOk) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }
      if (!(config.requireAdminEmailOtp && user.role === 'admin')) {
        throw new AppError(400, 'EMAIL_OTP_NOT_REQUIRED', 'Email OTP is not required for this account.');
      }
      if (
        user.emailOtpLastSentAt &&
        Date.now() - user.emailOtpLastSentAt.getTime() < EMAIL_OTP_COOLDOWN_MS
      ) {
        const waitSec = Math.ceil(
          (EMAIL_OTP_COOLDOWN_MS - (Date.now() - user.emailOtpLastSentAt.getTime())) / 1000,
        );
        throw new AppError(
          429,
          'EMAIL_OTP_COOLDOWN',
          `Please wait ${waitSec} second(s) before requesting another OTP.`,
        );
      }
      const otp = generateSixDigitOtp();
      const sent = await notifications.sendLoginOtpEmail({
        email: user.email,
        name: user.name,
        code: otp,
        expiresInMinutes: EMAIL_OTP_TTL_MS / 60_000,
      });
      await store.updateUser(user.id, {
        emailOtpHash: sha256Hex(otp),
        emailOtpExpiresAt: new Date(Date.now() + EMAIL_OTP_TTL_MS),
        emailOtpAttempts: 0,
        emailOtpLastSentAt: new Date(),
      });
      await store.createAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.email_otp_resent',
        targetType: 'User',
        targetId: user.id,
        metadata: { deliverySent: Boolean(sent) },
        ...auditRequestMeta(req),
      });
      const maskedEmail = maskEmailAddress(user.email);
      sendSuccess(req, res, {
        maskedEmail,
        expiresInSeconds: EMAIL_OTP_TTL_MS / 1000,
        deliverySent: Boolean(sent),
        message: sent
          ? `A fresh 6-digit OTP was sent to ${maskedEmail}.`
          : `Fresh OTP generated for ${maskedEmail}. (Email delivery could not be confirmed; check server logs in development.)`,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/refresh (rotating refresh token with reuse detection + CSRF protection)
  router.post('/refresh', requireCsrf, async (req, res, next) => {
    try {
      const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      if (!rawRefresh) {
        throw new AppError(401, 'REFRESH_MISSING', 'Refresh token cookie is missing');
      }

      let decoded;
      try {
        decoded = verifyRefreshToken(rawRefresh, config);
      } catch {
        clearAuthCookies(res, config);
        throw new AppError(401, 'REFRESH_INVALID', 'Refresh token is invalid or expired');
      }

      const tokenHash = sha256Hex(rawRefresh);
      const stored = await store.findRefreshTokenByHash(tokenHash);
      if (!stored) {
        clearAuthCookies(res, config);
        throw new AppError(401, 'REFRESH_INVALID', 'Refresh session not found');
      }

      // Reuse detection: a previously revoked token was replayed!
      if (stored.revokedAt) {
        await store.revokeRefreshFamily(stored.familyId);
        clearAuthCookies(res, config);
        await store.createAuditLog({
          actorId: stored.userId,
          actorRole: 'system',
          action: 'auth.refresh_reuse_detected',
          targetType: 'User',
          targetId: stored.userId,
          metadata: { familyId: stored.familyId },
          ...auditRequestMeta(req),
        });
        throw new AppError(
          401,
          'REFRESH_REUSE_DETECTED',
          'Session invalidated for security. Please sign in again.',
        );
      }

      if (stored.expiresAt.getTime() < Date.now()) {
        await store.revokeRefreshToken(stored.id);
        clearAuthCookies(res, config);
        throw new AppError(401, 'REFRESH_EXPIRED', 'Refresh token has expired');
      }

      const user = await store.findUserById(decoded.sub);
      if (!user || user.isDeleted || user.status !== 'active') {
        await store.revokeRefreshFamily(stored.familyId);
        clearAuthCookies(res, config);
        throw new AppError(401, 'ACCOUNT_NOT_ACTIVE', 'Account is no longer active');
      }

      const nextRefresh = signRefreshToken({ userId: user.id, familyId: stored.familyId }, config);
      await store.revokeRefreshToken(stored.id, nextRefresh.jti);
      await store.createRefreshToken({
        userId: user.id,
        familyId: stored.familyId,
        jti: nextRefresh.jti,
        tokenHash: sha256Hex(nextRefresh.token),
        expiresAt: nextRefresh.expiresAt,
        revokedAt: null,
        replacedByJti: null,
      });

      const access = signAccessToken({ id: user.id, role: user.role }, config);
      const csrfToken = issueCsrfToken();
      setAuthCookies(res, { refreshToken: nextRefresh.token, csrfToken, config });

      sendSuccess(req, res, {
        user: toAuthUserDto(user, config),
        accessToken: access.token,
        expiresInSeconds: access.expiresInSeconds,
        csrfToken,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/logout
  router.post('/logout', requireCsrf, async (req, res, next) => {
    try {
      const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      if (rawRefresh) {
        const stored = await store.findRefreshTokenByHash(sha256Hex(rawRefresh));
        if (stored) {
          await store.revokeRefreshFamily(stored.familyId);
          await store.createAuditLog({
            actorId: stored.userId,
            actorRole: 'system',
            action: 'auth.logout',
            targetType: 'User',
            targetId: stored.userId,
            ...auditRequestMeta(req),
          });
        }
      }
      clearAuthCookies(res, config);
      sendSuccess(req, res, { message: 'Signed out successfully' });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/forgot-password (uniform response — prevents account enumeration)
  router.post('/forgot-password', authLimiter, async (req, res, next) => {
    try {
      const { email } = forgotPasswordSchema.parse(req.body);
      const user = await store.findUserByEmail(email);
      if (user && !user.isDeleted && user.status !== 'rejected') {
        const resetToken = generateOpaqueToken(32);
        await store.updateUser(user.id, {
          passwordResetTokenHash: sha256Hex(resetToken),
          passwordResetExpiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        });
        await notifications.sendPasswordResetEmail({
          email: user.email,
          name: user.name,
          token: resetToken,
        });
        await store.createAuditLog({
          actorId: user.id,
          actorRole: user.role,
          action: 'auth.password_reset_requested',
          targetType: 'User',
          targetId: user.id,
          ...auditRequestMeta(req),
        });
      }

      sendSuccess(req, res, {
        message: 'If an account matches that email, a password reset link has been sent.',
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/reset-password
  router.post('/reset-password', authLimiter, async (req, res, next) => {
    try {
      const input = resetPasswordSchema.parse(req.body);
      const user = await store.findUserByResetTokenHash(sha256Hex(input.token));
      if (
        !user ||
        !user.passwordResetExpiresAt ||
        user.passwordResetExpiresAt.getTime() < Date.now()
      ) {
        throw new AppError(400, 'INVALID_RESET_TOKEN', 'Password reset link is invalid or expired');
      }

      const passwordHash = await hashPassword(input.newPassword);
      await store.updateUser(user.id, {
        passwordHash,
        passwordResetTokenHash: null,
        passwordResetExpiresAt: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      });
      await store.revokeAllUserRefreshTokens(user.id);
      clearAuthCookies(res, config);

      await store.createAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.password_reset_completed',
        targetType: 'User',
        targetId: user.id,
        ...auditRequestMeta(req),
      });

      sendSuccess(req, res, { message: 'Password reset successfully. Please sign in again.' });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/change-password
  router.post('/change-password', authenticate, async (req, res, next) => {
    try {
      const input = changePasswordSchema.parse(req.body);
      const user = req.authUser!;
      const valid = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!valid) {
        throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect');
      }
      const passwordHash = await hashPassword(input.newPassword);
      await store.updateUser(user.id, { passwordHash });
      await store.revokeAllUserRefreshTokens(user.id);
      clearAuthCookies(res, config);

      await store.createAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.password_changed',
        targetType: 'User',
        targetId: user.id,
        ...auditRequestMeta(req),
      });

      sendSuccess(req, res, { message: 'Password updated. Please sign in again.' });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/auth/me
  router.get('/me', authenticate, (req, res) => {
    sendSuccess(req, res, { user: toAuthUserDto(req.authUser!, config) });
  });

  // POST /api/auth/2fa/setup
  router.post('/2fa/setup', authenticate, async (req, res, next) => {
    try {
      const user = req.authUser!;
      const secret = generateTotpSecret();
      const encrypted = encryptField(secret, config.dataEncryptionKey);
      await store.updateUser(user.id, { twoFactorPendingSecretEncrypted: encrypted });

      sendSuccess(req, res, {
        otpauthUrl: buildOtpauthUrl({ secret, email: user.email, issuer: config.appName }),
        secretMasked: maskSensitiveValue(secret, 4),
        manualKey: secret,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/2fa/verify-setup
  router.post('/2fa/verify-setup', authenticate, async (req, res, next) => {
    try {
      const { code } = verifyTwoFactorSetupSchema.parse(req.body);
      const user = req.authUser!;
      if (!user.twoFactorPendingSecretEncrypted) {
        throw new AppError(400, 'TWO_FACTOR_NOT_INITIATED', 'Start 2FA setup first');
      }

      const secret = decryptField(user.twoFactorPendingSecretEncrypted, config.dataEncryptionKey);
      if (!verifyTotpCode(secret, code)) {
        throw new AppError(400, 'INVALID_TWO_FACTOR_CODE', 'Invalid 6-digit authenticator code');
      }

      const backupCodes = generateBackupCodes(8);
      const backupHashes = backupCodes.map((entry) => sha256Hex(entry));

      const updated = await store.updateUser(user.id, {
        twoFactorEnabled: true,
        twoFactorSecretEncrypted: user.twoFactorPendingSecretEncrypted,
        twoFactorPendingSecretEncrypted: null,
        twoFactorBackupCodeHashes: backupHashes,
      });

      await store.createAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.2fa_enabled',
        targetType: 'User',
        targetId: user.id,
        ...auditRequestMeta(req),
      });

      sendSuccess(req, res, {
        message: 'Two-factor authentication enabled. Save your backup codes securely.',
        backupCodes,
        user: toAuthUserDto(updated!, config),
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/auth/2fa/disable
  router.post('/2fa/disable', authenticate, async (req, res, next) => {
    try {
      const user = req.authUser!;
      if (config.requireAdminTwoFactor && user.role === 'admin') {
        throw new AppError(
          403,
          'ADMIN_2FA_REQUIRED',
          'Two-factor authentication is mandatory for Admin accounts and cannot be disabled.',
        );
      }
      const input = disableTwoFactorSchema.parse(req.body);
      const passwordOk = await verifyPassword(input.password, user.passwordHash);
      if (!passwordOk) {
        throw new AppError(401, 'INVALID_PASSWORD', 'Password is incorrect');
      }
      if (!user.twoFactorSecretEncrypted) {
        throw new AppError(400, 'TWO_FACTOR_NOT_ENABLED', 'Two-factor authentication is not enabled');
      }
      const secret = decryptField(user.twoFactorSecretEncrypted, config.dataEncryptionKey);
      if (!verifyTotpCode(secret, input.code)) {
        throw new AppError(401, 'INVALID_TWO_FACTOR_CODE', 'Invalid authenticator code');
      }

      const updated = await store.updateUser(user.id, {
        twoFactorEnabled: false,
        twoFactorSecretEncrypted: null,
        twoFactorPendingSecretEncrypted: null,
        twoFactorBackupCodeHashes: [],
      });

      await store.createAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.2fa_disabled',
        targetType: 'User',
        targetId: user.id,
        ...auditRequestMeta(req),
      });

      sendSuccess(req, res, {
        message: 'Two-factor authentication disabled.',
        user: toAuthUserDto(updated!, config),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
