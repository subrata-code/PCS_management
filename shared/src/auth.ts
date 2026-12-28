import { z } from 'zod';
import { ROLES, type Role } from './constants.js';

export const ACCOUNT_STATUSES = [
  'pending_verification',
  'pending_approval',
  'active',
  'rejected',
  'disabled',
] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  pending_verification: 'Email verification pending',
  pending_approval: 'Pending approval',
  active: 'Active',
  rejected: 'Rejected',
  disabled: 'Disabled',
};

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254);

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[0-9]/, 'Password must include a number');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128),
  totpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit authenticator code')
    .optional(),
  otpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit email OTP code')
    .optional(),
  backupCode: z.string().trim().min(6).max(20).optional(),
  /** Cosmetic gate choice only — NEVER trusted for authorization or role lookup. */
  selectedDoor: z.enum(ROLES).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerEmployeeSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: emailSchema,
  password: passwordSchema,
  department: z.string().trim().max(80).optional(),
  inviteCode: z.string().trim().min(6).max(64).optional(),
});
export type RegisterEmployeeInput = z.infer<typeof registerEmployeeSchema>;

export const registerHrRequestSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: emailSchema,
  password: passwordSchema,
  department: z.string().trim().max(80).optional(),
  reason: z.string().trim().max(300).optional(),
});
export type RegisterHrRequestInput = z.infer<typeof registerHrRequestSchema>;

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'Verification token is invalid').max(256),
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Reset token is invalid').max(256),
  newPassword: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: passwordSchema,
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional(),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(ROLES),
});

export const updateManagerSchema = z.object({
  reportingManagerId: z.string().trim().min(1).nullable(),
});

export const createInviteSchema = z.object({
  email: emailSchema.optional(),
  department: z.string().trim().max(80).optional(),
  maxUses: z.coerce.number().int().min(1).max(100).default(1),
  expiresInDays: z.coerce.number().int().min(1).max(90).default(7),
});
export type CreateInviteInput = z.infer<typeof createInviteSchema>;

export const verifyTwoFactorSetupSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
});

export const disableTwoFactorSchema = z.object({
  password: z.string().min(1, 'Password is required').max(128),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
});

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: AccountStatus;
  department: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  twoFactorRequired: boolean;
  twoFactorSetupRequired: boolean;
  reportingManagerId: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuthSessionResponse {
  user: AuthUserDto;
  accessToken: string;
  expiresInSeconds: number;
  csrfToken: string;
}

export const resendLoginOtpSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128),
});

export interface TwoFactorChallengeResponse {
  requiresTwoFactor: true;
  message: string;
}

export interface EmailOtpChallengeResponse {
  requiresEmailOtp: true;
  maskedEmail: string;
  expiresInSeconds: number;
  deliverySent: boolean;
  message: string;
}

export interface TwoFactorSetupRequiredResponse {
  requiresTwoFactorSetup: true;
  message: string;
}

export interface TwoFactorSetupPayload {
  otpauthUrl: string;
  secretMasked: string;
  manualKey: string;
}

export interface InviteSummaryDto {
  id: string;
  codePreview: string;
  email: string | null;
  department: string | null;
  role: 'employee';
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  actorId: string | null;
  actorRole: Role | 'system';
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  requestId: string | null;
  createdAt: string;
}
