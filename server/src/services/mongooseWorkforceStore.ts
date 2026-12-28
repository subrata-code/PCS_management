import mongoose from 'mongoose';
import type { CorrectionStatus, LeaveRequestStatus } from '@office-pulse/shared';
import {
  AttendanceCorrectionModel,
  AttendanceModel,
  LeaveBalanceModel,
  LeaveRequestModel,
  type AttendanceCorrectionDoc,
  type AttendanceDoc,
  type LeaveBalanceDoc,
  type LeaveRequestDoc,
} from '../models/WorkforceModels.js';
import type {
  AttendanceCorrectionRecord,
  AttendanceRecord,
  LeaveBalanceRecord,
  LeaveRequestRecord,
  WorkforceStore,
} from './workforceStore.js';

function oid(id: string | null | undefined): mongoose.Types.ObjectId | null {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return new mongoose.Types.ObjectId(id);
}

const toAttendance = (d: AttendanceDoc): AttendanceRecord => ({
  id: d._id.toString(),
  employeeId: d.employeeId.toString(),
  userId: d.userId ? d.userId.toString() : null,
  dateKey: d.dateKey,
  checkInAt: d.checkInAt ?? null,
  checkOutAt: d.checkOutAt ?? null,
  breaks: (d.breaks ?? []).map((b) => ({ startAt: b.startAt, endAt: b.endAt ?? null })),
  breakMinutes: d.breakMinutes ?? 0,
  totalWorkedMinutes: d.totalWorkedMinutes ?? 0,
  lateMinutes: d.lateMinutes ?? 0,
  overtimeMinutes: d.overtimeMinutes ?? 0,
  status: d.status,
  workMode: d.workMode,
  notes: d.notes ?? '',
  correctedBy: d.correctedBy ? d.correctedBy.toString() : null,
  correctionReason: d.correctionReason ?? null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toCorrection = (d: AttendanceCorrectionDoc): AttendanceCorrectionRecord => ({
  id: d._id.toString(),
  employeeId: d.employeeId.toString(),
  userId: d.userId ? d.userId.toString() : null,
  dateKey: d.dateKey,
  requestedCheckInAt: d.requestedCheckInAt ?? null,
  requestedCheckOutAt: d.requestedCheckOutAt ?? null,
  requestedWorkMode: d.requestedWorkMode,
  reason: d.reason,
  status: d.status,
  reviewedBy: d.reviewedBy ? d.reviewedBy.toString() : null,
  reviewedAt: d.reviewedAt ?? null,
  reviewNote: d.reviewNote ?? '',
  createdAt: d.createdAt,
});

const toBalance = (d: LeaveBalanceDoc): LeaveBalanceRecord => ({
  id: d._id.toString(),
  employeeId: d.employeeId.toString(),
  leaveTypeId: d.leaveTypeId.toString(),
  year: d.year,
  allocated: d.allocated,
  carriedForward: d.carriedForward ?? 0,
  used: d.used ?? 0,
  pending: d.pending ?? 0,
});

const toLeaveRequest = (d: LeaveRequestDoc): LeaveRequestRecord => ({
  id: d._id.toString(),
  employeeId: d.employeeId.toString(),
  userId: d.userId ? d.userId.toString() : null,
  reportingManagerId: d.reportingManagerId ? d.reportingManagerId.toString() : null,
  departmentId: d.departmentId ? d.departmentId.toString() : null,
  leaveTypeId: d.leaveTypeId.toString(),
  startDateKey: d.startDateKey,
  endDateKey: d.endDateKey,
  dayKeys: d.dayKeys ?? [],
  daysCount: d.daysCount,
  halfDay: Boolean(d.halfDay),
  reason: d.reason,
  status: d.status,
  timeline: (d.timeline ?? []).map((t) => ({
    status: t.status,
    actorId: t.actorId ? t.actorId.toString() : null,
    actorRole: t.actorRole,
    note: t.note ?? '',
    at: t.at,
  })),
  reviewedBy: d.reviewedBy ? d.reviewedBy.toString() : null,
  reviewedAt: d.reviewedAt ?? null,
  reviewNote: d.reviewNote ?? '',
  createdAt: d.createdAt,
});

export class MongooseWorkforceStore implements WorkforceStore {
  async findAttendance(employeeId: string, dateKey: string) {
    if (!mongoose.isValidObjectId(employeeId)) return null;
    const doc = await AttendanceModel.findOne({ employeeId, dateKey, isDeleted: false });
    return doc ? toAttendance(doc) : null;
  }

  async listAttendance(filter: {
    employeeId?: string;
    dateKey?: string;
    fromDateKey?: string;
    toDateKey?: string;
  }) {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter.employeeId && mongoose.isValidObjectId(filter.employeeId)) {
      query.employeeId = new mongoose.Types.ObjectId(filter.employeeId);
    }
    if (filter.dateKey) {
      query.dateKey = filter.dateKey;
    } else if (filter.fromDateKey || filter.toDateKey) {
      const range: Record<string, string> = {};
      if (filter.fromDateKey) range.$gte = filter.fromDateKey;
      if (filter.toDateKey) range.$lte = filter.toDateKey;
      query.dateKey = range;
    }
    const docs = await AttendanceModel.find(query).sort({ dateKey: -1 }).limit(500);
    return docs.map(toAttendance);
  }

  async upsertAttendance(
    employeeId: string,
    dateKey: string,
    data: Omit<AttendanceRecord, 'id' | 'employeeId' | 'dateKey' | 'createdAt' | 'updatedAt'>,
  ) {
    const doc = await AttendanceModel.findOneAndUpdate(
      { employeeId: oid(employeeId), dateKey },
      {
        $set: {
          ...data,
          userId: oid(data.userId),
          correctedBy: oid(data.correctedBy),
          isDeleted: false,
        },
        $setOnInsert: {
          employeeId: oid(employeeId),
          dateKey,
        },
      },
      { upsert: true, new: true },
    );
    return toAttendance(doc);
  }

  async createCorrection(
    input: Omit<
      AttendanceCorrectionRecord,
      'id' | 'status' | 'reviewedBy' | 'reviewedAt' | 'reviewNote' | 'createdAt'
    >,
  ) {
    const doc = await AttendanceCorrectionModel.create({
      ...input,
      employeeId: oid(input.employeeId),
      userId: oid(input.userId),
      status: 'pending',
    });
    return toCorrection(doc);
  }

  async findCorrectionById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await AttendanceCorrectionModel.findOne({ _id: id, isDeleted: false });
    return doc ? toCorrection(doc) : null;
  }

  async listCorrections(filter: { employeeId?: string; status?: CorrectionStatus }) {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter.employeeId && mongoose.isValidObjectId(filter.employeeId)) {
      query.employeeId = new mongoose.Types.ObjectId(filter.employeeId);
    }
    if (filter.status) query.status = filter.status;
    const docs = await AttendanceCorrectionModel.find(query).sort({ createdAt: -1 }).limit(200);
    return docs.map(toCorrection);
  }

  async updateCorrection(id: string, patch: Partial<AttendanceCorrectionRecord>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, reviewedBy, ...rest } = patch;
    const update: Record<string, unknown> = { ...rest };
    if (reviewedBy !== undefined) update.reviewedBy = oid(reviewedBy);
    const doc = await AttendanceCorrectionModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: update },
      { new: true },
    );
    return doc ? toCorrection(doc) : null;
  }

  async getOrCreateBalance(params: {
    employeeId: string;
    leaveTypeId: string;
    year: number;
    defaultAllocated: number;
  }) {
    const doc = await LeaveBalanceModel.findOneAndUpdate(
      {
        employeeId: oid(params.employeeId),
        leaveTypeId: oid(params.leaveTypeId),
        year: params.year,
      },
      {
        $setOnInsert: {
          employeeId: oid(params.employeeId),
          leaveTypeId: oid(params.leaveTypeId),
          year: params.year,
          allocated: params.defaultAllocated,
          carriedForward: 0,
          used: 0,
          pending: 0,
        },
      },
      { upsert: true, new: true },
    );
    return toBalance(doc);
  }

  async listBalancesForEmployee(employeeId: string, year: number) {
    if (!mongoose.isValidObjectId(employeeId)) return [];
    const docs = await LeaveBalanceModel.find({ employeeId, year, isDeleted: false });
    return docs.map(toBalance);
  }

  async updateBalance(id: string, patch: Partial<LeaveBalanceRecord>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, ...rest } = patch;
    const doc = await LeaveBalanceModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: rest },
      { new: true },
    );
    return doc ? toBalance(doc) : null;
  }

  async createLeaveRequest(
    input: Omit<LeaveRequestRecord, 'id' | 'reviewedBy' | 'reviewedAt' | 'reviewNote' | 'createdAt'>,
  ) {
    const doc = await LeaveRequestModel.create({
      ...input,
      employeeId: oid(input.employeeId),
      userId: oid(input.userId),
      reportingManagerId: oid(input.reportingManagerId),
      departmentId: oid(input.departmentId),
      leaveTypeId: oid(input.leaveTypeId),
      timeline: input.timeline.map((t) => ({ ...t, actorId: oid(t.actorId) })),
    });
    return toLeaveRequest(doc);
  }

  async findLeaveRequestById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await LeaveRequestModel.findOne({ _id: id, isDeleted: false });
    return doc ? toLeaveRequest(doc) : null;
  }

  async listLeaveRequests(filter: {
    employeeIds?: string[];
    departmentId?: string;
    status?: LeaveRequestStatus;
    statuses?: LeaveRequestStatus[];
    yearPrefix?: string;
  }) {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter.employeeIds) {
      query.employeeId = { $in: filter.employeeIds.map(oid).filter(Boolean) };
    }
    if (filter.departmentId && mongoose.isValidObjectId(filter.departmentId)) {
      query.departmentId = new mongoose.Types.ObjectId(filter.departmentId);
    }
    if (filter.status) {
      query.status = filter.status;
    } else if (filter.statuses && filter.statuses.length > 0) {
      query.status = { $in: filter.statuses };
    }
    if (filter.yearPrefix) {
      query.startDateKey = new RegExp(`^${filter.yearPrefix}`);
    }
    const docs = await LeaveRequestModel.find(query).sort({ createdAt: -1 }).limit(300);
    return docs.map(toLeaveRequest);
  }

  async updateLeaveRequest(id: string, patch: Partial<LeaveRequestRecord>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, reviewedBy, timeline, ...rest } = patch;
    const update: Record<string, unknown> = { ...rest };
    if (reviewedBy !== undefined) update.reviewedBy = oid(reviewedBy);
    if (timeline !== undefined) {
      update.timeline = timeline.map((t) => ({ ...t, actorId: oid(t.actorId) }));
    }
    const doc = await LeaveRequestModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: update },
      { new: true },
    );
    return doc ? toLeaveRequest(doc) : null;
  }
}
