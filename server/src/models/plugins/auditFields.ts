import mongoose, { type Schema } from 'mongoose';

export interface AuditFields {
  createdAt: Date;
  updatedAt: Date;
  createdBy: mongoose.Types.ObjectId | null;
  isDeleted: boolean;
  deletedAt: Date | null;
}

/**
 * Shared audit + soft-delete fields applied to all domain models.
 */
export function applyAuditFields(schema: Schema): void {
  schema.set('timestamps', true);
  schema.add({
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  });
}
