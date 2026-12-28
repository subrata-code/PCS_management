import mongoose from 'mongoose';
import type {
  DepartmentDto,
  DepartmentInput,
  DesignationDto,
  DesignationInput,
  HolidayDto,
  HolidayInput,
  LeaveTypeDto,
  LeaveTypeInput,
  LocationDto,
  LocationInput,
  ShiftDto,
  ShiftInput,
} from '@office-pulse/shared';
import {
  DepartmentModel,
  DesignationModel,
  EmployeeModel,
  HolidayModel,
  LeaveTypeModel,
  LocationModel,
  ShiftModel,
  type DepartmentDoc,
  type DesignationDoc,
  type EmployeeDoc,
  type HolidayDoc,
  type LeaveTypeDoc,
  type LocationDoc,
  type ShiftDoc,
} from '../models/OrgModels.js';
import type { EmployeeCreateData, EmployeeFilter, EmployeeRecord, OrgStore } from './orgStore.js';

function oid(id: string | null | undefined): mongoose.Types.ObjectId | null {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return new mongoose.Types.ObjectId(id);
}

const toDept = (d: DepartmentDoc): DepartmentDto => ({
  id: d._id.toString(),
  name: d.name,
  code: d.code,
  description: d.description ?? '',
  headEmployeeId: d.headEmployeeId ? d.headEmployeeId.toString() : null,
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
});

const toDesig = (d: DesignationDoc): DesignationDto => ({
  id: d._id.toString(),
  name: d.name,
  code: d.code,
  level: d.level,
  departmentId: d.departmentId ? d.departmentId.toString() : null,
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
});

const toLoc = (d: LocationDoc): LocationDto => ({
  id: d._id.toString(),
  name: d.name,
  code: d.code,
  city: d.city,
  state: d.state,
  address: d.address ?? '',
  timezone: d.timezone,
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
});

const toShift = (d: ShiftDoc): ShiftDto => ({
  id: d._id.toString(),
  name: d.name,
  code: d.code,
  startTime: d.startTime,
  endTime: d.endTime,
  graceMinutes: d.graceMinutes,
  halfDayMinutes: d.halfDayMinutes,
  fullDayMinutes: d.fullDayMinutes,
  overtimeThresholdMinutes: d.overtimeThresholdMinutes,
  weeklyOffDays: d.weeklyOffDays,
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
});

const toHoliday = (d: HolidayDoc): HolidayDto => ({
  id: d._id.toString(),
  name: d.name,
  dateKey: d.dateKey,
  locationId: d.locationId ? d.locationId.toString() : null,
  optional: Boolean(d.optional),
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
});

const toLeaveType = (d: LeaveTypeDoc): LeaveTypeDto => ({
  id: d._id.toString(),
  name: d.name,
  code: d.code,
  annualQuota: d.annualQuota,
  paid: Boolean(d.paid),
  carryForward: Boolean(d.carryForward),
  maxCarryForward: d.maxCarryForward,
  requiresDocumentAfterDays: d.requiresDocumentAfterDays,
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
});

