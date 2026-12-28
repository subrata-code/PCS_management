import { z } from 'zod';
import { emailSchema } from './auth.js';

export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'intern', 'contract'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  intern: 'Intern',
  contract: 'Contract',
};

export const EMPLOYEE_STATUSES = ['active', 'probation', 'notice', 'offboarded'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatus, string> = {
  active: 'Active',
  probation: 'Probation',
  notice: 'On notice',
  offboarded: 'Offboarded',
};

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, 'Code must be at least 2 characters')
  .max(24, 'Code must be at most 24 characters')
  .regex(/^[A-Z0-9_-]+$/, 'Use letters, numbers, hyphens, or underscores only');

const hhmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm format (e.g. 09:30)');

const dateKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format');

// --- Department ---
export const departmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required').max(80),
  code: codeSchema,
  description: z.string().trim().max(240).optional().default(''),
  headEmployeeId: z.string().trim().nullable().optional().default(null),
});
export type DepartmentInput = z.infer<typeof departmentSchema>;

export interface DepartmentDto {
  id: string;
  name: string;
  code: string;
  description: string;
  headEmployeeId: string | null;
  createdAt: string;
  updatedAt: string;
}

// --- Designation ---
export const designationSchema = z.object({
  name: z.string().trim().min(2, 'Designation name is required').max(80),
  code: codeSchema,
  level: z.coerce.number().int().min(1).max(12).default(1),
  departmentId: z.string().trim().nullable().optional().default(null),
});
export type DesignationInput = z.infer<typeof designationSchema>;

export interface DesignationDto {
  id: string;
  name: string;
  code: string;
  level: number;
  departmentId: string | null;
  createdAt: string;
  updatedAt: string;
}

// --- Location ---
export const locationSchema = z.object({
  name: z.string().trim().min(2, 'Location name is required').max(80),
  code: codeSchema,
  city: z.string().trim().min(2, 'City is required').max(60),
  state: z.string().trim().min(2, 'State is required').max(60),
  address: z.string().trim().max(200).optional().default(''),
  timezone: z.string().trim().min(2).max(50).default('Asia/Kolkata'),
});
export type LocationInput = z.infer<typeof locationSchema>;

export interface LocationDto {
  id: string;
  name: string;
  code: string;
  city: string;
  state: string;
  address: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

// --- Shift ---
export const shiftSchema = z.object({
  name: z.string().trim().min(2, 'Shift name is required').max(80),
  code: codeSchema,
  startTime: hhmmSchema,
  endTime: hhmmSchema,
  graceMinutes: z.coerce.number().int().min(0).max(120).default(15),
  halfDayMinutes: z.coerce.number().int().min(60).max(600).default(240),
  fullDayMinutes: z.coerce.number().int().min(120).max(960).default(480),
  overtimeThresholdMinutes: z.coerce.number().int().min(240).max(960).default(540),
  weeklyOffDays: z.array(z.coerce.number().int().min(0).max(6)).max(4).default([0, 6]),
});
export type ShiftInput = z.infer<typeof shiftSchema>;

export interface ShiftDto {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  halfDayMinutes: number;
  fullDayMinutes: number;
  overtimeThresholdMinutes: number;
  weeklyOffDays: number[];
  createdAt: string;
  updatedAt: string;
}

// --- Holiday ---
export const holidaySchema = z.object({
  name: z.string().trim().min(2, 'Holiday name is required').max(100),
  dateKey: dateKeySchema,
  locationId: z.string().trim().nullable().optional().default(null),
  optional: z.boolean().default(false),
});
export type HolidayInput = z.infer<typeof holidaySchema>;

export interface HolidayDto {
  id: string;
  name: string;
  dateKey: string;
  locationId: string | null;
  optional: boolean;
  createdAt: string;
  updatedAt: string;
}

// --- Leave Type ---
export const leaveTypeSchema = z.object({
  name: z.string().trim().min(2, 'Leave type name is required').max(80),
  code: codeSchema,
  annualQuota: z.coerce.number().min(0).max(365),
  paid: z.boolean().default(true),
  carryForward: z.boolean().default(false),
  maxCarryForward: z.coerce.number().min(0).max(365).default(0),
  requiresDocumentAfterDays: z.coerce.number().int().min(0).max(60).default(0),
});
export type LeaveTypeInput = z.infer<typeof leaveTypeSchema>;

export interface LeaveTypeDto {
  id: string;
  name: string;
  code: string;
  annualQuota: number;
  paid: boolean;
  carryForward: boolean;
  maxCarryForward: number;
  requiresDocumentAfterDays: number;
  createdAt: string;
  updatedAt: string;
}

// --- Employee ---
export const employeeCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^OP-\d{4,6}$/, 'Employee code must look like OP-1001');

