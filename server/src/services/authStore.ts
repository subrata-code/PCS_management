import type { AccountStatus, Role } from '@office-pulse/shared';
import type { QueryActor } from '../security/queryScopes.js';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  status: AccountStatus;
  department: string | null;
  joinRequestReason: string | null;
  emailVerified: boolean;
  emailVerificationTokenHash: string | null;
  emailVerificationExpiresAt: Date | null;
  passwordResetTokenHash: string | null;
  passwordResetExpiresAt: Date | null;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  twoFactorEnabled: boolean;
  twoFactorSecretEncrypted: string | null;
  twoFactorPendingSecretEncrypted: string | null;
  twoFactorBackupCodeHashes: string[];
  emailOtpHash: string | null;
  emailOtpExpiresAt: Date | null;
  emailOtpAttempts: number;
  emailOtpLastSentAt: Date | null;
  reportingManagerId: string | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  approvalNote: string | null;
  lastLoginAt: Date | null;
  createdBy: string | null;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  familyId: string;
  jti: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByJti: string | null;
  createdAt: Date;
}

export interface InviteRecord {
  id: string;
  codeHash: string;
  codePreview: string;
  email: string | null;
  department: string | null;
  role: 'employee';
  maxUses: number;
  usedCount: number;
  expiresAt: Date;
  revokedAt: Date | null;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  actorRole: Role | 'system';
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  createdAt: Date;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  status: AccountStatus;
  department?: string | null;
  joinRequestReason?: string | null;
  emailVerified?: boolean;
  emailVerificationTokenHash?: string | null;
  emailVerificationExpiresAt?: Date | null;
  reportingManagerId?: string | null;
  createdBy?: string | null;
}

export interface CreateAuditInput {
  actorId: string | null;
  actorRole: Role | 'system';
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface AuthStore {
  findUserById(id: string): Promise<UserRecord | null>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserByVerificationTokenHash(tokenHash: string): Promise<UserRecord | null>;
  findUserByResetTokenHash(tokenHash: string): Promise<UserRecord | null>;
  createUser(input: CreateUserInput): Promise<UserRecord>;
  updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null>;
  listUsersScoped(
    actor: QueryActor,
    filter?: { status?: AccountStatus; role?: Role },
  ): Promise<UserRecord[]>;

  createRefreshToken(input: Omit<RefreshTokenRecord, 'id' | 'createdAt'>): Promise<RefreshTokenRecord>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshToken(id: string, replacedByJti?: string | null): Promise<void>;
  revokeRefreshFamily(familyId: string): Promise<void>;
  revokeAllUserRefreshTokens(userId: string): Promise<void>;

  createInvite(
    input: Omit<InviteRecord, 'id' | 'usedCount' | 'revokedAt' | 'isDeleted' | 'createdAt'>,
  ): Promise<InviteRecord>;
  consumeValidInvite(codeHash: string, email: string, now: Date): Promise<InviteRecord | null>;
  listInvites(): Promise<InviteRecord[]>;
  revokeInvite(id: string): Promise<InviteRecord | null>;

  createAuditLog(input: CreateAuditInput): Promise<AuditLogRecord>;
  listAuditLogsScoped(actor: QueryActor, limit?: number): Promise<AuditLogRecord[]>;
}
