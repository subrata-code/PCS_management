import type { AuthUserDto, InviteSummaryDto, AuditLogDto } from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import type { AuditLogRecord, InviteRecord, UserRecord } from './authStore.js';

export interface NotificationSink {
  sendVerificationEmail(params: { email: string; name: string; token: string }): Promise<void> | void;
  sendPasswordResetEmail(params: { email: string; name: string; token: string }): Promise<void> | void;
  sendLoginOtpEmail(params: {
    email: string;
    name: string;
    code: string;
    expiresInMinutes: number;
  }): Promise<boolean | void> | boolean | void;
}

async function sendViaAppsScript(params: {
  config: AppConfig;
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<boolean> {
  if (!params.config.appsScriptEmailUrl) {
    return false;
  }
  try {
    const res = await fetch(params.config.appsScriptEmailUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        secret: params.config.appsScriptEmailSecret,
        to: params.to,
        subject: params.subject,
        text: params.text,
        body: params.text,
        html: params.html ?? params.text.replace(/\n/g, '<br/>'),
        fromName: params.config.emailFromName || params.config.appName,
        replyTo: params.config.emailReplyTo || undefined,
      }),
    });
    if (!res.ok) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          msg: 'Apps Script email dispatch returned non-OK status',
          status: res.status,
        }),
      );
      return false;
    }
    const raw = await res.text();
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          ok?: boolean;
          success?: boolean;
          status?: string;
          error?: string;
        };
        if (
          parsed.ok === false ||
          parsed.success === false ||
          parsed.status === 'error' ||
          Boolean(parsed.error)
        ) {
          console.warn(
            JSON.stringify({
              level: 'warn',
              msg: 'Apps Script email dispatch reported an error',
              error: parsed.error ?? parsed.status ?? 'unknown',
            }),
          );
          return false;
        }
      } catch {
        // Non-JSON 2xx response from Apps Script is treated as accepted.
      }
    }
    return true;
  } catch (err) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        msg: 'Apps Script email dispatch failed',
        error: String(err),
      }),
    );
    return false;
  }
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

async function dispatchEmail(params: {
  config: AppConfig;
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<boolean> {
  if (await sendViaAppsScript(params)) {
    return true;
  }
  return sendViaResend(params);
}

export function createNotificationSink(config: AppConfig): NotificationSink {
  const baseUrl = config.frontendUrl || 'http://localhost:5173';
  return {
    async sendVerificationEmail({ email, name, token }) {
      const link = `${baseUrl}/verify-email?token=${encodeURIComponent(token)}`;
      const sent = await dispatchEmail({
        config,
        to: email,
        subject: `Verify your ${config.appName} email`,
        text: `Hi ${name},\n\nVerify your email address by opening:\n${link}\n\nThis link expires in 24 hours.`,
      });
      if (!sent && config.nodeEnv === 'development') {
        console.log(
          JSON.stringify({
            level: 'info',
            msg: 'Verification email preview (fallback — email not sent)',
            email,
            verifyUrl: link,
          }),
        );
      }
    },
    async sendPasswordResetEmail({ email, name, token }) {
      const link = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
      const sent = await dispatchEmail({
        config,
        to: email,
        subject: `Reset your ${config.appName} password`,
        text: `Hi ${name},\n\nReset your password by opening:\n${link}\n\nThis link expires in 1 hour.`,
      });
      if (!sent && config.nodeEnv === 'development') {
        console.log(
          JSON.stringify({
            level: 'info',
            msg: 'Password reset email preview (fallback — email not sent)',
            email,
            resetUrl: link,
          }),
        );
      }
    },
    async sendLoginOtpEmail({ email, name, code, expiresInMinutes }) {
      const text = `Hi ${name},\n\nYour ${config.appName} sign-in verification code is:\n\n${code}\n\nThis code expires in ${expiresInMinutes} minutes. If you did not try to sign in, ignore this email and change your password.`;
      const html = `<div style="font-family:Arial,sans-serif;max-width:480px;padding:16px;border:1.5px solid #16201F;background:#F7F7F2;color:#16201F;">
        <h2 style="margin:0 0 12px;color:#0F4C4A;">${config.appName} Sign-in Code</h2>
        <p style="margin:0 0 12px;">Hi ${name}, use the 6-digit code below to complete your sign-in:</p>
        <div style="font-size:28px;font-weight:bold;letter-spacing:6px;padding:12px 16px;background:#FFFFFF;border:1.5px solid #16201F;text-align:center;">${code}</div>
        <p style="margin:12px 0 0;font-size:12px;color:#475452;">This code expires in ${expiresInMinutes} minutes. Do not share it with anyone.</p>
      </div>`;
      const sent = await dispatchEmail({
        config,
        to: email,
        subject: `${code} is your ${config.appName} sign-in OTP`,
        text,
        html,
      });
      if (!sent && config.nodeEnv === 'development') {
        console.log(
          JSON.stringify({
            level: 'info',
            msg: 'Login OTP email preview (fallback — email not sent)',
            email,
            otpPreview: code,
          }),
        );
      }
      return sent;
    },
  };
}

export const defaultNotificationSink: NotificationSink = {
  sendVerificationEmail({ email, token }) {
    if (process.env.NODE_ENV === 'development') {
      console.log(
        JSON.stringify({
          level: 'info',
          msg: 'Verification email dispatch (email provider not configured — dev preview)',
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
          msg: 'Password reset email dispatch (email provider not configured — dev preview)',
          email,
          resetTokenPreview: token,
        }),
      );
    }
  },
  sendLoginOtpEmail({ email, code }) {
    if (process.env.NODE_ENV === 'development') {
      console.log(
        JSON.stringify({
          level: 'info',
          msg: 'Login OTP email dispatch (email provider not configured — dev preview)',
          email,
          otpPreview: code,
        }),
      );
    }
    return false;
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
