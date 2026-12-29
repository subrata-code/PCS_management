import mongoose, { Schema, type Model } from 'mongoose';
import { applyAuditFields, type AuditFields } from './plugins/auditFields.js';

export interface PolicyDocumentDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  title: string;
  sectionTitle: string;
  category: 'leave' | 'attendance' | 'conduct' | 'benefits' | 'it' | 'general';
  content: string;
}

const policyDocumentSchema = new Schema<PolicyDocumentDoc>({
  title: { type: String, required: true, trim: true, maxlength: 160, index: true },
  sectionTitle: { type: String, required: true, trim: true, maxlength: 120 },
  category: {
    type: String,
    enum: ['leave', 'attendance', 'conduct', 'benefits', 'it', 'general'],
    required: true,
    default: 'general',
    index: true,
  },
  content: { type: String, required: true, trim: true, maxlength: 12_000 },
});

applyAuditFields(policyDocumentSchema);

export const PolicyDocumentModel: Model<PolicyDocumentDoc> =
  mongoose.models.PolicyDocument ??
  mongoose.model<PolicyDocumentDoc>('PolicyDocument', policyDocumentSchema);
