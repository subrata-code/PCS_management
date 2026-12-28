import mongoose, { Schema, type Model } from 'mongoose';
import { ACCOUNT_STATUSES, ROLES, type AccountStatus, type Role } from '@office-pulse/shared';
import { applyAuditFields, type AuditFields } from './plugins/auditFields.js';

export interface UserDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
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
  reportingManagerId: mongoose.Types.ObjectId | null;
  approvedBy: mongoose.Types.ObjectId | null;
  approvedAt: Date | null;
  approvalNote: string | null;
  lastLoginAt: Date | null;
}

const userSchema = new Schema<UserDoc>({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true, default: 'employee', index: true },
  status: {
    type: String,
    enum: ACCOUNT_STATUSES,
    required: true,
    default: 'pending_verification',
    index: true,
  },
  department: { type: String, trim: true, default: null },
  joinRequestReason: { type: String, trim: true, default: null },
  emailVerified: { type: Boolean, default: false },
  emailVerificationTokenHash: { type: String, default: null, select: false, index: true },
  emailVerificationExpiresAt: { type: Date, default: null, select: false },
  passwordResetTokenHash: { type: String, default: null, select: false, index: true },
  passwordResetExpiresAt: { type: Date, default: null, select: false },
  failedLoginAttempts: { type: Number, default: 0 },
  lockedUntil: { type: Date, default: null },
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorSecretEncrypted: { type: String, default: null, select: false },
  twoFactorPendingSecretEncrypted: { type: String, default: null, select: false },
  twoFactorBackupCodeHashes: { type: [String], default: [], select: false },
  emailOtpHash: { type: String, default: null, select: false },
  emailOtpExpiresAt: { type: Date, default: null, select: false },
  emailOtpAttempts: { type: Number, default: 0, select: false },
  emailOtpLastSentAt: { type: Date, default: null, select: false },
  reportingManagerId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    index: true,
  },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  approvedAt: { type: Date, default: null },
  approvalNote: { type: String, default: null },
  lastLoginAt: { type: Date, default: null },
});

applyAuditFields(userSchema);
userSchema.index({ role: 1, status: 1, isDeleted: 1 });

export const UserModel: Model<UserDoc> =
  mongoose.models.User ?? mongoose.model<UserDoc>('User', userSchema);
