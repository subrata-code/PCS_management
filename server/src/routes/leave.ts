import { Router, type Request } from 'express';
import {
  hasPermission,
  isSelfApprovalBlocked,
  leaveApplySchema,
  leaveDecisionSchema,
  type LeaveBalanceDto,
  type LeaveClashInfoDto,
  type LeaveRequestDto,
  type LeaveRequestStatus,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import {
  calculateLeaveDayKeys,
  getEffectiveShift,
  hasDateKeyOverlap,
  toIstDateKey,
} from '../domain/attendanceLeaveRules.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AuthStore } from '../services/authStore.js';
import type { EmployeeRecord, OrgStore } from '../services/orgStore.js';
import type { LeaveRequestRecord, WorkforceStore } from '../services/workforceStore.js';
import { resolveActorEmployee } from './attendance.js';
import { sendSuccess } from '../utils/respond.js';

function auditMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.header('user-agent')?.slice(0, 200) ?? null,
    requestId: req.requestId ?? null,
  };
}

export function createLeaveRouter(
  config: AppConfig,
  authStore: AuthStore,
  orgStore: OrgStore,
  workforceStore: WorkforceStore,
  nowFn: () => Date = () => new Date(),
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);
  router.use(authenticate);

  async function computeClashInfo(
    request: Pick<LeaveRequestRecord, 'id' | 'employeeId' | 'departmentId' | 'dayKeys'>,
    allEmployees: EmployeeRecord[],
  ): Promise<LeaveClashInfoDto> {
    if (!request.departmentId) {
      return { departmentCount: 0, overlappingCount: 0, overlappingNames: [], hasWarning: false };
    }
    const deptMembers = allEmployees.filter(
      (e) => e.departmentId === request.departmentId && e.status !== 'offboarded',
    );
    const activeDeptLeaves = await workforceStore.listLeaveRequests({
      departmentId: request.departmentId,
      statuses: ['pending', 'approved'],
    });
    const empById = new Map(deptMembers.map((e) => [e.id, e]));
    const overlappingNames: string[] = [];
    for (const other of activeDeptLeaves) {
      if (other.employeeId === request.employeeId) continue;
      if (hasDateKeyOverlap(other.dayKeys, request.dayKeys)) {
        const name = empById.get(other.employeeId)?.fullName;
        if (name && !overlappingNames.includes(name)) {
          overlappingNames.push(name);
        }
      }
    }
    const deptCount = deptMembers.length;
    const ratio = deptCount > 0 ? (overlappingNames.length + 1) / deptCount : 0;
    return {
      departmentCount: deptCount,
      overlappingCount: overlappingNames.length,
      overlappingNames,
      // Warn when at least 1 peer clashes in a small team (>=30%) or 2+ peers clash.
      hasWarning: overlappingNames.length >= 2 || (overlappingNames.length >= 1 && ratio >= 0.3),
    };
  }

  async function presentRequests(records: LeaveRequestRecord[]): Promise<LeaveRequestDto[]> {
    const [employees, departments, leaveTypes] = await Promise.all([
      orgStore.listEmployees(),
      orgStore.listDepartments(),
      orgStore.listLeaveTypes(),
    ]);
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));
    const ltMap = new Map(leaveTypes.map((l) => [l.id, l]));

    const results: LeaveRequestDto[] = [];
    for (const r of records) {
      const emp = empMap.get(r.employeeId);
      const lt = ltMap.get(r.leaveTypeId);
      const clash = await computeClashInfo(r, employees);
      results.push({
        id: r.id,
        employeeId: r.employeeId,
        employeeName: emp?.fullName,
        employeeCode: emp?.employeeCode,
        departmentName: r.departmentId ? (deptMap.get(r.departmentId) ?? null) : null,
        userId: r.userId,
        leaveTypeId: r.leaveTypeId,
        leaveTypeName: lt?.name ?? 'Leave',
        leaveTypeCode: lt?.code ?? 'LV',
        paid: lt?.paid ?? true,
        startDateKey: r.startDateKey,
        endDateKey: r.endDateKey,
        dayKeys: r.dayKeys,
        daysCount: r.daysCount,
        halfDay: r.halfDay,
        reason: r.reason,
        status: r.status,
        timeline: r.timeline.map((t) => ({
          status: t.status,
          actorRole: t.actorRole,
          note: t.note,
          at: t.at.toISOString(),
        })),
        clash,
        reviewNote: r.reviewNote,
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      });
    }
    return results;
  }

  // GET /api/leave/balances (own balances as paper tickets; Admin/HR may pass ?employeeId=)
  router.get('/balances', requirePermission('leave:read_own'), async (req, res, next) => {
    try {
      const canReadAll = hasPermission(req.authUser!.role, 'leave:read_all');
      const requestedEmpId =
        typeof req.query.employeeId === 'string' && req.query.employeeId
          ? req.query.employeeId
          : undefined;
      const year = Number(req.query.year ?? Number(toIstDateKey(nowFn()).slice(0, 4)));

      let employee: EmployeeRecord | null;
      if (canReadAll && requestedEmpId) {
        employee = await orgStore.findEmployeeById(requestedEmpId);
      } else {
        employee = await resolveActorEmployee(req.authUser!, orgStore);
        if (requestedEmpId && employee && requestedEmpId !== employee.id) {
          throw new AppError(403, 'FORBIDDEN', 'You can only view your own leave balances');
        }
      }

      if (!employee) {
        sendSuccess(req, res, { year, items: [], hasProfile: false });
        return;
      }

      const leaveTypes = await orgStore.listLeaveTypes();
      const items: LeaveBalanceDto[] = [];
      for (const lt of leaveTypes) {
        const bal = await workforceStore.getOrCreateBalance({
          employeeId: employee.id,
          leaveTypeId: lt.id,
          year,
          defaultAllocated: lt.annualQuota,
        });
        items.push({
          id: bal.id,
          employeeId: bal.employeeId,
          leaveTypeId: lt.id,
          leaveTypeCode: lt.code,
          leaveTypeName: lt.name,
          paid: lt.paid,
          year,
          allocated: bal.allocated,
          carriedForward: bal.carriedForward,
          used: bal.used,
          pending: bal.pending,
          available: lt.paid
            ? Math.max(0, bal.allocated + bal.carriedForward - bal.used - bal.pending)
            : Number.POSITIVE_INFINITY === 0
              ? 0
              : 999,
        });
      }
      sendSuccess(req, res, { year, items, hasProfile: true });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/leave/requests (excludes holidays & weekly offs, blocks overlaps & negative balance)
  router.post('/requests', requirePermission('leave:apply'), async (req, res, next) => {
    try {
      const input = leaveApplySchema.parse(req.body);
      const emp = await resolveActorEmployee(req.authUser!, orgStore);
      if (!emp) {
        throw new AppError(
          400,
          'EMPLOYEE_PROFILE_REQUIRED',
          'Ask HR to create your employee record before applying for leave.',
        );
      }

      const [leaveTypes, shifts, holidays] = await Promise.all([
        orgStore.listLeaveTypes(),
        orgStore.listShifts(),
        orgStore.listHolidays(),
      ]);
      const leaveType = leaveTypes.find((lt) => lt.id === input.leaveTypeId);
      if (!leaveType) {
        throw new AppError(404, 'LEAVE_TYPE_NOT_FOUND', 'Selected leave type was not found');
      }

      const shift = getEffectiveShift(shifts.find((s) => s.id === emp.shiftId));
      const holidaySet = new Set(
        holidays
          .filter((h) => !h.optional && (!h.locationId || h.locationId === emp.locationId))
          .map((h) => h.dateKey),
      );

      let calc;
      try {
        calc = calculateLeaveDayKeys({
          startDateKey: input.startDateKey,
          endDateKey: input.endDateKey,
          halfDay: input.halfDay,
          weeklyOffDays: shift.weeklyOffDays,
          holidayDateKeys: holidaySet,
        });
      } catch (err) {
        throw new AppError(400, 'INVALID_LEAVE_RANGE', (err as Error).message);
      }

      if (calc.daysCount === 0) {
        throw new AppError(
          400,
          'NO_WORKING_DAYS',
          'Selected dates fall entirely on holidays or weekly offs.',
        );
      }

      // Block overlapping pending/approved leave requests.
      const existing = await workforceStore.listLeaveRequests({
        employeeIds: [emp.id],
        statuses: ['pending', 'approved'],
      });
      if (existing.some((r) => hasDateKeyOverlap(r.dayKeys, calc.dayKeys))) {
        throw new AppError(
          409,
          'LEAVE_OVERLAP',
          'You already have a pending or approved leave request overlapping these dates.',
        );
      }

      // Enforce balance for paid leave (unpaid leave may exceed quota).
      const year = Number(input.startDateKey.slice(0, 4));
      const balance = await workforceStore.getOrCreateBalance({
        employeeId: emp.id,
        leaveTypeId: leaveType.id,
        year,
        defaultAllocated: leaveType.annualQuota,
      });
      if (leaveType.paid) {
        const available = balance.allocated + balance.carriedForward - balance.used - balance.pending;
        if (calc.daysCount > available) {
          throw new AppError(
            400,
            'INSUFFICIENT_BALANCE',
            `Requested ${calc.daysCount} day(s) exceeds available ${leaveType.code} balance (${available} day(s)).`,
          );
        }
      }

      await workforceStore.updateBalance(balance.id, {
        pending: balance.pending + calc.daysCount,
      });

      const created = await workforceStore.createLeaveRequest({
        employeeId: emp.id,
        userId: req.authUser!.id,
        reportingManagerId: emp.reportingManagerId,
        departmentId: emp.departmentId,
        leaveTypeId: leaveType.id,
        startDateKey: input.startDateKey,
        endDateKey: input.endDateKey,
        dayKeys: calc.dayKeys,
        daysCount: calc.daysCount,
        halfDay: input.halfDay,
        reason: input.reason,
        status: 'pending',
        timeline: [
          {
            status: 'pending',
            actorId: req.authUser!.id,
            actorRole: req.authUser!.role,
            note: `Applied for ${calc.daysCount} working day(s)`,
            at: nowFn(),
          },
        ],
      });

      const [presented] = await presentRequests([created]);
      sendSuccess(req, res, { request: presented }, 201);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/leave/requests (Admin/HR all; Employee own + direct reports as reporting manager)
  router.get('/requests', requirePermission('leave:read_own'), async (req, res, next) => {
    try {
      const canReadAll = hasPermission(req.authUser!.role, 'leave:read_all');
      const status =
        typeof req.query.status === 'string' && req.query.status
          ? (req.query.status as LeaveRequestStatus)
          : undefined;
      const requestedEmpId =
        typeof req.query.employeeId === 'string' && req.query.employeeId
          ? req.query.employeeId
          : undefined;

      let employeeIds: string[] | undefined;
      if (canReadAll) {
        employeeIds = requestedEmpId ? [requestedEmpId] : undefined;
      } else {
        const self = await resolveActorEmployee(req.authUser!, orgStore);
        if (!self) {
          sendSuccess(req, res, { items: [] });
          return;
        }
        const allEmps = await orgStore.listEmployees();
        const directReportIds = allEmps
          .filter((e) => e.reportingManagerId === self.id)
          .map((e) => e.id);
        const allowedSet = [self.id, ...directReportIds];
        if (requestedEmpId && !allowedSet.includes(requestedEmpId)) {
          throw new AppError(403, 'FORBIDDEN', 'You can only view your own or direct reports leave');
        }
        employeeIds = requestedEmpId ? [requestedEmpId] : allowedSet;
      }

      const raw = await workforceStore.listLeaveRequests({ employeeIds, status });
      sendSuccess(req, res, { items: await presentRequests(raw) });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/leave/requests/:id/cancel (employee cancels own pending request)
  router.post(
    '/requests/:id/cancel',
    requirePermission('leave:cancel_own'),
    async (req, res, next) => {
      try {
        const leave = await workforceStore.findLeaveRequestById(req.params.id ?? '');
        if (!leave) throw new AppError(404, 'NOT_FOUND', 'Leave request not found');
        if (leave.userId !== req.authUser!.id) {
          throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own leave request');
        }
        if (leave.status !== 'pending') {
          throw new AppError(409, 'NOT_PENDING', 'Only pending leave requests can be cancelled');
        }

        const year = Number(leave.startDateKey.slice(0, 4));
        const lt = (await orgStore.listLeaveTypes()).find((l) => l.id === leave.leaveTypeId);
        const bal = await workforceStore.getOrCreateBalance({
          employeeId: leave.employeeId,
          leaveTypeId: leave.leaveTypeId,
          year,
          defaultAllocated: lt?.annualQuota ?? 0,
        });
        await workforceStore.updateBalance(bal.id, {
          pending: Math.max(0, bal.pending - leave.daysCount),
        });

        const updated = await workforceStore.updateLeaveRequest(leave.id, {
          status: 'cancelled',
          timeline: [
            ...leave.timeline,
            {
              status: 'cancelled',
              actorId: req.authUser!.id,
              actorRole: req.authUser!.role,
              note: 'Cancelled by employee',
              at: nowFn(),
            },
          ],
        });
        const [presented] = await presentRequests([updated!]);
        sendSuccess(req, res, { request: presented });
      } catch (err) {
        next(err);
      }
    },
  );

  // POST /api/leave/requests/:id/decision (HR/Admin approve or reject; NO self-approval!)
  router.post(
    '/requests/:id/decision',
    requirePermission('leave:approve'),
    async (req, res, next) => {
      try {
        const input = leaveDecisionSchema.parse(req.body);
        const leave = await workforceStore.findLeaveRequestById(req.params.id ?? '');
        if (!leave) throw new AppError(404, 'NOT_FOUND', 'Leave request not found');
        if (leave.status !== 'pending') {
          throw new AppError(409, 'ALREADY_DECIDED', `Leave request is already ${leave.status}`);
        }
        if (leave.userId && isSelfApprovalBlocked(req.authUser!.id, leave.userId)) {
          throw new AppError(
            403,
            'SELF_APPROVAL_BLOCKED',
            'You cannot approve or reject your own leave request',
          );
        }

        const year = Number(leave.startDateKey.slice(0, 4));
        const lt = (await orgStore.listLeaveTypes()).find((l) => l.id === leave.leaveTypeId);
        const bal = await workforceStore.getOrCreateBalance({
          employeeId: leave.employeeId,
          leaveTypeId: leave.leaveTypeId,
          year,
          defaultAllocated: lt?.annualQuota ?? 0,
        });

        if (input.decision === 'approve') {
          await workforceStore.updateBalance(bal.id, {
            pending: Math.max(0, bal.pending - leave.daysCount),
            used: bal.used + leave.daysCount,
          });
          // Mark approved leave days on Attendance ledger.
          for (const key of leave.dayKeys) {
            const existingAtt = await workforceStore.findAttendance(leave.employeeId, key);
            if (!existingAtt) {
              await workforceStore.upsertAttendance(leave.employeeId, key, {
                userId: leave.userId,
                checkInAt: null,
                checkOutAt: null,
                breaks: [],
                breakMinutes: 0,
                totalWorkedMinutes: 0,
                lateMinutes: 0,
                overtimeMinutes: 0,
                status: 'leave',
                workMode: 'office',
                notes: `${lt?.code ?? 'Leave'} approved`,
                correctedBy: req.authUser!.id,
                correctionReason: null,
              });
            }
          }
        } else {
          await workforceStore.updateBalance(bal.id, {
            pending: Math.max(0, bal.pending - leave.daysCount),
          });
        }

        const nextStatus = input.decision === 'approve' ? 'approved' : 'rejected';
        const updated = await workforceStore.updateLeaveRequest(leave.id, {
          status: nextStatus,
          reviewedBy: req.authUser!.id,
          reviewedAt: nowFn(),
          reviewNote: input.reviewNote,
          timeline: [
            ...leave.timeline,
            {
              status: nextStatus,
              actorId: req.authUser!.id,
              actorRole: req.authUser!.role,
              note: input.reviewNote || (nextStatus === 'approved' ? 'Approved' : 'Rejected'),
              at: nowFn(),
            },
          ],
        });

        await authStore.createAuditLog({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: `leave.${nextStatus}`,
          targetType: 'LeaveRequest',
          targetId: leave.id,
          metadata: { employeeId: leave.employeeId, daysCount: leave.daysCount },
          ...auditMeta(req),
        });

        const [presented] = await presentRequests([updated!]);
        sendSuccess(req, res, { request: presented });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