export const employeeCreateSchema = z.object({
  employeeCode: employeeCodeSchema,
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  workEmail: emailSchema,
  departmentId: z.string().trim().nullable().optional().default(null),
  designationId: z.string().trim().nullable().optional().default(null),
  shiftId: z.string().trim().nullable().optional().default(null),
  locationId: z.string().trim().nullable().optional().default(null),
  reportingManagerId: z.string().trim().nullable().optional().default(null),
  employmentType: z.enum(EMPLOYMENT_TYPES).default('full_time'),
  status: z.enum(['active', 'probation', 'notice']).default('probation'),
  joinedOn: dateKeySchema,
  probationEndsOn: dateKeySchema.nullable().optional().default(null),
  // Personal fields (hidden from other employees' directory view)
  phone: z.string().trim().max(24).optional().default(''),
  personalEmail: z.string().trim().toLowerCase().max(254).optional().default(''),
  dateOfBirth: dateKeySchema.nullable().optional().default(null),
  address: z.string().trim().max(300).optional().default(''),
  emergencyContactName: z.string().trim().max(100).optional().default(''),
  emergencyContactPhone: z.string().trim().max(24).optional().default(''),
  // Sensitive statutory / bank fields (encrypted at rest, always masked on screen)
  panNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{5}\d{4}[A-Z])?$/, 'PAN must match ABCDE1234F format')
    .optional()
    .default(''),
  aadhaarNumber: z
    .string()
    .trim()
    .regex(/^(\d{12}|\d{4}\s\d{4}\s\d{4})?$/, 'Aadhaar must be 12 digits')
    .optional()
    .default(''),
  bankAccountNumber: z
    .string()
    .trim()
    .regex(/^(\d{9,18})?$/, 'Bank account must be 9 to 18 digits')
    .optional()
    .default(''),
  bankIfsc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{4}0[A-Z0-9]{6})?$/, 'IFSC must match HDFC0001234 format')
    .optional()
    .default(''),
  bankName: z.string().trim().max(80).optional().default(''),
});

export const employeeUpdateSchema = employeeCreateSchema.partial();

export const offboardEmployeeSchema = z.object({
  offboardedAt: dateKeySchema,
  reason: z.string().trim().min(3, 'Provide a reason for offboarding').max(300),
});

export const csvEmployeeRowSchema = z.object({
  employeeCode: employeeCodeSchema,
  fullName: z.string().trim().min(2).max(120),
  workEmail: emailSchema,
  departmentCode: z.string().trim().toUpperCase().optional().default(''),
  designationCode: z.string().trim().toUpperCase().optional().default(''),
  locationCode: z.string().trim().toUpperCase().optional().default(''),
  shiftCode: z.string().trim().toUpperCase().optional().default(''),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional().default('full_time'),
  status: z.enum(['active', 'probation', 'notice']).optional().default('probation'),
  joinedOn: dateKeySchema,
  phone: z.string().trim().max(24).optional().default(''),
});
export type CsvEmployeeRow = z.infer<typeof csvEmployeeRowSchema>;

export interface EmployeeDirectoryDto {
  id: string;
  employeeCode: string;
  fullName: string;
  workEmail: string;
  departmentId: string | null;
  departmentName: string | null;
  designationId: string | null;
  designationName: string | null;
  locationId: string | null;
  locationName: string | null;
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinedOn: string;
}

export interface EmployeeProfileDto extends EmployeeDirectoryDto {
  isWorkDetailsOnly: boolean;
  shiftId: string | null;
  shiftName: string | null;
  probationEndsOn: string | null;
  offboardedAt: string | null;
  offboardReason: string | null;
  // Personal fields included ONLY for Admin/HR or the employee themselves
  phone?: string;
  personalEmail?: string;
  dateOfBirth?: string | null;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  // Sensitive fields are ALWAYS masked — never returned in plaintext
  panMasked?: string | null;
  aadhaarMasked?: string | null;
  bankAccountMasked?: string | null;
  bankIfsc?: string;
  bankName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CsvImportPreviewRow {
  rowNumber: number;
  valid: boolean;
  data: Partial<CsvEmployeeRow>;
  errors: string[];
}

export interface CsvImportPreviewResponse {
  totalRows: number;
  validCount: number;
  errorCount: number;
  rows: CsvImportPreviewRow[];
}

export interface CsvImportCommitResponse {
  importedCount: number;
  skippedCount: number;
  createdCodes: string[];
}
