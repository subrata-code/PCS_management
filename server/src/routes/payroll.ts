import { Router, type Request } from 'express';
import {
  STATUTORY_WARNING,
  createPayrollRunSchema,
  hasPermission,
  isSelfApprovalBlocked,
  payrollSettingsSchema,
  salaryStructureSchema,
  type PayrollRunDto,
  type PayslipDto,
  type SalaryStructureDto,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { computePayslipNumbers, formatPayrollMonthLabel } from '../domain/payrollRules.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AuthStore } from '../services/authStore.js';
import type { OrgStore } from '../services/orgStore.js';
import type {
  PayrollRunRecord,
  PayrollStore,
  PayslipRecord,
  SalaryStructureRecord,
} from '../services/payrollStore.js';
import type { WorkforceStore } from '../services/workforceStore.js';
import { resolveActorEmployee } from './attendance.js';
import { sendSuccess } from '../utils/respond.js';

function auditMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.header('user-agent')?.slice(0, 200) ?? null,
    requestId: req.requestId ?? null,
  };
}

function toSalaryDto(rec: SalaryStructureRecord): SalaryStructureDto {
  const monthlyGross =
    rec.monthlyBasic + rec.hra + rec.specialAllowance + rec.otherAllowance + rec.bonus;
  return {
    id: rec.id,
    employeeId: rec.employeeId,
    effectiveFrom: rec.effectiveFrom,
    monthlyBasic: rec.monthlyBasic,
    hra: rec.hra,
    specialAllowance: rec.specialAllowance,
    otherAllowance: rec.otherAllowance,
    bonus: rec.bonus,
    tdsMonthlyOverride: rec.tdsMonthlyOverride,
    monthlyGross,
    annualCtcEstimate: monthlyGross * 12,
    updatedAt: rec.updatedAt.toISOString(),
  };
}

function toRunDto(rec: PayrollRunRecord): PayrollRunDto {
  return {
    id: rec.id,
    year: rec.year,
    month: rec.month,
    label: formatPayrollMonthLabel(rec.year, rec.month),
    status: rec.status,
    statutorySnapshot: rec.statutorySnapshot,
    totalGross: rec.totalGross,
    totalDeductions: rec.totalDeductions,
    totalNet: rec.totalNet,
    employeeCount: rec.employeeCount,
    disclaimer: STATUTORY_WARNING,
    lockedAt: rec.lockedAt ? rec.lockedAt.toISOString() : null,
    createdAt: rec.createdAt.toISOString(),
    updatedAt: rec.updatedAt.toISOString(),
  };
}

