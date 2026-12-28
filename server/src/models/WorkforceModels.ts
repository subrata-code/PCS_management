import mongoose, { Schema, type Model } from 'mongoose';
import {
  ATTENDANCE_STATUSES,
  CORRECTION_STATUSES,
  LEAVE_REQUEST_STATUSES,
  WORK_MODES,
  type AttendanceStatus,
  type CorrectionStatus,
  type LeaveRequestStatus,
  type WorkMode,
} from '@office-pulse/shared';
import { applyAuditFields, type AuditFields } from './plugins/auditFields.js';

export interface AttendanceBreakDoc {
  startAt: Date;
  endAt: Date | null;
}

export interface AttendanceDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | null;
  dateKey: string;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  breaks: AttendanceBreakDoc[];
  breakMinutes: number;
  totalWorkedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
  workMode: WorkMode;
  notes: string;
  correctedBy: mongoose.Types.ObjectId | null;
  correctionReason: string | null;
}

const attendanceSchema = new Schema<AttendanceDoc>({
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  dateKey: { type: String, required: true, index: true },
  checkInAt: { type: Date, default: null },
  checkOutAt: { type: Date, default: null },
  breaks: {
    type: [
      {
        startAt: { type: Date, required: true },
        endAt: { type: Date, default: null },
      },
    ],
    default: [],
  },
  breakMinutes: { type: Number, default: 0 },
  totalWorkedMinutes: { type: Number, default: 0 },
  lateMinutes: { type: Number, default: 0 },
  overtimeMinutes: { type: Number, default: 0 },
  status: { type: String, enum: ATTENDANCE_STATUSES, default: 'present', index: true },
  workMode: { type: String, enum: WORK_MODES, default: 'office' },
  notes: { type: String, default: '', maxlength: 240 },
  correctedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  correctionReason: { type: String, default: null },
});
applyAuditFields(attendanceSchema);
// Section 10 rule: strictly ONE attendance record per employee per day.
attendanceSchema.index({ employeeId: 1, dateKey: 1 }, { unique: true });

export const AttendanceModel: Model<AttendanceDoc> =
  mongoose.models.Attendance ?? mongoose.model<AttendanceDoc>('Attendance', attendanceSchema);

export interface AttendanceCorrectionDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | null;
  dateKey: string;
  requestedCheckInAt: Date | null;
  requestedCheckOutAt: Date | null;
  requestedWorkMode: WorkMode;
  reason: string;
  status: CorrectionStatus;
  reviewedBy: mongoose.Types.ObjectId | null;
  reviewedAt: Date | null;
  reviewNote: string;
}

const correctionSchema = new Schema<AttendanceCorrectionDoc>({
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  dateKey: { type: String, required: true },
  requestedCheckInAt: { type: Date, default: null },
  requestedCheckOutAt: { type: Date, default: null },
  requestedWorkMode: { type: String, enum: WORK_MODES, default: 'office' },
  reason: { type: String, required: true, maxlength: 300 },
  status: { type: String, enum: CORRECTION_STATUSES, default: 'pending', index: true },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: '', maxlength: 300 },
});
applyAuditFields(correctionSchema);

export const AttendanceCorrectionModel: Model<AttendanceCorrectionDoc> =
  mongoose.models.AttendanceCorrection ??
  mongoose.model<AttendanceCorrectionDoc>('AttendanceCorrection', correctionSchema);

export interface LeaveBalanceDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  leaveTypeId: mongoose.Types.ObjectId;
  year: number;
  allocated: number;
  carriedForward: number;
  used: number;
  pending: number;
}

const leaveBalanceSchema = new Schema<LeaveBalanceDoc>({
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  leaveTypeId: { type: Schema.Types.ObjectId, ref: 'LeaveType', required: true },
  year: { type: Number, required: true },
  allocated: { type: Number, required: true, default: 0, min: 0 },
  carriedForward: { type: Number, default: 0, min: 0 },
  used: { type: Number, default: 0, min: 0 },
  pending: { type: Number, default: 0, min: 0 },
});
applyAuditFields(leaveBalanceSchema);
leaveBalanceSchema.index({ employeeId: 1, leaveTypeId: 1, year: 1 }, { unique: true });

export const LeaveBalanceModel: Model<LeaveBalanceDoc> =
  mongoose.models.LeaveBalance ?? mongoose.model<LeaveBalanceDoc>('LeaveBalance', leaveBalanceSchema);

export interface LeaveTimelineDoc {
  status: string;
  actorId: mongoose.Types.ObjectId | null;
  actorRole: string;
  note: string;
  at: Date;
}

export interface LeaveRequestDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | null;
  reportingManagerId: mongoose.Types.ObjectId | null;
  departmentId: mongoose.Types.ObjectId | null;
  leaveTypeId: mongoose.Types.ObjectId;
  startDateKey: string;
  endDateKey: string;
  dayKeys: string[];
  daysCount: number;
  halfDay: boolean;
  reason: string;
  status: LeaveRequestStatus;
  timeline: LeaveTimelineDoc[];
  reviewedBy: mongoose.Types.ObjectId | null;
  reviewedAt: Date | null;
  reviewNote: string;
}

const leaveRequestSchema = new Schema<LeaveRequestDoc>({
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  reportingManagerId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null, index: true },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null, index: true },
  leaveTypeId: { type: Schema.Types.ObjectId, ref: 'LeaveType', required: true },
  startDateKey: { type: String, required: true },
  endDateKey: { type: String, required: true },
  dayKeys: { type: [String], required: true },
  daysCount: { type: Number, required: true, min: 0.5 },
  halfDay: { type: Boolean, default: false },
  reason: { type: String, required: true, maxlength: 400 },
  status: { type: String, enum: LEAVE_REQUEST_STATUSES, default: 'pending', index: true },
  timeline: {
    type: [
      {
        status: { type: String, required: true },
        actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        actorRole: { type: String, required: true },
        note: { type: String, default: '' },
        at: { type: Date, required: true },
      },
    ],
    default: [],
  },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: '', maxlength: 300 },
});
applyAuditFields(leaveRequestSchema);
leaveRequestSchema.index({ departmentId: 1, status: 1, startDateKey: 1, endDateKey: 1 });

export const LeaveRequestModel: Model<LeaveRequestDoc> =
  mongoose.models.LeaveRequest ?? mongoose.model<LeaveRequestDoc>('LeaveRequest', leaveRequestSchema);
