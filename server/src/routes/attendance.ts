import { Router, type Request } from 'express';
import {
  checkInSchema,
  checkOutSchema,
  correctionCreateSchema,
  correctionDecisionSchema,
  directCorrectionSchema,
  hasPermission,
  isSelfApprovalBlocked,
  type AttendanceCorrectionDto,
  type AttendanceDto,
  type CorrectionStatus,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import {
  evaluateAttendanceMetrics,
  getEffectiveShift,
  toIstDateKey,
} from '../domain/attendanceLeaveRules.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AuthStore, UserRecord } from '../services/authStore.js';
import type { EmployeeRecord, OrgStore } from '../services/orgStore.js';
import type {
  AttendanceCorrectionRecord,
  AttendanceRecord,
  WorkforceStore,
} from '../services/workforceStore.js';
import { sendSuccess } from '../utils/respond.js';

function auditMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.header('user-agent')?.slice(0, 200) ?? null,
    requestId: req.requestId ?? null,
  };
}

export async function resolveActorEmployee(
  user: UserRecord,
  orgStore: OrgStore,
): Promise<EmployeeRecord | null> {
  const all = await orgStore.listEmployees();
  const byUser = all.find((e) => e.userId === user.id);
  if (byUser) return byUser;
  const byEmail = all.find((e) => e.workEmail.toLowerCase() === user.email.toLowerCase());
  if (byEmail) {
    if (!byEmail.userId) {
      await orgStore.updateEmployee(byEmail.id, { userId: user.id });
    }
    return byEmail;
  }
  return null;
}

function toAttendanceDto(
  rec: AttendanceRecord,
  empMap?: Map<string, EmployeeRecord>,
): AttendanceDto {
  const emp = empMap?.get(rec.employeeId);
  return {
    id: rec.id,
    employeeId: rec.employeeId,
    employeeName: emp?.fullName,
    employeeCode: emp?.employeeCode,
    dateKey: rec.dateKey,
    checkInAt: rec.checkInAt ? rec.checkInAt.toISOString() : null,
    checkOutAt: rec.checkOutAt ? rec.checkOutAt.toISOString() : null,
    breaks: rec.breaks.map((b) => ({
      startAt: b.startAt.toISOString(),
      endAt: b.endAt ? b.endAt.toISOString() : null,
    })),
    isOnBreak: rec.breaks.some((b) => !b.endAt),
    breakMinutes: rec.breakMinutes,
    totalWorkedMinutes: rec.totalWorkedMinutes,
    lateMinutes: rec.lateMinutes,
    overtimeMinutes: rec.overtimeMinutes,
    status: rec.status,
    workMode: rec.workMode,
    notes: rec.notes,
    correctionReason: rec.correctionReason,
    createdAt: rec.createdAt.toISOString(),
    updatedAt: rec.updatedAt.toISOString(),
  };
}

function toCorrectionDto(
  rec: AttendanceCorrectionRecord,
  empMap?: Map<string, EmployeeRecord>,
): AttendanceCorrectionDto {
  const emp = empMap?.get(rec.employeeId);
  return {
    id: rec.id,
    employeeId: rec.employeeId,
    employeeName: emp?.fullName,
    employeeCode: emp?.employeeCode,
    userId: rec.userId,
    dateKey: rec.dateKey,
    requestedCheckInAt: rec.requestedCheckInAt ? rec.requestedCheckInAt.toISOString() : null,
    requestedCheckOutAt: rec.requestedCheckOutAt ? rec.requestedCheckOutAt.toISOString() : null,
    requestedWorkMode: rec.requestedWorkMode,
    reason: rec.reason,
    status: rec.status,
    reviewedBy: rec.reviewedBy,
    reviewedAt: rec.reviewedAt ? rec.reviewedAt.toISOString() : null,
    reviewNote: rec.reviewNote,
    createdAt: rec.createdAt.toISOString(),
  };
}