const toEmployee = (d: EmployeeDoc): EmployeeRecord => ({
  id: d._id.toString(),
  userId: d.userId ? d.userId.toString() : null,
  employeeCode: d.employeeCode,
  fullName: d.fullName,
  workEmail: d.workEmail,
  departmentId: d.departmentId ? d.departmentId.toString() : null,
  designationId: d.designationId ? d.designationId.toString() : null,
  shiftId: d.shiftId ? d.shiftId.toString() : null,
  locationId: d.locationId ? d.locationId.toString() : null,
  reportingManagerId: d.reportingManagerId ? d.reportingManagerId.toString() : null,
  employmentType: d.employmentType,
  status: d.status,
  joinedOn: d.joinedOn,
  probationEndsOn: d.probationEndsOn ?? null,
  offboardedAt: d.offboardedAt ?? null,
  offboardReason: d.offboardReason ?? null,
  phone: d.phone ?? '',
  personalEmail: d.personalEmail ?? '',
  dateOfBirth: d.dateOfBirth ?? null,
  address: d.address ?? '',
  emergencyContactName: d.emergencyContactName ?? '',
  emergencyContactPhone: d.emergencyContactPhone ?? '',
  panEncrypted: d.panEncrypted ?? null,
  panLast4: d.panLast4 ?? null,
  aadhaarEncrypted: d.aadhaarEncrypted ?? null,
  aadhaarLast4: d.aadhaarLast4 ?? null,
  bankAccountEncrypted: d.bankAccountEncrypted ?? null,
  bankAccountLast4: d.bankAccountLast4 ?? null,
  bankIfsc: d.bankIfsc ?? '',
  bankName: d.bankName ?? '',
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

export class MongooseOrgStore implements OrgStore {
  async listDepartments() {
    const docs = await DepartmentModel.find({ isDeleted: false }).sort({ name: 1 });
    return docs.map(toDept);
  }
  async findDepartmentById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await DepartmentModel.findOne({ _id: id, isDeleted: false });
    return doc ? toDept(doc) : null;
  }
  async createDepartment(input: DepartmentInput, actorId: string) {
    const doc = await DepartmentModel.create({
      ...input,
      headEmployeeId: oid(input.headEmployeeId),
      createdBy: oid(actorId),
    });
    return toDept(doc);
  }
  async updateDepartment(id: string, input: Partial<DepartmentInput>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const patch: Record<string, unknown> = { ...input };
    if (input.headEmployeeId !== undefined) patch.headEmployeeId = oid(input.headEmployeeId);
    const doc = await DepartmentModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: patch },
      { new: true },
    );
    return doc ? toDept(doc) : null;
  }
  async deleteDepartment(id: string) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await DepartmentModel.updateOne(
      { _id: id, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }

  async listDesignations() {
    const docs = await DesignationModel.find({ isDeleted: false }).sort({ level: 1, name: 1 });
    return docs.map(toDesig);
  }
  async createDesignation(input: DesignationInput, actorId: string) {
    const doc = await DesignationModel.create({
      ...input,
      departmentId: oid(input.departmentId),
      createdBy: oid(actorId),
    });
    return toDesig(doc);
  }
  async updateDesignation(id: string, input: Partial<DesignationInput>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const patch: Record<string, unknown> = { ...input };
    if (input.departmentId !== undefined) patch.departmentId = oid(input.departmentId);
    const doc = await DesignationModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: patch },
      { new: true },
    );
    return doc ? toDesig(doc) : null;
  }
  async deleteDesignation(id: string) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await DesignationModel.updateOne(
      { _id: id, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }

  async listLocations() {
    const docs = await LocationModel.find({ isDeleted: false }).sort({ name: 1 });
    return docs.map(toLoc);
  }
  async createLocation(input: LocationInput, actorId: string) {
    const doc = await LocationModel.create({ ...input, createdBy: oid(actorId) });
    return toLoc(doc);
  }
  async updateLocation(id: string, input: Partial<LocationInput>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await LocationModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: input },
      { new: true },
    );
    return doc ? toLoc(doc) : null;
  }
  async deleteLocation(id: string) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await LocationModel.updateOne(
      { _id: id, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }

  async listShifts() {
    const docs = await ShiftModel.find({ isDeleted: false }).sort({ startTime: 1 });
    return docs.map(toShift);
  }
  async createShift(input: ShiftInput, actorId: string) {
    const doc = await ShiftModel.create({ ...input, createdBy: oid(actorId) });
    return toShift(doc);
  }
  async updateShift(id: string, input: Partial<ShiftInput>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await ShiftModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: input },
      { new: true },
    );
    return doc ? toShift(doc) : null;
  }
  async deleteShift(id: string) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await ShiftModel.updateOne(
      { _id: id, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }

  async listHolidays() {
    const docs = await HolidayModel.find({ isDeleted: false }).sort({ dateKey: 1 });
    return docs.map(toHoliday);
  }
  async createHoliday(input: HolidayInput, actorId: string) {
    const doc = await HolidayModel.create({
      ...input,
      locationId: oid(input.locationId),
      createdBy: oid(actorId),
    });
    return toHoliday(doc);
  }
  async updateHoliday(id: string, input: Partial<HolidayInput>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const patch: Record<string, unknown> = { ...input };
    if (input.locationId !== undefined) patch.locationId = oid(input.locationId);
    const doc = await HolidayModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: patch },
      { new: true },
    );
    return doc ? toHoliday(doc) : null;
  }
  async deleteHoliday(id: string) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await HolidayModel.updateOne(
      { _id: id, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }

  async listLeaveTypes() {
    const docs = await LeaveTypeModel.find({ isDeleted: false }).sort({ name: 1 });
    return docs.map(toLeaveType);
  }
  async createLeaveType(input: LeaveTypeInput, actorId: string) {
    const doc = await LeaveTypeModel.create({ ...input, createdBy: oid(actorId) });
    return toLeaveType(doc);
  }
  async updateLeaveType(id: string, input: Partial<LeaveTypeInput>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await LeaveTypeModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: input },
      { new: true },
    );
    return doc ? toLeaveType(doc) : null;
  }
  async deleteLeaveType(id: string) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await LeaveTypeModel.updateOne(
      { _id: id, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }

  async listEmployees(filter?: EmployeeFilter) {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter?.departmentId && mongoose.isValidObjectId(filter.departmentId)) {
      query.departmentId = new mongoose.Types.ObjectId(filter.departmentId);
    }
    if (filter?.locationId && mongoose.isValidObjectId(filter.locationId)) {
      query.locationId = new mongoose.Types.ObjectId(filter.locationId);
    }
    if (filter?.status) query.status = filter.status;
    if (filter?.employmentType) query.employmentType = filter.employmentType;
    if (filter?.search?.trim()) {
      const rx = new RegExp(filter.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ fullName: rx }, { employeeCode: rx }, { workEmail: rx }];
    }
    const docs = await EmployeeModel.find(query).sort({ employeeCode: 1 }).limit(500);
    return docs.map(toEmployee);
  }

  async findEmployeeById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await EmployeeModel.findOne({ _id: id, isDeleted: false });
    return doc ? toEmployee(doc) : null;
  }
  async findEmployeeByCode(code: string) {
    const doc = await EmployeeModel.findOne({
      employeeCode: code.trim().toUpperCase(),
      isDeleted: false,
    });
    return doc ? toEmployee(doc) : null;
  }
  async findEmployeeByEmail(email: string) {
    const doc = await EmployeeModel.findOne({
      workEmail: email.trim().toLowerCase(),
      isDeleted: false,
    });
    return doc ? toEmployee(doc) : null;
  }
  async createEmployee(data: EmployeeCreateData) {
    const doc = await EmployeeModel.create({
      ...data,
      userId: oid(data.userId),
      departmentId: oid(data.departmentId),
      designationId: oid(data.designationId),
      shiftId: oid(data.shiftId),
      locationId: oid(data.locationId),
      reportingManagerId: oid(data.reportingManagerId),
      createdBy: oid(data.createdBy),
    });
    return toEmployee(doc);
  }
  async updateEmployee(id: string, patch: Partial<EmployeeRecord>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      userId,
      departmentId,
      designationId,
      shiftId,
      locationId,
      reportingManagerId,
      ...rest
    } = patch;
    const update: Record<string, unknown> = { ...rest };
    if (userId !== undefined) update.userId = oid(userId);
    if (departmentId !== undefined) update.departmentId = oid(departmentId);
    if (designationId !== undefined) update.designationId = oid(designationId);
    if (shiftId !== undefined) update.shiftId = oid(shiftId);
    if (locationId !== undefined) update.locationId = oid(locationId);
    if (reportingManagerId !== undefined) update.reportingManagerId = oid(reportingManagerId);
    const doc = await EmployeeModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: update },
      { new: true },
    );
    return doc ? toEmployee(doc) : null;
  }
}
