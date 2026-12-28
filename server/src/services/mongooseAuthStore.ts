import mongoose from 'mongoose';
import type { AccountStatus, Role } from '@office-pulse/shared';
import { AuditLogModel, type AuditLogDoc } from '../models/AuditLog.js';
import { InviteModel, type InviteDoc } from '../models/Invite.js';
import { RefreshTokenModel, type RefreshTokenDoc } from '../models/RefreshToken.js';
import { UserModel, type UserDoc } from '../models/User.js';
import { sanitizeAuditMetadata } from '../security/crypto.js';
import {
  buildAuditReadScope,
  buildUserReadScope,
  type QueryActor,
} from '../security/queryScopes.js';
import type {
  AuditLogRecord,
  AuthStore,
  CreateAuditInput,
  CreateUserInput,
  InviteRecord,
  RefreshTokenRecord,
  UserRecord,
} from './authStore.js';

const USER_WITH_SECRETS =
  '+passwordHash +emailVerificationTokenHash +emailVerificationExpiresAt +passwordResetTokenHash +passwordResetExpiresAt +twoFactorSecretEncrypted +twoFactorPendingSecretEncrypted +twoFactorBackupCodeHashes +emailOtpHash +emailOtpExpiresAt +emailOtpAttempts +emailOtpLastSentAt';

function toUserRecord(doc: UserDoc): UserRecord {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash ?? '',
    role: doc.role,
    status: doc.status,
    department: doc.department ?? null,
    joinRequestReason: doc.joinRequestReason ?? null,
    emailVerified: Boolean(doc.emailVerified),
    emailVerificationTokenHash: doc.emailVerificationTokenHash ?? null,
    emailVerificationExpiresAt: doc.emailVerificationExpiresAt ?? null,
    passwordResetTokenHash: doc.passwordResetTokenHash ?? null,
    passwordResetExpiresAt: doc.passwordResetExpiresAt ?? null,
    failedLoginAttempts: doc.failedLoginAttempts ?? 0,
    lockedUntil: doc.lockedUntil ?? null,
    twoFactorEnabled: Boolean(doc.twoFactorEnabled),
    twoFactorSecretEncrypted: doc.twoFactorSecretEncrypted ?? null,
    twoFactorPendingSecretEncrypted: doc.twoFactorPendingSecretEncrypted ?? null,
    twoFactorBackupCodeHashes: doc.twoFactorBackupCodeHashes ?? [],
    emailOtpHash: doc.emailOtpHash ?? null,
    emailOtpExpiresAt: doc.emailOtpExpiresAt ?? null,
    emailOtpAttempts: doc.emailOtpAttempts ?? 0,
    emailOtpLastSentAt: doc.emailOtpLastSentAt ?? null,
    reportingManagerId: doc.reportingManagerId ? doc.reportingManagerId.toString() : null,
    approvedBy: doc.approvedBy ? doc.approvedBy.toString() : null,
    approvedAt: doc.approvedAt ?? null,
    approvalNote: doc.approvalNote ?? null,
    lastLoginAt: doc.lastLoginAt ?? null,
    createdBy: doc.createdBy ? doc.createdBy.toString() : null,
    isDeleted: Boolean(doc.isDeleted),
    deletedAt: doc.deletedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toRefreshRecord(doc: RefreshTokenDoc): RefreshTokenRecord {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    familyId: doc.familyId,
    jti: doc.jti,
    tokenHash: doc.tokenHash,
    expiresAt: doc.expiresAt,
    revokedAt: doc.revokedAt ?? null,
    replacedByJti: doc.replacedByJti ?? null,
    createdAt: doc.createdAt,
  };
}

function toInviteRecord(doc: InviteDoc): InviteRecord {
  return {
    id: doc._id.toString(),
    codeHash: doc.codeHash,
    codePreview: doc.codePreview,
    email: doc.email ?? null,
    department: doc.department ?? null,
    role: 'employee',
    maxUses: doc.maxUses,
    usedCount: doc.usedCount,
    expiresAt: doc.expiresAt,
    revokedAt: doc.revokedAt ?? null,
    createdBy: doc.createdBy ? doc.createdBy.toString() : null,
    isDeleted: Boolean(doc.isDeleted),
    createdAt: doc.createdAt,
  };
}

function toAuditRecord(doc: AuditLogDoc): AuditLogRecord {
  return {
    id: doc._id.toString(),
    actorId: doc.actorId ? doc.actorId.toString() : null,
    actorRole: doc.actorRole,
    action: doc.action,
    targetType: doc.targetType,
    targetId: doc.targetId ?? null,
    metadata: (doc.metadata ?? {}) as Record<string, unknown>,
    ip: doc.ip ?? null,
    userAgent: doc.userAgent ?? null,
    requestId: doc.requestId ?? null,
    createdAt: doc.createdAt,
  };
}

function toObjectId(id: string | null | undefined): mongoose.Types.ObjectId | null {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return new mongoose.Types.ObjectId(id);
}

