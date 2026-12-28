import mongoose, { Schema, type Model } from 'mongoose';
import {
  DOCUMENT_CATEGORIES,
  PAYROLL_STATUSES,
  STATUTORY_WARNING,
  type DocumentCategory,
  type PayrollSettingsInput,
  type PayrollStatus,
} from '@office-pulse/shared';
import { applyAuditFields, type AuditFields } from './plugins/auditFields.js';

export interface PayrollSettingsDoc extends AuditFields, PayrollSettingsInput {
  _id: mongoose.Types.ObjectId;
  key: string;
}

const payrollSettingsSchema = new Schema<PayrollSettingsDoc>({
  key: { type: String, unique: true, default: 'default' },
  pfEmployeePercent: { type: Number, default: 0 },
  pfEmployerPercent: { type: Number, default: 0 },
  pfWageCap: { type: Number, default: 0 },
  esiEmployeePercent: { type: Number, default: 0 },
  esiGrossThreshold: { type: Number, default: 0 },
  professionalTaxMonthly: { type: Number, default: 0 },
  tdsDefaultPercent: { type: Number, default: 0 },
  verifiedWithAccounts: { type: Boolean, default: false },
  notes: { type: String, default: '' },
});
applyAuditFields(payrollSettingsSchema);

export const PayrollSettingsModel: Model<PayrollSettingsDoc> =
  mongoose.models.PayrollSettings ??
  mongoose.model<PayrollSettingsDoc>('PayrollSettings', payrollSettingsSchema);

export interface SalaryStructureDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  effectiveFrom: string;
  monthlyBasic: number;
  hra: number;
  specialAllowance: number;
  otherAllowance: number;
  bonus: number;
  tdsMonthlyOverride: number | null;
}

const salaryStructureSchema = new Schema<SalaryStructureDoc>({
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, unique: true },
  effectiveFrom: { type: String, required: true },
  monthlyBasic: { type: Number, required: true, min: 0 },
  hra: { type: Number, default: 0, min: 0 },
  specialAllowance: { type: Number, default: 0, min: 0 },
  otherAllowance: { type: Number, default: 0, min: 0 },
  bonus: { type: Number, default: 0, min: 0 },
  tdsMonthlyOverride: { type: Number, default: null },
});
applyAuditFields(salaryStructureSchema);

export const SalaryStructureModel: Model<SalaryStructureDoc> =
  mongoose.models.SalaryStructure ??
  mongoose.model<SalaryStructureDoc>('SalaryStructure', salaryStructureSchema);

export interface PayrollRunDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  year: number;
  month: number;
  status: PayrollStatus;
  statutorySnapshot: PayrollSettingsInput;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  employeeCount: number;
  preparedBy: mongoose.Types.ObjectId | null;
  reviewedBy: mongoose.Types.ObjectId | null;
  approvedBy: mongoose.Types.ObjectId | null;
  lockedBy: mongoose.Types.ObjectId | null;
  lockedAt: Date | null;
}

const payrollRunSchema = new Schema<PayrollRunDoc>({
  year: { type: Number, required: true },
  month: { type: Number, required: true, min: 1, max: 12 },
  status: { type: String, enum: PAYROLL_STATUSES, default: 'draft', index: true },
  statutorySnapshot: { type: Schema.Types.Mixed, required: true },
  totalGross: { type: Number, default: 0 },
  totalDeductions: { type: Number, default: 0 },
  totalNet: { type: Number, default: 0 },
  employeeCount: { type: Number, default: 0 },
  preparedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  lockedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  lockedAt: { type: Date, default: null },
});
applyAuditFields(payrollRunSchema);
payrollRunSchema.index({ year: 1, month: 1 }, { unique: true });

export const PayrollRunModel: Model<PayrollRunDoc> =
  mongoose.models.PayrollRun ?? mongoose.model<PayrollRunDoc>('PayrollRun', payrollRunSchema);

export interface PayslipDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  payrollRunId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | null;
  year: number;
  month: number;
  earnings: {
    basic: number;
    hra: number;
    specialAllowance: number;
    otherAllowance: number;
    bonus: number;
  };
  deductions: {
    pfEmployee: number;
    esiEmployee: number;
    professionalTax: number;
    tds: number;
    lopDeduction: number;
  };
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  totalDaysInMonth: number;
  lopDays: number;
  paidDays: number;
  disclaimer: string;
}

const payslipSchema = new Schema<PayslipDoc>({
  payrollRunId: { type: Schema.Types.ObjectId, ref: 'PayrollRun', required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  year: { type: Number, required: true },
  month: { type: Number, required: true },
  earnings: { type: Schema.Types.Mixed, required: true },
  deductions: { type: Schema.Types.Mixed, required: true },
  grossEarnings: { type: Number, required: true },
  totalDeductions: { type: Number, required: true },
  netPay: { type: Number, required: true },
  totalDaysInMonth: { type: Number, required: true },
  lopDays: { type: Number, default: 0 },
  paidDays: { type: Number, required: true },
  disclaimer: { type: String, default: STATUTORY_WARNING },
});
applyAuditFields(payslipSchema);
payslipSchema.index({ payrollRunId: 1, employeeId: 1 }, { unique: true });

export const PayslipModel: Model<PayslipDoc> =
  mongoose.models.Payslip ?? mongoose.model<PayslipDoc>('Payslip', payslipSchema);

export interface DocumentDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId | null;
  userId: mongoose.Types.ObjectId | null;
  category: DocumentCategory;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  isConfidential: boolean;
  uploadedBy: mongoose.Types.ObjectId | null;
}

const documentSchema = new Schema<DocumentDoc>({
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  category: { type: String, enum: DOCUMENT_CATEGORIES, required: true, index: true },
  title: { type: String, required: true, maxlength: 140 },
  fileName: { type: String, required: true, maxlength: 160 },
  mimeType: { type: String, required: true },
  sizeBytes: { type: Number, required: true },
  storageKey: { type: String, required: true },
  isConfidential: { type: Boolean, default: true },
  uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
});
applyAuditFields(documentSchema);

export const DocumentModel: Model<DocumentDoc> =
  mongoose.models.Document ?? mongoose.model<DocumentDoc>('Document', documentSchema);
