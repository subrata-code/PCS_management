import { randomUUID } from 'node:crypto';
import type { CorrectionStatus, LeaveRequestStatus } from '@office-pulse/shared';
import type {
  AttendanceCorrectionRecord,
  AttendanceRecord,
  LeaveBalanceRecord,
  LeaveRequestRecord,
  WorkforceStore,
} from '../services/workforceStore.js';

export class MemoryWorkforceStore implements WorkforceStore {
  public readonly attendance = new Map<string, AttendanceRecord>();
  public readonly corrections = new Map<string, AttendanceCorrectionRecord>();
  public readonly balances = new Map<string, LeaveBalanceRecord>();
  public readonly leaveRequests = new Map<string, LeaveRequestRecord>();

  private attKey(employeeId: string, dateKey: string) {
    return `${employeeId}::${dateKey}`;
  }
  private balKey(employeeId: string, leaveTypeId: string, year: number) {
    return `${employeeId}::${leaveTypeId}::${year}`;
  }

  async findAttendance(employeeId: string, dateKey: string) {
    return this.attendance.get(this.attKey(employeeId, dateKey)) ?? null;
  }

  async listAttendance(filter: {
    employeeId?: string;
    dateKey?: string;
    fromDateKey?: string;
    toDateKey?: string;
  }) {
    return Array.from(this.attendance.values())
      .filter((a) => {
        if (filter.employeeId && a.employeeId !== filter.employeeId) return false;
        if (filter.dateKey && a.dateKey !== filter.dateKey) return false;
        if (filter.fromDateKey && a.dateKey < filter.fromDateKey) return false;
        if (filter.toDateKey && a.dateKey > filter.toDateKey) return false;
        return true;
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }

  async upsertAttendance(
    employeeId: string,
    dateKey: string,
    data: Omit<AttendanceRecord, 'id' | 'employeeId' | 'dateKey' | 'createdAt' | 'updatedAt'>,
  ) {
    const key = this.attKey(employeeId, dateKey);
    const existing = this.attendance.get(key);
    const now = new Date();
    const record: AttendanceRecord = {
      ...data,
      id: existing?.id ?? randomUUID(),
      employeeId,
      dateKey,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.attendance.set(key, record);
    return record;
  }

  async createCorrection(
    input: Omit<
      AttendanceCorrectionRecord,
      'id' | 'status' | 'reviewedBy' | 'reviewedAt' | 'reviewNote' | 'createdAt'
    >,
  ) {
    const record: AttendanceCorrectionRecord = {
      ...input,
      id: randomUUID(),
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: '',
      createdAt: new Date(),
    };
    this.corrections.set(record.id, record);
    return record;
  }

  async findCorrectionById(id: string) {
    return this.corrections.get(id) ?? null;
  }

  async listCorrections(filter: { employeeId?: string; status?: CorrectionStatus }) {
    return Array.from(this.corrections.values()).filter((c) => {
      if (filter.employeeId && c.employeeId !== filter.employeeId) return false;
      if (filter.status && c.status !== filter.status) return false;
      return true;
    });
  }

  async updateCorrection(id: string, patch: Partial<AttendanceCorrectionRecord>) {
    const cur = this.corrections.get(id);
    if (!cur) return null;
    const next = { ...cur, ...patch, id: cur.id };
    this.corrections.set(id, next);
    return next;
  }

  async getOrCreateBalance(params: {
    employeeId: string;
    leaveTypeId: string;
    year: number;
    defaultAllocated: number;
  }) {
    const key = this.balKey(params.employeeId, params.leaveTypeId, params.year);
    const existing = this.balances.get(key);
    if (existing) return existing;
    const record: LeaveBalanceRecord = {
      id: randomUUID(),
      employeeId: params.employeeId,
      leaveTypeId: params.leaveTypeId,
      year: params.year,
      allocated: params.defaultAllocated,
      carriedForward: 0,
      used: 0,
      pending: 0,
    };
    this.balances.set(key, record);
    return record;
  }

  async listBalancesForEmployee(employeeId: string, year: number) {
    return Array.from(this.balances.values()).filter(
      (b) => b.employeeId === employeeId && b.year === year,
    );
  }

  async updateBalance(id: string, patch: Partial<LeaveBalanceRecord>) {
    for (const [k, v] of this.balances.entries()) {
      if (v.id === id) {
        const next = { ...v, ...patch, id: v.id };
        this.balances.set(k, next);
        return next;
      }
    }
    return null;
  }

  async createLeaveRequest(
    input: Omit<LeaveRequestRecord, 'id' | 'reviewedBy' | 'reviewedAt' | 'reviewNote' | 'createdAt'>,
  ) {
    const record: LeaveRequestRecord = {
      ...input,
      id: randomUUID(),
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: '',
      createdAt: new Date(),
    };
    this.leaveRequests.set(record.id, record);
    return record;
  }

  async findLeaveRequestById(id: string) {
    return this.leaveRequests.get(id) ?? null;
  }

  async listLeaveRequests(filter: {
    employeeIds?: string[];
    departmentId?: string;
    status?: LeaveRequestStatus;
    statuses?: LeaveRequestStatus[];
    yearPrefix?: string;
  }) {
    return Array.from(this.leaveRequests.values()).filter((r) => {
      if (filter.employeeIds && !filter.employeeIds.includes(r.employeeId)) return false;
      if (filter.departmentId && r.departmentId !== filter.departmentId) return false;
      if (filter.status && r.status !== filter.status) return false;
      if (filter.statuses && !filter.statuses.includes(r.status)) return false;
      if (filter.yearPrefix && !r.startDateKey.startsWith(filter.yearPrefix)) return false;
      return true;
    });
  }

  async updateLeaveRequest(id: string, patch: Partial<LeaveRequestRecord>) {
    const cur = this.leaveRequests.get(id);
    if (!cur) return null;
    const next = { ...cur, ...patch, id: cur.id };
    this.leaveRequests.set(id, next);
    return next;
  }
}
