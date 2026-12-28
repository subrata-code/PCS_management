import mongoose, { Schema, type Model } from 'mongoose';
import {
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPES,
  type EmployeeStatus,
  type EmploymentType,
} from '@office-pulse/shared';
import { applyAuditFields, type AuditFields } from './plugins/auditFields.js';

export interface DepartmentDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  description: string;
  headEmployeeId: mongoose.Types.ObjectId | null;
}

const departmentSchema = new Schema<DepartmentDoc>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 24, unique: true },
  description: { type: String, trim: true, default: '', maxlength: 240 },
  headEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
});
applyAuditFields(departmentSchema);
departmentSchema.index({ name: 1, isDeleted: 1 });

export const DepartmentModel: Model<DepartmentDoc> =
  mongoose.models.Department ?? mongoose.model<DepartmentDoc>('Department', departmentSchema);

export interface DesignationDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  level: number;
  departmentId: mongoose.Types.ObjectId | null;
}

const designationSchema = new Schema<DesignationDoc>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 24, unique: true },
  level: { type: Number, required: true, min: 1, max: 12, default: 1 },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
});
applyAuditFields(designationSchema);

export const DesignationModel: Model<DesignationDoc> =
  mongoose.models.Designation ?? mongoose.model<DesignationDoc>('Designation', designationSchema);

export interface LocationDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  city: string;
  state: string;
  address: string;
  timezone: string;
}

const locationSchema = new Schema<LocationDoc>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 24, unique: true },
  city: { type: String, required: true, trim: true, maxlength: 60 },
  state: { type: String, required: true, trim: true, maxlength: 60 },
  address: { type: String, trim: true, default: '', maxlength: 200 },
  timezone: { type: String, trim: true, default: 'Asia/Kolkata' },
});
applyAuditFields(locationSchema);

export const LocationModel: Model<LocationDoc> =
  mongoose.models.Location ?? mongoose.model<LocationDoc>('Location', locationSchema);

export interface ShiftDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  halfDayMinutes: number;
  fullDayMinutes: number;
  overtimeThresholdMinutes: number;
  weeklyOffDays: number[];
}

const shiftSchema = new Schema<ShiftDoc>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 24, unique: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  graceMinutes: { type: Number, required: true, default: 15 },
  halfDayMinutes: { type: Number, required: true, default: 240 },
  fullDayMinutes: { type: Number, required: true, default: 480 },
  overtimeThresholdMinutes: { type: Number, required: true, default: 540 },
  weeklyOffDays: { type: [Number], default: [0, 6] },
});
applyAuditFields(shiftSchema);

export const ShiftModel: Model<ShiftDoc> =
  mongoose.models.Shift ?? mongoose.model<ShiftDoc>('Shift', shiftSchema);

export interface HolidayDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  name: string;
  dateKey: string;
  locationId: mongoose.Types.ObjectId | null;
  optional: boolean;
}

const holidaySchema = new Schema<HolidayDoc>({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  dateKey: { type: String, required: true },
  locationId: { type: Schema.Types.ObjectId, ref: 'Location', default: null },
  optional: { type: Boolean, default: false },
});
applyAuditFields(holidaySchema);
holidaySchema.index({ dateKey: 1, locationId: 1 }, { unique: true });

export const HolidayModel: Model<HolidayDoc> =
  mongoose.models.Holiday ?? mongoose.model<HolidayDoc>('Holiday', holidaySchema);

export interface LeaveTypeDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  annualQuota: number;
  paid: boolean;
  carryForward: boolean;
  maxCarryForward: number;
  requiresDocumentAfterDays: number;
}

const leaveTypeSchema = new Schema<LeaveTypeDoc>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 24, unique: true },
  annualQuota: { type: Number, required: true, min: 0 },
  paid: { type: Boolean, default: true },
  carryForward: { type: Boolean, default: false },
  maxCarryForward: { type: Number, default: 0 },
  requiresDocumentAfterDays: { type: Number, default: 0 },
});
applyAuditFields(leaveTypeSchema);

export const LeaveTypeModel: Model<LeaveTypeDoc> =
  mongoose.models.LeaveType ?? mongoose.model<LeaveTypeDoc>('LeaveType', leaveTypeSchema);

export interface EmployeeDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | null;
  employeeCode: string;
  fullName: string;
  workEmail: string;
  departmentId: mongoose.Types.ObjectId | null;
  designationId: mongoose.Types.ObjectId | null;
  shiftId: mongoose.Types.ObjectId | null;
  locationId: mongoose.Types.ObjectId | null;
  reportingManagerId: mongoose.Types.ObjectId | null;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinedOn: string;
  probationEndsOn: string | null;
  offboardedAt: string | null;
  offboardReason: string | null;
  phone: string;
  personalEmail: string;
  dateOfBirth: string | null;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  // Encrypted statutory & bank fields (AES-256-GCM at rest, masked on screen)
  panEncrypted: string | null;
  panLast4: string | null;
  aadhaarEncrypted: string | null;
  aadhaarLast4: string | null;
  bankAccountEncrypted: string | null;
  bankAccountLast4: string | null;
  bankIfsc: string;
  bankName: string;
}

const employeeSchema = new Schema<EmployeeDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true, sparse: true },
  employeeCode: { type: String, required: true, uppercase: true, trim: true, unique: true },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  workEmail: { type: String, required: true, lowercase: true, trim: true, unique: true },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null, index: true },
  designationId: { type: Schema.Types.ObjectId, ref: 'Designation', default: null },
  shiftId: { type: Schema.Types.ObjectId, ref: 'Shift', default: null },
  locationId: { type: Schema.Types.ObjectId, ref: 'Location', default: null, index: true },
  reportingManagerId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null, index: true },
  employmentType: { type: String, enum: EMPLOYMENT_TYPES, default: 'full_time' },
  status: { type: String, enum: EMPLOYEE_STATUSES, default: 'probation', index: true },
  joinedOn: { type: String, required: true },
  probationEndsOn: { type: String, default: null },
  offboardedAt: { type: String, default: null },
  offboardReason: { type: String, default: null },
  phone: { type: String, default: '' },
  personalEmail: { type: String, default: '' },
  dateOfBirth: { type: String, default: null },
  address: { type: String, default: '' },
  emergencyContactName: { type: String, default: '' },
  emergencyContactPhone: { type: String, default: '' },
  panEncrypted: { type: String, default: null, select: false },
  panLast4: { type: String, default: null },
  aadhaarEncrypted: { type: String, default: null, select: false },
  aadhaarLast4: { type: String, default: null },
  bankAccountEncrypted: { type: String, default: null, select: false },
  bankAccountLast4: { type: String, default: null },
  bankIfsc: { type: String, default: '' },
  bankName: { type: String, default: '' },
});
applyAuditFields(employeeSchema);
employeeSchema.index({ fullName: 'text', workEmail: 'text', employeeCode: 'text' });

export const EmployeeModel: Model<EmployeeDoc> =
  mongoose.models.Employee ?? mongoose.model<EmployeeDoc>('Employee', employeeSchema);
