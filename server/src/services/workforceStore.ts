import type {
  AttendanceStatus,
  CorrectionStatus,
  LeaveRequestStatus,
  WorkMode,
} from '@office-pulse/shared';
import type { BreakSpan } from '../domain/attendanceLeaveRules.js';

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  userId: string | null;
  dateKey: string;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  breaks: BreakSpan[];
  breakMinutes: number;
  totalWorkedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
  workMode: WorkMode;
  notes: string;
  correctedBy: string | null;
  correctionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AttendanceCorrectionRecord {
  id: string;
  employeeId: string;
  userId: string | null;
  dateKey: string;
  requestedCheckInAt: Date | null;
  requestedCheckOutAt: Date | null;
  requestedWorkMode: WorkMode;
  reason: string;
  status: CorrectionStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  reviewNote: string;
  createdAt: Date;
}

export interface LeaveBalanceRecord {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  year: number;
  allocated: number;
  carriedForward: number;
  used: number;
  pending: number;
}

export interface LeaveTimelineEntry {
  status: string;
  actorId: string | null;
  actorRole: string;
  note: string;
  at: Date;
}

export interface LeaveRequestRecord {
  id: string;
  employeeId: string;
  userId: string | null;
  reportingManagerId: string | null;
  departmentId: string | null;
  leaveTypeId: string;
  startDateKey: string;
  endDateKey: string;
  dayKeys: string[];
  daysCount: number;
  halfDay: boolean;
  reason: string;
  status: LeaveRequestStatus;
  timeline: LeaveTimelineEntry[];
  reviewedBy: string | null;
  reviewedAt: Date | null;
  reviewNote: string;
  createdAt: Date;
}

export interface WorkforceStore {
  // Attendance
  findAttendance(employeeId: string, dateKey: string): Promise<AttendanceRecord | null>;
  listAttendance(filter: {
    employeeId?: string;
    dateKey?: string;
    fromDateKey?: string;
    toDateKey?: string;
  }): Promise<AttendanceRecord[]>;
  upsertAttendance(
    employeeId: string,
    dateKey: string,
    data: Omit<AttendanceRecord, 'id' | 'employeeId' | 'dateKey' | 'createdAt' | 'updatedAt'>,
  ): Promise<AttendanceRecord>;

  // Corrections
  createCorrection(
    input: Omit<
      AttendanceCorrectionRecord,
      'id' | 'status' | 'reviewedBy' | 'reviewedAt' | 'reviewNote' | 'createdAt'
    >,
  ): Promise<AttendanceCorrectionRecord>;
  findCorrectionById(id: string): Promise<AttendanceCorrectionRecord | null>;
  listCorrections(filter: {
    employeeId?: string;
    status?: CorrectionStatus;
  }): Promise<AttendanceCorrectionRecord[]>;
  updateCorrection(
    id: string,
    patch: Partial<AttendanceCorrectionRecord>,
  ): Promise<AttendanceCorrectionRecord | null>;

  // Leave balances
  getOrCreateBalance(params: {
    employeeId: string;
    leaveTypeId: string;
    year: number;
    defaultAllocated: number;
  }): Promise<LeaveBalanceRecord>;
  listBalancesForEmployee(employeeId: string, year: number): Promise<LeaveBalanceRecord[]>;
  updateBalance(id: string, patch: Partial<LeaveBalanceRecord>): Promise<LeaveBalanceRecord | null>;

  // Leave requests
  createLeaveRequest(
    input: Omit<LeaveRequestRecord, 'id' | 'reviewedBy' | 'reviewedAt' | 'reviewNote' | 'createdAt'>,
  ): Promise<LeaveRequestRecord>;
  findLeaveRequestById(id: string): Promise<LeaveRequestRecord | null>;
  listLeaveRequests(filter: {
    employeeIds?: string[];
    departmentId?: string;
    status?: LeaveRequestStatus;
    statuses?: LeaveRequestStatus[];
    yearPrefix?: string;
  }): Promise<LeaveRequestRecord[]>;
  updateLeaveRequest(
    id: string,
    patch: Partial<LeaveRequestRecord>,
  ): Promise<LeaveRequestRecord | null>;
}
