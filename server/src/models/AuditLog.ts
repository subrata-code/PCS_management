import mongoose, { Schema, type Model } from 'mongoose';
import { ROLES, type Role } from '@office-pulse/shared';
import { applyAuditFields, type AuditFields } from './plugins/auditFields.js';

export interface AuditLogDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId | null;
  actorRole: Role | 'system';
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}

const auditLogSchema = new Schema<AuditLogDoc>({
  actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  actorRole: { type: String, enum: [...ROLES, 'system'], required: true },
  action: { type: String, required: true, index: true },
  targetType: { type: String, required: true },
  targetId: { type: String, default: null, index: true },
  metadata: { type: Schema.Types.Mixed, default: {} },
  ip: { type: String, default: null },
  userAgent: { type: String, default: null },
  requestId: { type: String, default: null },
});

applyAuditFields(auditLogSchema);
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

export const AuditLogModel: Model<AuditLogDoc> =
  mongoose.models.AuditLog ?? mongoose.model<AuditLogDoc>('AuditLog', auditLogSchema);
