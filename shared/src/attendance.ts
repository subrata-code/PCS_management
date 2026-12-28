import { z } from 'zod';

export const ATTENDANCE_STATUSES = [
  'present',
  'late',
  'half_day',
  'absent',
  'leave',
  'holiday',
  'weekly_off',
  'remote',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  late: 'Late',
  half_day: 'Half day',
  absent: 'Absent',
  leave: 'On leave',
  holiday: 'Holiday',
  weekly_off: 'Weekly off',
  remote: 'Remote',
};

export const WORK_MODES = ['office', 'remote'] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const CORRECTION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];

export const LEAVE_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type LeaveRequestStatus = (typeof LEAVE_REQUEST_STATUSES)[number];

const dateKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format');

export const checkInSchema = z.object({
  workMode: z.enum(WORK_MODES).default('office'),
  notes: z.string().trim().max(240).optional().default(''),
});

export const checkOutSchema = z.object({
  notes: z.string().trim().max(240).optional().default(''),
});

export const correctionCreateSchema = z.object({
  dateKey: dateKeySchema,
  requestedCheckInIso: z.string().datetime().nullable().optional().default(null),
  requestedCheckOutIso: z.string().datetime().nullable().optional().default(null),
  requestedWorkMode: z.enum(WORK_MODES).default('office'),
  reason: z.string().trim().min(5, 'Provide a clear reason (5+ characters)').max(300),
});

export const correctionDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reviewNote: z.string().trim().max(300).optional().default(''),
});

export const directCorrectionSchema = z.object({
  employeeId: z.string().trim().min(1),
  dateKey: dateKeySchema,
  checkInIso: z.string().datetime().nullable().optional().default(null),
  checkOutIso: z.string().datetime().nullable().optional().default(null),
  status: z.enum(ATTENDANCE_STATUSES),
  workMode: z.enum(WORK_MODES).default('office'),
  reason: z.string().trim().min(5, 'Reason is required for HR corrections').max(300),
});

export const leaveApplySchema = z.object({
  leaveTypeId: z.string().trim().min(1, 'Select a leave type'),
  startDateKey: dateKeySchema,
  endDateKey: dateKeySchema,
  halfDay: z.boolean().default(false),
  reason: z.string().trim().min(4, 'Provide a brief reason').max(400),
});

export const leaveDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reviewNote: z.string().trim().max(300).optional().default(''),
});

export interface BreakSpanDto {
  startAt: string;
  endAt: string | null;
}

export interface AttendanceDto {
  id: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  dateKey: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  breaks: BreakSpanDto[];
  isOnBreak: boolean;
  breakMinutes: number;
  totalWorkedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
  workMode: WorkMode;
  notes: string;
  correctionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceCorrectionDto {
  id: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  userId: string | null;
  dateKey: string;
  requestedCheckInAt: string | null;
  requestedCheckOutAt: string | null;
  requestedWorkMode: WorkMode;
  reason: string;
  status: CorrectionStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string;
  createdAt: string;
}

export interface LeaveBalanceDto {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  paid: boolean;
  year: number;
  allocated: number;
  carriedForward: number;
  used: number;
  pending: number;
  available: number;
}

export interface LeaveTimelineEventDto {
  status: string;
  actorRole: string;
  note: string;
  at: string;
}

export interface LeaveClashInfoDto {
  departmentCount: number;
  overlappingCount: number;
  overlappingNames: string[];
  hasWarning: boolean;
}

export interface LeaveRequestDto {
  id: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string | null;
  userId: string | null;
  leaveTypeId: string;
  leaveTypeName: string;
  leaveTypeCode: string;
  paid: boolean;
  startDateKey: string;
  endDateKey: string;
  dayKeys: string[];
  daysCount: number;
  halfDay: boolean;
  reason: string;
  status: LeaveRequestStatus;
  timeline: LeaveTimelineEventDto[];
  clash: LeaveClashInfoDto;
  reviewNote: string;
  reviewedAt: string | null;
  createdAt: string;
}