export class MongooseAuthStore implements AuthStore {
  async findUserById(id: string): Promise<UserRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await UserModel.findOne({ _id: id, isDeleted: false }).select(USER_WITH_SECRETS);
    return doc ? toUserRecord(doc) : null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({
      email: email.trim().toLowerCase(),
      isDeleted: false,
    }).select(USER_WITH_SECRETS);
    return doc ? toUserRecord(doc) : null;
  }

  async findUserByVerificationTokenHash(tokenHash: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({
      emailVerificationTokenHash: tokenHash,
      isDeleted: false,
    }).select(USER_WITH_SECRETS);
    return doc ? toUserRecord(doc) : null;
  }

  async findUserByResetTokenHash(tokenHash: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({
      passwordResetTokenHash: tokenHash,
      isDeleted: false,
    }).select(USER_WITH_SECRETS);
    return doc ? toUserRecord(doc) : null;
  }

  async createUser(input: CreateUserInput): Promise<UserRecord> {
    const doc = await UserModel.create({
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
      reportingManagerId: toObjectId(input.reportingManagerId),
      createdBy: toObjectId(input.createdBy),
    });
    return toUserRecord(doc);
  }

  async updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const {
      id: _id,
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      reportingManagerId,
      approvedBy,
      createdBy,
      ...rest
    } = patch;

    const updateDoc: Record<string, unknown> = { ...rest };
    if (reportingManagerId !== undefined) {
      updateDoc.reportingManagerId = toObjectId(reportingManagerId);
    }
    if (approvedBy !== undefined) {
      updateDoc.approvedBy = toObjectId(approvedBy);
    }
    if (createdBy !== undefined) {
      updateDoc.createdBy = toObjectId(createdBy);
    }

    const doc = await UserModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: updateDoc },
      { new: true },
    ).select(USER_WITH_SECRETS);
    return doc ? toUserRecord(doc) : null;
  }

  async listUsersScoped(
    actor: QueryActor,
    filter?: { status?: AccountStatus; role?: Role },
  ): Promise<UserRecord[]> {
    const scope = buildUserReadScope(actor);
    const query: Record<string, unknown> = { ...scope };
    if (filter?.status) query.status = filter.status;
    if (filter?.role) query.role = filter.role;

    const docs = await UserModel.find(query).sort({ createdAt: -1 }).limit(200);
    return docs.map(toUserRecord);
  }

  async createRefreshToken(
    input: Omit<RefreshTokenRecord, 'id' | 'createdAt'>,
  ): Promise<RefreshTokenRecord> {
    const doc = await RefreshTokenModel.create({
      userId: toObjectId(input.userId),
      familyId: input.familyId,
      jti: input.jti,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: input.revokedAt,
      replacedByJti: input.replacedByJti,
    });
    return toRefreshRecord(doc);
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const doc = await RefreshTokenModel.findOne({ tokenHash });
    return doc ? toRefreshRecord(doc) : null;
  }

  async revokeRefreshToken(id: string, replacedByJti?: string | null): Promise<void> {
    if (!mongoose.isValidObjectId(id)) return;
    await RefreshTokenModel.updateOne(
      { _id: id },
      { $set: { revokedAt: new Date(), replacedByJti: replacedByJti ?? null } },
    );
  }

  async revokeRefreshFamily(familyId: string): Promise<void> {
    await RefreshTokenModel.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    if (!mongoose.isValidObjectId(userId)) return;
    await RefreshTokenModel.updateMany(
      { userId: new mongoose.Types.ObjectId(userId), revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  async createInvite(
    input: Omit<InviteRecord, 'id' | 'usedCount' | 'revokedAt' | 'isDeleted' | 'createdAt'>,
  ): Promise<InviteRecord> {
    const doc = await InviteModel.create({
      codeHash: input.codeHash,
      codePreview: input.codePreview,
      email: input.email ? input.email.trim().toLowerCase() : null,
      department: input.department ?? null,
      role: 'employee',
      maxUses: input.maxUses,
      expiresAt: input.expiresAt,
      createdBy: toObjectId(input.createdBy),
    });
    return toInviteRecord(doc);
  }

  async consumeValidInvite(
    codeHash: string,
    email: string,
    now: Date,
  ): Promise<InviteRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const doc = await InviteModel.findOneAndUpdate(
      {
        codeHash,
        isDeleted: false,
        revokedAt: null,
        expiresAt: { $gt: now },
        $and: [
          { $or: [{ email: null }, { email: normalizedEmail }] },
          { $expr: { $lt: ['$usedCount', '$maxUses'] } },
        ],
      },
      { $inc: { usedCount: 1 } },
      { new: true },
    );
    return doc ? toInviteRecord(doc) : null;
  }

  async listInvites(): Promise<InviteRecord[]> {
    const docs = await InviteModel.find({ isDeleted: false }).sort({ createdAt: -1 }).limit(100);
    return docs.map(toInviteRecord);
  }

  async revokeInvite(id: string): Promise<InviteRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await InviteModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: { revokedAt: new Date() } },
      { new: true },
    );
    return doc ? toInviteRecord(doc) : null;
  }

  async createAuditLog(input: CreateAuditInput): Promise<AuditLogRecord> {
    const doc = await AuditLogModel.create({
      actorId: toObjectId(input.actorId),
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      metadata: sanitizeAuditMetadata(input.metadata),
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      requestId: input.requestId ?? null,
      createdBy: toObjectId(input.actorId),
    });
    return toAuditRecord(doc);
  }

  async listAuditLogsScoped(actor: QueryActor, limit = 100): Promise<AuditLogRecord[]> {
    const scope = buildAuditReadScope(actor);
    if (!scope) {
      return [];
    }
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const docs = await AuditLogModel.find(scope).sort({ createdAt: -1 }).limit(safeLimit);
    return docs.map(toAuditRecord);
  }
}
