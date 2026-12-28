import { randomUUID } from 'node:crypto';
import type { AccountStatus, Role } from '@office-pulse/shared';
import { sanitizeAuditMetadata } from '../security/crypto.js';
import { buildAuditReadScope, type QueryActor } from '../security/queryScopes.js';
import type {
  AuditLogRecord,
  AuthStore,
  CreateAuditInput,
  CreateUserInput,
  InviteRecord,
  RefreshTokenRecord,
  UserRecord,
} from '../services/authStore.js';

/**
 * Test-only in-memory AuthStore implementing the exact same scope, soft-delete,
 * atomic invite consumption, and sanitization contracts as MongooseAuthStore.
 */
export class MemoryAuthStore implements AuthStore {
  public readonly users = new Map<string, UserRecord>();
  public readonly refreshTokens = new Map<string, RefreshTokenRecord>();
  public readonly invites = new Map<string, InviteRecord>();
  public readonly auditLogs: AuditLogRecord[] = [];

  async findUserById(id: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user || user.isDeleted) return null;
    return { ...user };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const target = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (!user.isDeleted && user.email === target) return { ...user };
    }
    return null;
  }

  async findUserByVerificationTokenHash(tokenHash: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (!user.isDeleted && user.emailVerificationTokenHash === tokenHash) return { ...user };
    }
    return null;
  }

  async findUserByResetTokenHash(tokenHash: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (!user.isDeleted && user.passwordResetTokenHash === tokenHash) return { ...user };
    }
    return null;
  }

  async createUser(input: CreateUserInput): Promise<UserRecord> {
    const now = new Date();
    const record: UserRecord = {
      id: randomUUID(),
      name: input.name,
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      status: input.status,
      department: input.department ?? null,
      joinRequestReason: input.joinRequestReason ?? null,
      emailVerified: input.emailVerified ?? false,
      emailVerificationTokenHash: input.emailVerificationTokenHash ?? null,
      emailVerificationExpiresAt: input.emailVerificationExpiresAt ?? null,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
      twoFactorEnabled: false,
      twoFactorSecretEncrypted: null,
      twoFactorPendingSecretEncrypted: null,
      twoFactorBackupCodeHashes: [],
      emailOtpHash: null,
      emailOtpExpiresAt: null,
      emailOtpAttempts: 0,
      emailOtpLastSentAt: null,
      reportingManagerId: input.reportingManagerId ?? null,
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      lastLoginAt: null,
      createdBy: input.createdBy ?? null,
      isDeleted: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(record.id, record);
    return { ...record };
  }

  async updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
    const existing = this.users.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated: UserRecord = { ...existing, ...patch, id: existing.id, updatedAt: new Date() };
    this.users.set(id, updated);
    return { ...updated };
  }

  async listUsersScoped(
    actor: QueryActor,
    filter?: { status?: AccountStatus; role?: Role },
  ): Promise<UserRecord[]> {
    const canSeeAll = actor.role === 'admin' || actor.role === 'hr';
    const results: UserRecord[] = [];
    for (const user of this.users.values()) {
      if (user.isDeleted) continue;
      if (!canSeeAll && user.id !== actor.id && user.status !== 'active') continue;
      if (filter?.status && user.status !== filter.status) continue;
      if (filter?.role && user.role !== filter.role) continue;
      results.push({ ...user });
    }
    return results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async createRefreshToken(
    input: Omit<RefreshTokenRecord, 'id' | 'createdAt'>,
  ): Promise<RefreshTokenRecord> {
    const record: RefreshTokenRecord = { ...input, id: randomUUID(), createdAt: new Date() };
    this.refreshTokens.set(record.id, record);
    return { ...record };
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const record of this.refreshTokens.values()) {
      if (record.tokenHash === tokenHash) return { ...record };
    }
    return null;
  }

  async revokeRefreshToken(id: string, replacedByJti?: string | null): Promise<void> {
    const existing = this.refreshTokens.get(id);
    if (!existing) return;
    existing.revokedAt = new Date();
    existing.replacedByJti = replacedByJti ?? null;
  }

  async revokeRefreshFamily(familyId: string): Promise<void> {
    const now = new Date();
    for (const record of this.refreshTokens.values()) {
      if (record.familyId === familyId && !record.revokedAt) {
        record.revokedAt = now;
      }
    }
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    const now = new Date();
    for (const record of this.refreshTokens.values()) {
      if (record.userId === userId && !record.revokedAt) {
        record.revokedAt = now;
      }
    }
  }

  async createInvite(
    input: Omit<InviteRecord, 'id' | 'usedCount' | 'revokedAt' | 'isDeleted' | 'createdAt'>,
  ): Promise<InviteRecord> {
    const record: InviteRecord = {
      ...input,
      id: randomUUID(),
      usedCount: 0,
      revokedAt: null,
      isDeleted: false,
      createdAt: new Date(),
    };
    this.invites.set(record.id, record);
    return { ...record };
  }

  async consumeValidInvite(
    codeHash: string,
    email: string,
    now: Date,
  ): Promise<InviteRecord | null> {
    const normalized = email.trim().toLowerCase();
    for (const invite of this.invites.values()) {
      if (invite.isDeleted || invite.codeHash !== codeHash) continue;
      if (invite.revokedAt || invite.expiresAt.getTime() <= now.getTime()) return null;
      if (invite.email && invite.email !== normalized) return null;
      if (invite.usedCount >= invite.maxUses) return null;
      invite.usedCount += 1;
      return { ...invite };
    }
    return null;
  }

  async listInvites(): Promise<InviteRecord[]> {
    return Array.from(this.invites.values())
      .filter((i) => !i.isDeleted)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((i) => ({ ...i }));
  }

  async revokeInvite(id: string): Promise<InviteRecord | null> {
    const existing = this.invites.get(id);
    if (!existing || existing.isDeleted) return null;
    existing.revokedAt = new Date();
    return { ...existing };
  }

  async createAuditLog(input: CreateAuditInput): Promise<AuditLogRecord> {
    const record: AuditLogRecord = {
      id: randomUUID(),
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      metadata: sanitizeAuditMetadata(input.metadata),
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      requestId: input.requestId ?? null,
      createdAt: new Date(),
    };
    this.auditLogs.push(record);
    return { ...record };
  }

  async listAuditLogsScoped(actor: QueryActor, limit = 100): Promise<AuditLogRecord[]> {
    if (!buildAuditReadScope(actor)) return [];
    return this.auditLogs
      .slice(-Math.min(Math.max(limit, 1), 200))
      .reverse()
      .map((entry) => ({ ...entry }));
  }
}
