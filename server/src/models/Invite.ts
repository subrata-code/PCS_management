import mongoose, { Schema, type Model } from 'mongoose';
import { applyAuditFields, type AuditFields } from './plugins/auditFields.js';

export interface InviteDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  codeHash: string;
  codePreview: string;
  email: string | null;
  department: string | null;
  role: 'employee';
  maxUses: number;
  usedCount: number;
  expiresAt: Date;
  revokedAt: Date | null;
}

const inviteSchema = new Schema<InviteDoc>({
  codeHash: { type: String, required: true, unique: true },
  codePreview: { type: String, required: true },
  email: { type: String, trim: true, lowercase: true, default: null },
  department: { type: String, trim: true, default: null },
  // Public invites strictly grant employee role only — Admin & HR never join via invite.
  role: { type: String, enum: ['employee'], default: 'employee', immutable: true },
  maxUses: { type: Number, required: true, min: 1, max: 100, default: 1 },
  usedCount: { type: Number, required: true, min: 0, default: 0 },
  expiresAt: { type: Date, required: true, index: true },
  revokedAt: { type: Date, default: null },
});

applyAuditFields(inviteSchema);

export const InviteModel: Model<InviteDoc> =
  mongoose.models.Invite ?? mongoose.model<InviteDoc>('Invite', inviteSchema);