export function createPayrollRouter(
  config: AppConfig,
  authStore: AuthStore,
  orgStore: OrgStore,
  workforceStore: WorkforceStore,
  payrollStore: PayrollStore,
  nowFn: () => Date = () => new Date(),
): Router {
  const router = Router();
  const { authenticate, requirePermission, requireAnyPermission } = createAuthMiddleware(
    authStore,
    config,
  );
  router.use(authenticate);

  async function presentPayslips(records: PayslipRecord[]): Promise<PayslipDto[]> {
    const [employees, departments, designations, runs] = await Promise.all([
      orgStore.listEmployees(),
      orgStore.listDepartments(),
      orgStore.listDesignations(),
      payrollStore.listPayrollRuns(),
    ]);
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));
    const desigMap = new Map(designations.map((d) => [d.id, d.name]));
    const runMap = new Map(runs.map((r) => [r.id, r]));

    return records.map((p) => {
      const emp = empMap.get(p.employeeId);
      const run = runMap.get(p.payrollRunId);
      return {
        id: p.id,
        payrollRunId: p.payrollRunId,
        employeeId: p.employeeId,
        employeeCode: emp?.employeeCode ?? 'OP-0000',
        employeeName: emp?.fullName ?? 'Employee',
        departmentName: emp?.departmentId ? (deptMap.get(emp.departmentId) ?? null) : null,
        designationName: emp?.designationId ? (desigMap.get(emp.designationId) ?? null) : null,
        year: p.year,
        month: p.month,
        label: formatPayrollMonthLabel(p.year, p.month),
        earnings: p.earnings,
        deductions: p.deductions,
        grossEarnings: p.grossEarnings,
        totalDeductions: p.totalDeductions,
        netPay: p.netPay,
        totalDaysInMonth: p.totalDaysInMonth,
        lopDays: p.lopDays,
        paidDays: p.paidDays,
        disclaimer: STATUTORY_WARNING,
        payrollStatus: run?.status ?? 'draft',
        createdAt: p.createdAt.toISOString(),
      };
    });
  }

  // --- Statutory settings (configurable, NEVER hardcoded) ---
  router.get(
    '/settings',
    requireAnyPermission(['payroll:prepare', 'payroll:approve_lock']),
    async (req, res, next) => {
      try {
        const s = await payrollStore.getSettings();
        sendSuccess(req, res, {
          ...s,
          updatedAt: s.updatedAt ? s.updatedAt.toISOString() : null,
          disclaimer: STATUTORY_WARNING,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put('/settings', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const input = payrollSettingsSchema.parse(req.body);
      const saved = await payrollStore.saveSettings(input, req.authUser!.id);
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'payroll.settings_updated',
        targetType: 'PayrollSettings',
        metadata: { verifiedWithAccounts: saved.verifiedWithAccounts },
        ...auditMeta(req),
      });
      sendSuccess(req, res, {
        ...saved,
        updatedAt: saved.updatedAt ? saved.updatedAt.toISOString() : null,
        disclaimer: STATUTORY_WARNING,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- Salary structure (Admin full; HR edit; Employee own only; manager NEVER reads team salary!) ---
  router.get('/salaries', requirePermission('salary:read_all'), async (req, res, next) => {
    try {
      const list = await payrollStore.listSalaries();
      sendSuccess(req, res, { items: list.map(toSalaryDto) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/salaries/:employeeId', async (req, res, next) => {
    try {
      const empId = req.params.employeeId ?? '';
      const canReadAll = hasPermission(req.authUser!.role, 'salary:read_all');
      if (!canReadAll) {
        const self = await resolveActorEmployee(req.authUser!, orgStore);
        if (!self || self.id !== empId) {
          throw new AppError(403, 'SALARY_FORBIDDEN', 'You can only view your own salary structure');
        }
      }
      const sal = await payrollStore.findSalaryByEmployeeId(empId);
      sendSuccess(req, res, { salary: sal ? toSalaryDto(sal) : null });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/salaries',
    requireAnyPermission(['salary:manage', 'salary:edit']),
    async (req, res, next) => {
      try {
        const input = salaryStructureSchema.parse(req.body);
        const emp = await orgStore.findEmployeeById(input.employeeId);
        if (!emp) throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');
        if (emp.userId && isSelfApprovalBlocked(req.authUser!.id, emp.userId)) {
          throw new AppError(
            403,
            'SELF_APPROVAL_BLOCKED',
            'You cannot edit or approve your own salary structure',
          );
        }

        const saved = await payrollStore.upsertSalary(input, req.authUser!.id);
        await authStore.createAuditLog({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'salary.updated',
          targetType: 'SalaryStructure',
          targetId: saved.id,
          metadata: { employeeCode: emp.employeeCode, effectiveFrom: saved.effectiveFrom },
          ...auditMeta(req),
        });
        sendSuccess(req, res, { salary: toSalaryDto(saved) });
      } catch (err) {
        next(err);
      }
    },
  );

  // --- Payroll Runs: Draft -> Reviewed -> Approved -> Locked ---
  router.get(
    '/runs',
    requireAnyPermission(['payroll:prepare', 'payroll:approve_lock']),
    async (req, res, next) => {
      try {
        const runs = await payrollStore.listPayrollRuns();
        sendSuccess(req, res, { items: runs.map(toRunDto) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/runs/prepare', requirePermission('payroll:prepare'), async (req, res, next) => {
    try {
      const { year, month } = createPayrollRunSchema.parse(req.body);
      const existing = await payrollStore.findPayrollRunByPeriod(year, month);
      if (existing?.status === 'locked') {
        throw new AppError(
          409,
          'PAYROLL_LOCKED',
          `Payroll for ${formatPayrollMonthLabel(year, month)} is locked and cannot be edited.`,
        );
      }
      if (existing?.status === 'approved') {
        throw new AppError(
          409,
          'PAYROLL_APPROVED',
          'Approved payroll cannot be overwritten. Admin must manage locked/approved periods.',
        );
      }

      const [settings, employees, salaries, leaveTypes] = await Promise.all([
        payrollStore.getSettings(),
        orgStore.listEmployees(),
        payrollStore.listSalaries(),
        orgStore.listLeaveTypes(),
      ]);

      const activeEmps = employees.filter((e) => e.status !== 'offboarded');
      const salByEmp = new Map(salaries.map((s) => [s.employeeId, s]));
      const unpaidTypeIds = new Set(leaveTypes.filter((lt) => !lt.paid).map((lt) => lt.id));
      const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
      const approvedLeaves = await workforceStore.listLeaveRequests({
        status: 'approved',
        yearPrefix: String(year),
      });

      const snapshot = {
        pfEmployeePercent: settings.pfEmployeePercent,
        pfEmployerPercent: settings.pfEmployerPercent,
        pfWageCap: settings.pfWageCap,
        esiEmployeePercent: settings.esiEmployeePercent,
        esiGrossThreshold: settings.esiGrossThreshold,
        professionalTaxMonthly: settings.professionalTaxMonthly,
        tdsDefaultPercent: settings.tdsDefaultPercent,
        verifiedWithAccounts: settings.verifiedWithAccounts,
        notes: settings.notes,
      };

      const computedSlips: Array<Omit<PayslipRecord, 'id' | 'payrollRunId' | 'createdAt'>> = [];
      let totalGross = 0;
      let totalDeductions = 0;
      let totalNet = 0;

      for (const emp of activeEmps) {
        const structure = salByEmp.get(emp.id);
        if (!structure) continue;

        const lopDays = approvedLeaves
          .filter((l) => l.employeeId === emp.id && unpaidTypeIds.has(l.leaveTypeId))
          .reduce(
            (sum, l) => sum + l.dayKeys.filter((dk) => dk.startsWith(monthPrefix)).length * (l.halfDay ? 0.5 : 1),
            0,
          );

        const numbers = computePayslipNumbers({
          structure,
          settings: snapshot,
          year,
          month,
          lopDays,
        });

        totalGross += numbers.grossEarnings;
        totalDeductions += numbers.totalDeductions;
        totalNet += numbers.netPay;

        computedSlips.push({
          employeeId: emp.id,
          userId: emp.userId,
          year,
          month,
          ...numbers,
          disclaimer: STATUTORY_WARNING,
        });
      }

      const run = await payrollStore.upsertPayrollRun(year, month, {
        status: 'draft',
        statutorySnapshot: snapshot,
        totalGross: Math.round(totalGross * 100) / 100,
        totalDeductions: Math.round(totalDeductions * 100) / 100,
        totalNet: Math.round(totalNet * 100) / 100,
        employeeCount: computedSlips.length,
        preparedBy: req.authUser!.id,
        reviewedBy: null,
        approvedBy: null,
        lockedBy: null,
        lockedAt: null,
      });

      await payrollStore.replacePayslipsForRun(
        run.id,
        computedSlips.map((s) => ({ ...s, payrollRunId: run.id })),
      );

      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'payroll.prepared',
        targetType: 'PayrollRun',
        targetId: run.id,
        metadata: { year, month, employeeCount: run.employeeCount },
        ...auditMeta(req),
      });

      sendSuccess(req, res, { run: toRunDto(run) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.post('/runs/:id/review', requirePermission('payroll:prepare'), async (req, res, next) => {
    try {
      const run = await payrollStore.findPayrollRunById(req.params.id ?? '');
      if (!run) throw new AppError(404, 'NOT_FOUND', 'Payroll run not found');
      if (run.status === 'locked') throw new AppError(409, 'PAYROLL_LOCKED', 'Locked month cannot be edited');
      if (run.status !== 'draft') {
        throw new AppError(409, 'INVALID_TRANSITION', `Cannot review run in ${run.status} state`);
      }
      const updated = await payrollStore.updatePayrollRun(run.id, {
        status: 'reviewed',
        reviewedBy: req.authUser!.id,
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'payroll.reviewed',
        targetType: 'PayrollRun',
        targetId: run.id,
        metadata: { year: run.year, month: run.month },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { run: toRunDto(updated!) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/runs/:id/approve',
    requirePermission('payroll:approve_lock'),
    async (req, res, next) => {
      try {
        const run = await payrollStore.findPayrollRunById(req.params.id ?? '');
        if (!run) throw new AppError(404, 'NOT_FOUND', 'Payroll run not found');
        if (run.status === 'locked') throw new AppError(409, 'PAYROLL_LOCKED', 'Locked month cannot be edited');
        if (run.status !== 'reviewed') {
          throw new AppError(409, 'INVALID_TRANSITION', 'Only a reviewed payroll run can be approved');
        }
        const updated = await payrollStore.updatePayrollRun(run.id, {
          status: 'approved',
          approvedBy: req.authUser!.id,
        });
        await authStore.createAuditLog({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'payroll.approved',
          targetType: 'PayrollRun',
          targetId: run.id,
          metadata: { year: run.year, month: run.month },
          ...auditMeta(req),
        });
        sendSuccess(req, res, { run: toRunDto(updated!) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/runs/:id/lock',
    requirePermission('payroll:approve_lock'),
    async (req, res, next) => {
      try {
        const run = await payrollStore.findPayrollRunById(req.params.id ?? '');
        if (!run) throw new AppError(404, 'NOT_FOUND', 'Payroll run not found');
        if (run.status === 'locked') {
          throw new AppError(409, 'PAYROLL_LOCKED', 'Payroll run is already locked');
        }
        if (run.status !== 'approved') {
          throw new AppError(409, 'INVALID_TRANSITION', 'Only an approved payroll run can be locked');
        }
        const updated = await payrollStore.updatePayrollRun(run.id, {
          status: 'locked',
          lockedBy: req.authUser!.id,
          lockedAt: nowFn(),
        });
        await authStore.createAuditLog({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'payroll.locked',
          targetType: 'PayrollRun',
          targetId: run.id,
          metadata: { year: run.year, month: run.month },
          ...auditMeta(req),
        });
        sendSuccess(req, res, { run: toRunDto(updated!) });
      } catch (err) {
        next(err);
      }
    },
  );

  // --- Payslips (Admin/HR all; Employee own ONLY) ---
  router.get('/payslips', requirePermission('payroll:read_own'), async (req, res, next) => {
    try {
      const canSeeAll =
        hasPermission(req.authUser!.role, 'payroll:prepare') ||
        hasPermission(req.authUser!.role, 'payroll:approve_lock');
      const runId =
        typeof req.query.payrollRunId === 'string' && req.query.payrollRunId
          ? req.query.payrollRunId
          : undefined;
      const requestedEmpId =
        typeof req.query.employeeId === 'string' && req.query.employeeId
          ? req.query.employeeId
          : undefined;

      let employeeId: string | undefined;
      if (canSeeAll) {
        employeeId = requestedEmpId;
      } else {
        const self = await resolveActorEmployee(req.authUser!, orgStore);
        if (!self) {
          sendSuccess(req, res, { items: [] });
          return;
        }
        if (requestedEmpId && requestedEmpId !== self.id) {
          throw new AppError(403, 'FORBIDDEN', 'You can only view your own payslips');
        }
        employeeId = self.id;
      }

      const raw = await payrollStore.listPayslips({ payrollRunId: runId, employeeId });
      sendSuccess(req, res, { items: await presentPayslips(raw) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
