import type { AuthUserDto, InviteSummaryDto, AuditLogDto } from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import type { AuditLogRecord, InviteRecord, UserRecord } from './authStore.js';

export interface NotificationSink {
  sendVerificationEmail(params: { email: string; name: string; token: string }): Promise<void> | void;
  sendPasswordResetEmail(params: { email: string; name: string; token: string }): Promise<void> | void;
}

async function sendViaResend(params: {
  config: AppConfig;
  to: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  if (!params.config.resendApiKey) {
    return false;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.config.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.config.emailFrom,
        to: [params.to],
        subject: params.subject,
        text: params.text,
      }),
    });
    if (!res.ok) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          msg: 'Resend email dispatch returned non-OK status',
          status: res.status,
        }),
      );
      return false;
    }
    return true;
  } catch (err) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        msg: 'Resend email dispatch failed',
        error: String(err),
      }),
    );
    return false;
  }
}

export function createNotificationSink(config: AppConfig): NotificationSink {
  const baseUrl = config.frontendUrl || 'http://localhost:5173';
  return {
    async sendVerificationEmail({ email, name, token }) {
      const link = `${baseUrl}/verify-email?token=${encodeURIComponent(token)}`;
      const sent = await sendViaResend({
        config,
        to: email,
        subject: `Verify your ${config.appName} email`,
        text: `Hi ${name},\n\nVerify your email address by opening:\n${link}\n\nThis link expires in 24 hours.`,
      });
      if (!sent && config.nodeEnv === 'development') {
        console.log(
          JSON.stringify({
            level: 'info',
            msg: 'Verification email preview (fallback — email not sent via Resend)',
            email,
            verifyUrl: link,
          }),
        );
      }
    },
    async sendPasswordResetEmail({ email, name, token }) {
      const link = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
      const sent = await sendViaResend({
        config,
        to: email,
        subject: `Reset your ${config.appName} password`,
        text: `Hi ${name},\n\nReset your password by opening:\n${link}\n\nThis link expires in 1 hour.`,
      });
      if (!sent && config.nodeEnv === 'development') {
        console.log(
          JSON.stringify({
            level: 'info',
            msg: 'Password reset email preview (fallback — email not sent via Resend)',
            email,
            resetUrl: link,
          }),
        );
      }
    },
  };
}

export const defaultNotificationSink: NotificationSink = {
  sendVerificationEmail({ email, token }) {
    if (process.env.NODE_ENV === 'development') {
      console.log(
        JSON.stringify({
          level: 'info',
          msg: 'Verification email dispatch (SMTP not configured — dev preview)',
          email,
          verifyTokenPreview: token,
        }),
      );
    }
  },
  sendPasswordResetEmail({ email, token }) {
    if (process.env.NODE_ENV === 'development') {
      console.log(
        JSON.stringify({
          level: 'info',
          msg: 'Password reset email dispatch (SMTP not configured — dev preview)',
          email,
          resetTokenPreview: token,
        }),
      );
    }
  },
};

export function toAuthUserDto(user: UserRecord, config: AppConfig): AuthUserDto {
  const twoFactorRequired = config.requireAdminTwoFactor && user.role === 'admin';
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    department: user.department,
    emailVerified: user.emailVerified,
    twoFactorEnabled: user.twoFactorEnabled,
    twoFactorRequired,
    twoFactorSetupRequired: twoFactorRequired && !user.twoFactorEnabled,
    reportingManagerId: user.reportingManagerId,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toInviteSummaryDto(invite: InviteRecord): InviteSummaryDto {
  return {
    id: invite.id,
    codePreview: invite.codePreview,
    email: invite.email,
    department: invite.department,
    role: invite.role,
    maxUses: invite.maxUses,
    usedCount: invite.usedCount,
    expiresAt: invite.expiresAt.toISOString(),
    revokedAt: invite.revokedAt ? invite.revokedAt.toISOString() : null,
    createdAt: invite.createdAt.toISOString(),
  };
}

export function toAuditLogDto(log: AuditLogRecord): AuditLogDto {
  return {
    id: log.id,
    actorId: log.actorId,
    actorRole: log.actorRole,
    action: log.action,
    targetType: log.targetType,
    targetId: log.targetId,
    metadata: log.metadata,
    requestId: log.requestId,
    createdAt: log.createdAt.toISOString(),
  };
}
