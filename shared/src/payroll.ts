import { z } from 'zod';

export const PAYROLL_STATUSES = ['draft', 'reviewed', 'approved', 'locked'] as const;
export type PayrollStatus = (typeof PAYROLL_STATUSES)[number];

export const PAYROLL_STATUS_LABELS: Record<PayrollStatus, string> = {
  draft: 'Draft',
  reviewed: 'Reviewed',
  approved: 'Approved',
  locked: 'Locked',
};

export const DOCUMENT_CATEGORIES = [
  'offer_letter',
  'experience_letter',
  'tax_document',
  'id_proof',
  'policy',
  'other',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  offer_letter: 'Offer letter',
  experience_letter: 'Experience letter',
  tax_document: 'Tax document',
  id_proof: 'ID proof',
  policy: 'Company policy',
  other: 'Other',
};

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'text/markdown',
] as const;

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export const STATUTORY_WARNING = 'Verify rates with accounts team before filing.' as const;

export const payrollSettingsSchema = z.object({
  pfEmployeePercent: z.coerce.number().min(0).max(50).default(0),
  pfEmployerPercent: z.coerce.number().min(0).max(50).default(0),
  pfWageCap: z.coerce.number().min(0).max(500_000).default(0),
  esiEmployeePercent: z.coerce.number().min(0).max(20).default(0),
  esiGrossThreshold: z.coerce.number().min(0).max(500_000).default(0),
  professionalTaxMonthly: z.coerce.number().min(0).max(10_000).default(0),
  tdsDefaultPercent: z.coerce.number().min(0).max(50).default(0),
  verifiedWithAccounts: z.boolean().default(false),
  notes: z.string().trim().max(300).optional().default(''),
});
export type PayrollSettingsInput = z.infer<typeof payrollSettingsSchema>;

export interface PayrollSettingsDto extends PayrollSettingsInput {
  updatedAt: string | null;
  disclaimer: string;
}

export const salaryStructureSchema = z.object({
  employeeId: z.string().trim().min(1),
  effectiveFrom: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  monthlyBasic: z.coerce.number().min(0).max(50_000_000),
  hra: z.coerce.number().min(0).max(50_000_000).default(0),
  specialAllowance: z.coerce.number().min(0).max(50_000_000).default(0),
  otherAllowance: z.coerce.number().min(0).max(50_000_000).default(0),
  bonus: z.coerce.number().min(0).max(50_000_000).default(0),
  tdsMonthlyOverride: z.coerce.number().min(0).max(50_000_000).nullable().optional().default(null),
});
export type SalaryStructureInput = z.infer<typeof salaryStructureSchema>;

export interface SalaryStructureDto extends SalaryStructureInput {
  id: string;
  monthlyGross: number;
  annualCtcEstimate: number;
  updatedAt: string;
}

export const createPayrollRunSchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});

export interface PayrollRunDto {
  id: string;
  year: number;
  month: number;
  label: string;
  status: PayrollStatus;
  statutorySnapshot: PayrollSettingsInput;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  employeeCount: number;
  disclaimer: string;
  lockedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PayslipDto {
  id: string;
  payrollRunId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string | null;
  designationName: string | null;
  year: number;
  month: number;
  label: string;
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
  payrollStatus: PayrollStatus;
  createdAt: string;
}

export const uploadDocumentSchema = z.object({
  employeeId: z.string().trim().nullable().optional().default(null),
  category: z.enum(DOCUMENT_CATEGORIES),
  title: z.string().trim().min(2, 'Title is required').max(140),
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.enum(ALLOWED_UPLOAD_MIME_TYPES),
  contentBase64: z.string().min(1, 'File content is required'),
  isConfidential: z.boolean().default(true),
});

export const generateLetterSchema = z.object({
  employeeId: z.string().trim().min(1),
  kind: z.enum(['offer_letter', 'experience_letter']),
  extraNote: z.string().trim().max(500).optional().default(''),
});

export interface DocumentDto {
  id: string;
  employeeId: string | null;
  employeeName?: string | null;
  category: DocumentCategory;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isConfidential: boolean;
  createdAt: string;
}