export function createAttendanceRouter(
  config: AppConfig,
  authStore: AuthStore,
  orgStore: OrgStore,
  workforceStore: WorkforceStore,
  nowFn: () => Date = () => new Date(),
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);
  router.use(authenticate);

  async function requireSelfEmployee(req: Request): Promise<EmployeeRecord> {
    const emp = await resolveActorEmployee(req.authUser!, orgStore);
    if (!emp) {
      throw new AppError(
        400,
        'EMPLOYEE_PROFILE_REQUIRED',
        'Ask HR to create your employee record (matching your work email) before tracking attendance.',
      );
    }
    return emp;
  }

  async function getShiftForEmployee(emp: EmployeeRecord) {
    if (!emp.shiftId) return getEffectiveShift(null);
    const shifts = await orgStore.listShifts();
    return getEffectiveShift(shifts.find((s) => s.id === emp.shiftId));
  }

  // GET /api/attendance/today
  router.get('/today', requirePermission('attendance:read_own'), async (req, res, next) => {
    try {
      const emp = await resolveActorEmployee(req.authUser!, orgStore);
      const now = nowFn();
      const dateKey = toIstDateKey(now);
      if (!emp) {
        sendSuccess(req, res, { dateKey, serverTimeUtc: now.toISOString(), record: null, hasProfile: false });
        return;
      }
      const record = await workforceStore.findAttendance(emp.id, dateKey);
      sendSuccess(req, res, {
        dateKey,
        serverTimeUtc: now.toISOString(),
        hasProfile: true,
        record: record ? toAttendanceDto(record) : null,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/attendance/check-in (SERVER time strictly decides timestamp)
  router.post('/check-in', requirePermission('attendance:read_own'), async (req, res, next) => {
    try {
      const input = checkInSchema.parse(req.body ?? {});
      const emp = await requireSelfEmployee(req);
      const now = nowFn();
      const dateKey = toIstDateKey(now);

      const existing = await workforceStore.findAttendance(emp.id, dateKey);
      if (existing?.checkInAt) {
        throw new AppError(409, 'ALREADY_CHECKED_IN', 'You have already checked in today');
      }

      const shift = await getShiftForEmployee(emp);
      const metrics = evaluateAttendanceMetrics({
        checkInAt: now,
        checkOutAt: null,
        breaks: [],
        workMode: input.workMode,
        shift,
        now,
      });

      const record = await workforceStore.upsertAttendance(emp.id, dateKey, {
        userId: req.authUser!.id,
        checkInAt: now,
        checkOutAt: null,
        breaks: [],
        ...metrics,
        workMode: input.workMode,
        notes: input.notes,
        correctedBy: null,
        correctionReason: null,
      });

      sendSuccess(req, res, { record: toAttendanceDto(record) }, 201);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/attendance/break/start
  router.post('/break/start', requirePermission('attendance:read_own'), async (req, res, next) => {
    try {
      const emp = await requireSelfEmployee(req);
      const now = nowFn();
      const dateKey = toIstDateKey(now);
      const existing = await workforceStore.findAttendance(emp.id, dateKey);
      if (!existing?.checkInAt) {
        throw new AppError(400, 'NOT_CHECKED_IN', 'Check in before starting a break');
      }
      if (existing.checkOutAt) {
        throw new AppError(400, 'ALREADY_CHECKED_OUT', 'Cannot start a break after check-out');
      }
      if (existing.breaks.some((b) => !b.endAt)) {
        throw new AppError(409, 'BREAK_ACTIVE', 'A break is already running');
      }

      const breaks = [...existing.breaks, { startAt: now, endAt: null }];
      const shift = await getShiftForEmployee(emp);
      const metrics = evaluateAttendanceMetrics({
        checkInAt: existing.checkInAt,
        checkOutAt: null,
        breaks,
        workMode: existing.workMode,
        shift,
        now,
      });

      const record = await workforceStore.upsertAttendance(emp.id, dateKey, {
        userId: existing.userId,
        checkInAt: existing.checkInAt,
        checkOutAt: null,
        breaks,
        ...metrics,
        workMode: existing.workMode,
        notes: existing.notes,
        correctedBy: existing.correctedBy,
        correctionReason: existing.correctionReason,
      });
      sendSuccess(req, res, { record: toAttendanceDto(record) });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/attendance/break/end
  router.post('/break/end', requirePermission('attendance:read_own'), async (req, res, next) => {
    try {
      const emp = await requireSelfEmployee(req);
      const now = nowFn();
      const dateKey = toIstDateKey(now);
      const existing = await workforceStore.findAttendance(emp.id, dateKey);
      if (!existing?.checkInAt || !existing.breaks.some((b) => !b.endAt)) {
        throw new AppError(400, 'NO_ACTIVE_BREAK', 'No active break to end');
      }

      const breaks = existing.breaks.map((b) => (b.endAt ? b : { ...b, endAt: now }));
      const shift = await getShiftForEmployee(emp);
      const metrics = evaluateAttendanceMetrics({
        checkInAt: existing.checkInAt,
        checkOutAt: existing.checkOutAt,
        breaks,
        workMode: existing.workMode,
        shift,
        now,
      });

      const record = await workforceStore.upsertAttendance(emp.id, dateKey, {
        userId: existing.userId,
        checkInAt: existing.checkInAt,
        checkOutAt: existing.checkOutAt,
        breaks,
        ...metrics,
        workMode: existing.workMode,
        notes: existing.notes,
        correctedBy: existing.correctedBy,
        correctionReason: existing.correctionReason,
      });
      sendSuccess(req, res, { record: toAttendanceDto(record) });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/attendance/check-out
  router.post('/check-out', requirePermission('attendance:read_own'), async (req, res, next) => {
    try {
      const input = checkOutSchema.parse(req.body ?? {});
      const emp = await requireSelfEmployee(req);
      const now = nowFn();
      const dateKey = toIstDateKey(now);
      const existing = await workforceStore.findAttendance(emp.id, dateKey);
      if (!existing?.checkInAt) {
        throw new AppError(400, 'NOT_CHECKED_IN', 'Check in before checking out');
      }
      if (existing.checkOutAt) {
        throw new AppError(409, 'ALREADY_CHECKED_OUT', 'You have already checked out today');
      }

      // Auto-close any active break at check-out time.
      const breaks = existing.breaks.map((b) => (b.endAt ? b : { ...b, endAt: now }));
      const shift = await getShiftForEmployee(emp);
      const metrics = evaluateAttendanceMetrics({
        checkInAt: existing.checkInAt,
        checkOutAt: now,
        breaks,
        workMode: existing.workMode,
        shift,
        now,
      });

      const record = await workforceStore.upsertAttendance(emp.id, dateKey, {
        userId: existing.userId,
        checkInAt: existing.checkInAt,
        checkOutAt: now,
        breaks,
        ...metrics,
        workMode: existing.workMode,
        notes: input.notes || existing.notes,
        correctedBy: existing.correctedBy,
        correctionReason: existing.correctionReason,
      });
      sendSuccess(req, res, { record: toAttendanceDto(record) });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/attendance/history (own records; Admin/HR can query any employeeId or dateKey)
  router.get('/history', requirePermission('attendance:read_own'), async (req, res, next) => {
    try {
      const canReadAll = hasPermission(req.authUser!.role, 'attendance:read_all');
      const requestedEmpId =
        typeof req.query.employeeId === 'string' && req.query.employeeId
          ? req.query.employeeId
          : undefined;
      const dateKey =
        typeof req.query.dateKey === 'string' && req.query.dateKey
          ? req.query.dateKey
          : undefined;

      let employeeId: string | undefined;
      if (canReadAll) {
        employeeId = requestedEmpId;
      } else {
        const self = await resolveActorEmployee(req.authUser!, orgStore);
        if (!self) {
          sendSuccess(req, res, { items: [] });
          return;
        }
        if (requestedEmpId && requestedEmpId !== self.id) {
          throw new AppError(403, 'FORBIDDEN', 'You can only view your own attendance history');
        }
        employeeId = self.id;
      }

      const [records, employees] = await Promise.all([
        workforceStore.listAttendance({ employeeId, dateKey }),
        orgStore.listEmployees(),
      ]);
      const empMap = new Map(employees.map((e) => [e.id, e]));
      sendSuccess(req, res, { items: records.map((r) => toAttendanceDto(r, empMap)) });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/attendance/corrections (employee requests correction)
  router.post(
    '/corrections',
    requirePermission('attendance:request_correction'),
    async (req, res, next) => {
      try {
        const input = correctionCreateSchema.parse(req.body);
        const emp = await requireSelfEmployee(req);
        const rec = await workforceStore.createCorrection({
          employeeId: emp.id,
          userId: req.authUser!.id,
          dateKey: input.dateKey,
          requestedCheckInAt: input.requestedCheckInIso ? new Date(input.requestedCheckInIso) : null,
          requestedCheckOutAt: input.requestedCheckOutIso
            ? new Date(input.requestedCheckOutIso)
            : null,
          requestedWorkMode: input.requestedWorkMode,
          reason: input.reason,
        });
        sendSuccess(req, res, { correction: toCorrectionDto(rec) }, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  // GET /api/attendance/corrections
  router.get('/corrections', requirePermission('attendance:read_own'), async (req, res, next) => {
    try {
      const canReadAll = hasPermission(req.authUser!.role, 'attendance:correct');
      const status =
        typeof req.query.status === 'string' && req.query.status
          ? (req.query.status as CorrectionStatus)
          : undefined;

      let employeeId: string | undefined;
      if (!canReadAll) {
        const self = await resolveActorEmployee(req.authUser!, orgStore);
        if (!self) {
          sendSuccess(req, res, { items: [] });
          return;
        }
        employeeId = self.id;
      }

      const [items, employees] = await Promise.all([
        workforceStore.listCorrections({ employeeId, status }),
        orgStore.listEmployees(),
      ]);
      const empMap = new Map(employees.map((e) => [e.id, e]));
      sendSuccess(req, res, { items: items.map((c) => toCorrectionDto(c, empMap)) });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/attendance/corrections/:id/decision (HR/Admin; NO self-approval!)
  router.post(
    '/corrections/:id/decision',
    requirePermission('attendance:correct'),
    async (req, res, next) => {
      try {
        const input = correctionDecisionSchema.parse(req.body);
        const corr = await workforceStore.findCorrectionById(req.params.id ?? '');
        if (!corr) throw new AppError(404, 'NOT_FOUND', 'Correction request not found');
        if (corr.status !== 'pending') {
          throw new AppError(409, 'ALREADY_DECIDED', `Correction is already ${corr.status}`);
        }
        if (corr.userId && isSelfApprovalBlocked(req.authUser!.id, corr.userId)) {
          throw new AppError(
            403,
            'SELF_APPROVAL_BLOCKED',
            'You cannot approve or reject your own attendance correction',
          );
        }

        const nextStatus = input.decision === 'approve' ? 'approved' : 'rejected';
        const updated = await workforceStore.updateCorrection(corr.id, {
          status: nextStatus,
          reviewedBy: req.authUser!.id,
          reviewedAt: nowFn(),
          reviewNote: input.reviewNote,
        });

        if (input.decision === 'approve') {
          const emp = await orgStore.findEmployeeById(corr.employeeId);
          const existing = await workforceStore.findAttendance(corr.employeeId, corr.dateKey);
          const checkIn = corr.requestedCheckInAt ?? existing?.checkInAt ?? null;
          const checkOut = corr.requestedCheckOutAt ?? existing?.checkOutAt ?? null;
          const shift = emp ? await getShiftForEmployee(emp) : getEffectiveShift(null);
          const metrics = checkIn
            ? evaluateAttendanceMetrics({
                checkInAt: checkIn,
                checkOutAt: checkOut,
                breaks: existing?.breaks ?? [],
                workMode: corr.requestedWorkMode,
                shift,
              })
            : {
                breakMinutes: 0,
                totalWorkedMinutes: 0,
                lateMinutes: 0,
                overtimeMinutes: 0,
                status: 'present' as const,
              };

          await workforceStore.upsertAttendance(corr.employeeId, corr.dateKey, {
            userId: corr.userId,
            checkInAt: checkIn,
            checkOutAt: checkOut,
            breaks: existing?.breaks ?? [],
            ...metrics,
            workMode: corr.requestedWorkMode,
            notes: existing?.notes ?? '',
            correctedBy: req.authUser!.id,
            correctionReason: corr.reason,
          });
        }

        await authStore.createAuditLog({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: `attendance.correction_${nextStatus}`,
          targetType: 'AttendanceCorrection',
          targetId: corr.id,
          metadata: { employeeId: corr.employeeId, dateKey: corr.dateKey },
          ...auditMeta(req),
        });

        sendSuccess(req, res, { correction: toCorrectionDto(updated!) });
      } catch (err) {
        next(err);
      }
    },
  );

  // POST /api/attendance/direct-correct (HR/Admin corrects with reason; NO self-correction!)
  router.post(
    '/direct-correct',
    requirePermission('attendance:correct'),
    async (req, res, next) => {
      try {
        const input = directCorrectionSchema.parse(req.body);
        const emp = await orgStore.findEmployeeById(input.employeeId);
        if (!emp) throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');
        if (emp.userId && isSelfApprovalBlocked(req.authUser!.id, emp.userId)) {
          throw new AppError(
            403,
            'SELF_APPROVAL_BLOCKED',
            'You cannot directly correct your own attendance record',
          );
        }

        const shift = await getShiftForEmployee(emp);
        const checkIn = input.checkInIso ? new Date(input.checkInIso) : null;
        const checkOut = input.checkOutIso ? new Date(input.checkOutIso) : null;
        const computed = checkIn
          ? evaluateAttendanceMetrics({
              checkInAt: checkIn,
              checkOutAt: checkOut,
              breaks: [],
              workMode: input.workMode,
              shift,
            })
          : {
              breakMinutes: 0,
              totalWorkedMinutes: 0,
              lateMinutes: 0,
              overtimeMinutes: 0,
            };

        const record = await workforceStore.upsertAttendance(emp.id, input.dateKey, {
          userId: emp.userId,
          checkInAt: checkIn,
          checkOutAt: checkOut,
          breaks: [],
          breakMinutes: computed.breakMinutes,
          totalWorkedMinutes: computed.totalWorkedMinutes,
          lateMinutes: computed.lateMinutes,
          overtimeMinutes: computed.overtimeMinutes,
          status: input.status,
          workMode: input.workMode,
          notes: '',
          correctedBy: req.authUser!.id,
          correctionReason: input.reason,
        });

        await authStore.createAuditLog({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'attendance.corrected_direct',
          targetType: 'Attendance',
          targetId: record.id,
          metadata: { employeeCode: emp.employeeCode, dateKey: input.dateKey, status: input.status },
          ...auditMeta(req),
        });

        sendSuccess(req, res, { record: toAttendanceDto(record) });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
