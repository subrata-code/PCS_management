import { Router, type Request } from 'express';
import {
  csvEmployeeRowSchema,
  departmentSchema,
  designationSchema,
  employeeCreateSchema,
  employeeUpdateSchema,
  hasPermission,
  holidaySchema,
  leaveTypeSchema,
  locationSchema,
  offboardEmployeeSchema,
  shiftSchema,
  type CsvImportPreviewRow,
  type EmployeeDirectoryDto,
  type EmployeeProfileDto,
  type EmployeeStatus,
  type EmploymentType,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { encryptField } from '../security/crypto.js';
import type { AuthStore } from '../services/authStore.js';
import type { EmployeeRecord, OrgStore } from '../services/orgStore.js';
import { parseCsv } from '../utils/csv.js';
import { sendSuccess } from '../utils/respond.js';

function auditMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.header('user-agent')?.slice(0, 200) ?? null,
    requestId: req.requestId ?? null,
  };
}

function maskFromLast4(last4: string | null, maskLen = 6): string | null {
  if (!last4) return null;
  return `${'•'.repeat(maskLen)}${last4}`;
}

function normalizeTail(value: string): string {
  return value.replace(/\s+/g, '').slice(-4);
}

interface LookupMaps {
  departments: Map<string, string>;
  designations: Map<string, string>;
  locations: Map<string, string>;
  shifts: Map<string, string>;
  employees: Map<string, string>;
}

async function buildLookupMaps(orgStore: OrgStore): Promise<LookupMaps> {
  const [depts, desigs, locs, shifts, emps] = await Promise.all([
    orgStore.listDepartments(),
    orgStore.listDesignations(),
    orgStore.listLocations(),
    orgStore.listShifts(),
    orgStore.listEmployees(),
  ]);
  return {
    departments: new Map(depts.map((d) => [d.id, d.name])),
    designations: new Map(desigs.map((d) => [d.id, d.name])),
    locations: new Map(locs.map((l) => [l.id, l.name])),
    shifts: new Map(shifts.map((s) => [s.id, s.name])),
    employees: new Map(emps.map((e) => [e.id, e.fullName])),
  };
}

function toDirectoryDto(emp: EmployeeRecord, maps: LookupMaps): EmployeeDirectoryDto {
  return {
    id: emp.id,
    employeeCode: emp.employeeCode,
    fullName: emp.fullName,
    workEmail: emp.workEmail,
    departmentId: emp.departmentId,
    departmentName: emp.departmentId ? (maps.departments.get(emp.departmentId) ?? null) : null,
    designationId: emp.designationId,
    designationName: emp.designationId ? (maps.designations.get(emp.designationId) ?? null) : null,
    locationId: emp.locationId,
    locationName: emp.locationId ? (maps.locations.get(emp.locationId) ?? null) : null,
    reportingManagerId: emp.reportingManagerId,
    reportingManagerName: emp.reportingManagerId
      ? (maps.employees.get(emp.reportingManagerId) ?? null)
      : null,
    employmentType: emp.employmentType,
    status: emp.status,
    joinedOn: emp.joinedOn,
  };
}

function toProfileDto(
  emp: EmployeeRecord,
  maps: LookupMaps,
  includePrivate: boolean,
): EmployeeProfileDto {
  const base = toDirectoryDto(emp, maps);
  if (!includePrivate) {
    return {
      ...base,
      isWorkDetailsOnly: true,
      shiftId: emp.shiftId,
      shiftName: emp.shiftId ? (maps.shifts.get(emp.shiftId) ?? null) : null,
      probationEndsOn: null,
      offboardedAt: null,
      offboardReason: null,
      createdAt: emp.createdAt.toISOString(),
      updatedAt: emp.updatedAt.toISOString(),
    };
  }
  return {
    ...base,
    isWorkDetailsOnly: false,
    shiftId: emp.shiftId,
    shiftName: emp.shiftId ? (maps.shifts.get(emp.shiftId) ?? null) : null,
    probationEndsOn: emp.probationEndsOn,
    offboardedAt: emp.offboardedAt,
    offboardReason: emp.offboardReason,
    phone: emp.phone,
    personalEmail: emp.personalEmail,
    dateOfBirth: emp.dateOfBirth,
    address: emp.address,
    emergencyContactName: emp.emergencyContactName,
    emergencyContactPhone: emp.emergencyContactPhone,
    panMasked: maskFromLast4(emp.panLast4, 6),
    aadhaarMasked: maskFromLast4(emp.aadhaarLast4, 8),
    bankAccountMasked: maskFromLast4(emp.bankAccountLast4, 8),
    bankIfsc: emp.bankIfsc,
    bankName: emp.bankName,
    createdAt: emp.createdAt.toISOString(),
    updatedAt: emp.updatedAt.toISOString(),
  };
}

export function createOrgRouter(
  config: AppConfig,
  authStore: AuthStore,
  orgStore: OrgStore,
): Router {
  const router = Router();
  const { authenticate, requirePermission, requireAnyPermission } = createAuthMiddleware(
    authStore,
    config,
  );
  router.use(authenticate);

  const log = (req: Request, action: string, targetType: string, targetId: string, metadata?: Record<string, unknown>) =>
    authStore.createAuditLog({
      actorId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action,
      targetType,
      targetId,
      metadata,
      ...auditMeta(req),
    });

  // --- Departments (Admin full; HR create/edit; Employee view) ---
  router.get('/departments', requirePermission('org:read'), async (req, res, next) => {
    try {
      sendSuccess(req, res, { items: await orgStore.listDepartments() });
    } catch (err) {
      next(err);
    }
  });
  router.post(
    '/departments',
    requireAnyPermission(['org:manage', 'org:edit']),
    async (req, res, next) => {
      try {
        const input = departmentSchema.parse(req.body);
        const item = await orgStore.createDepartment(input, req.authUser!.id);
        await log(req, 'org.department_created', 'Department', item.id, { code: item.code });
        sendSuccess(req, res, { item }, 201);
      } catch (err) {
        next(err);
      }
    },
  );
  router.patch(
    '/departments/:id',
    requireAnyPermission(['org:manage', 'org:edit']),
    async (req, res, next) => {
      try {
        const input = departmentSchema.partial().parse(req.body);
        const item = await orgStore.updateDepartment(req.params.id ?? '', input);
        if (!item) throw new AppError(404, 'NOT_FOUND', 'Department not found');
        await log(req, 'org.department_updated', 'Department', item.id, { code: item.code });
        sendSuccess(req, res, { item });
      } catch (err) {
        next(err);
      }
    },
  );
  router.delete('/departments/:id', requirePermission('org:manage'), async (req, res, next) => {
    try {
      const ok = await orgStore.deleteDepartment(req.params.id ?? '');
      if (!ok) throw new AppError(404, 'NOT_FOUND', 'Department not found');
      await log(req, 'org.department_deleted', 'Department', req.params.id ?? '');
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // --- Designations (Admin full; HR create/edit; Employee view) ---
  router.get('/designations', requirePermission('org:read'), async (req, res, next) => {
    try {
      sendSuccess(req, res, { items: await orgStore.listDesignations() });
    } catch (err) {
      next(err);
    }
  });
  router.post(
    '/designations',
    requireAnyPermission(['org:manage', 'org:edit']),
    async (req, res, next) => {
      try {
        const input = designationSchema.parse(req.body);
        const item = await orgStore.createDesignation(input, req.authUser!.id);
        await log(req, 'org.designation_created', 'Designation', item.id, { code: item.code });
        sendSuccess(req, res, { item }, 201);
      } catch (err) {
        next(err);
      }
    },
  );
  router.patch(
    '/designations/:id',
    requireAnyPermission(['org:manage', 'org:edit']),
    async (req, res, next) => {
      try {
        const input = designationSchema.partial().parse(req.body);
        const item = await orgStore.updateDesignation(req.params.id ?? '', input);
        if (!item) throw new AppError(404, 'NOT_FOUND', 'Designation not found');
        await log(req, 'org.designation_updated', 'Designation', item.id, { code: item.code });
        sendSuccess(req, res, { item });
      } catch (err) {
        next(err);
      }
    },
  );
  router.delete('/designations/:id', requirePermission('org:manage'), async (req, res, next) => {
    try {
      const ok = await orgStore.deleteDesignation(req.params.id ?? '');
      if (!ok) throw new AppError(404, 'NOT_FOUND', 'Designation not found');
      await log(req, 'org.designation_deleted', 'Designation', req.params.id ?? '');
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // --- Locations (Admin write; all read) ---
  router.get('/locations', requirePermission('org:read'), async (req, res, next) => {
    try {
      sendSuccess(req, res, { items: await orgStore.listLocations() });
    } catch (err) {
      next(err);
    }
  });
  router.post('/locations', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const input = locationSchema.parse(req.body);
      const item = await orgStore.createLocation(input, req.authUser!.id);
      await log(req, 'org.location_created', 'Location', item.id, { code: item.code });
      sendSuccess(req, res, { item }, 201);
    } catch (err) {
      next(err);
    }
  });
  router.patch('/locations/:id', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const input = locationSchema.partial().parse(req.body);
      const item = await orgStore.updateLocation(req.params.id ?? '', input);
      if (!item) throw new AppError(404, 'NOT_FOUND', 'Location not found');
      await log(req, 'org.location_updated', 'Location', item.id, { code: item.code });
      sendSuccess(req, res, { item });
    } catch (err) {
      next(err);
    }
  });
  router.delete('/locations/:id', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const ok = await orgStore.deleteLocation(req.params.id ?? '');
      if (!ok) throw new AppError(404, 'NOT_FOUND', 'Location not found');
      await log(req, 'org.location_deleted', 'Location', req.params.id ?? '');
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // --- Shifts (Admin write; all read) ---
  router.get('/shifts', requirePermission('org:read'), async (req, res, next) => {
    try {
      sendSuccess(req, res, { items: await orgStore.listShifts() });
    } catch (err) {
      next(err);
    }
  });
  router.post('/shifts', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const input = shiftSchema.parse(req.body);
      const item = await orgStore.createShift(input, req.authUser!.id);
      await log(req, 'org.shift_created', 'Shift', item.id, { code: item.code });
      sendSuccess(req, res, { item }, 201);
    } catch (err) {
      next(err);
    }
  });
  router.patch('/shifts/:id', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const input = shiftSchema.partial().parse(req.body);
      const item = await orgStore.updateShift(req.params.id ?? '', input);
      if (!item) throw new AppError(404, 'NOT_FOUND', 'Shift not found');
      await log(req, 'org.shift_updated', 'Shift', item.id, { code: item.code });
      sendSuccess(req, res, { item });
    } catch (err) {
      next(err);
    }
  });
  router.delete('/shifts/:id', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const ok = await orgStore.deleteShift(req.params.id ?? '');
      if (!ok) throw new AppError(404, 'NOT_FOUND', 'Shift not found');
      await log(req, 'org.shift_deleted', 'Shift', req.params.id ?? '');
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // --- Holidays (Admin write; all read) ---
  router.get('/holidays', requirePermission('org:read'), async (req, res, next) => {
    try {
      sendSuccess(req, res, { items: await orgStore.listHolidays() });
    } catch (err) {
      next(err);
    }
  });
  router.post('/holidays', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const input = holidaySchema.parse(req.body);
      const item = await orgStore.createHoliday(input, req.authUser!.id);
      await log(req, 'org.holiday_created', 'Holiday', item.id, { dateKey: item.dateKey });
      sendSuccess(req, res, { item }, 201);
    } catch (err) {
      next(err);
    }
  });
  router.patch('/holidays/:id', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const input = holidaySchema.partial().parse(req.body);
      const item = await orgStore.updateHoliday(req.params.id ?? '', input);
      if (!item) throw new AppError(404, 'NOT_FOUND', 'Holiday not found');
      await log(req, 'org.holiday_updated', 'Holiday', item.id, { dateKey: item.dateKey });
      sendSuccess(req, res, { item });
    } catch (err) {
      next(err);
    }
  });
  router.delete('/holidays/:id', requirePermission('settings:manage'), async (req, res, next) => {
    try {
      const ok = await orgStore.deleteHoliday(req.params.id ?? '');
      if (!ok) throw new AppError(404, 'NOT_FOUND', 'Holiday not found');
      await log(req, 'org.holiday_deleted', 'Holiday', req.params.id ?? '');
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // --- Leave Types (Admin policy write; all read) ---
  router.get('/leave-types', requirePermission('org:read'), async (req, res, next) => {
    try {
      sendSuccess(req, res, { items: await orgStore.listLeaveTypes() });
    } catch (err) {
      next(err);
    }
  });
  router.post('/leave-types', requirePermission('leave:set_policy'), async (req, res, next) => {
    try {
      const input = leaveTypeSchema.parse(req.body);
      const item = await orgStore.createLeaveType(input, req.authUser!.id);
      await log(req, 'org.leave_type_created', 'LeaveType', item.id, { code: item.code });
      sendSuccess(req, res, { item }, 201);
    } catch (err) {
      next(err);
    }
  });
  router.patch('/leave-types/:id', requirePermission('leave:set_policy'), async (req, res, next) => {
    try {
      const input = leaveTypeSchema.partial().parse(req.body);
      const item = await orgStore.updateLeaveType(req.params.id ?? '', input);
      if (!item) throw new AppError(404, 'NOT_FOUND', 'Leave type not found');
      await log(req, 'org.leave_type_updated', 'LeaveType', item.id, { code: item.code });
      sendSuccess(req, res, { item });
    } catch (err) {
      next(err);
    }
  });
  router.delete('/leave-types/:id', requirePermission('leave:set_policy'), async (req, res, next) => {
    try {
      const ok = await orgStore.deleteLeaveType(req.params.id ?? '');
      if (!ok) throw new AppError(404, 'NOT_FOUND', 'Leave type not found');
      await log(req, 'org.leave_type_deleted', 'LeaveType', req.params.id ?? '');
      sendSuccess(req, res, { deleted: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createEmployeesRouter(
  config: AppConfig,
  authStore: AuthStore,
  orgStore: OrgStore,
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);
  router.use(authenticate);

  async function validateCsvBatch(csvText: string) {
    const parsed = parseCsv(csvText);
    if (parsed.rows.length === 0) {
      throw new AppError(400, 'EMPTY_CSV', 'CSV file has no data rows');
    }
    if (parsed.rows.length > 500) {
      throw new AppError(400, 'CSV_TOO_LARGE', 'Import at most 500 rows per batch');
    }

    const [depts, desigs, locs, shifts, existingEmps] = await Promise.all([
      orgStore.listDepartments(),
      orgStore.listDesignations(),
      orgStore.listLocations(),
      orgStore.listShifts(),
      orgStore.listEmployees(),
    ]);

    const deptByCode = new Map(depts.map((d) => [d.code.toUpperCase(), d.id]));
    const desigByCode = new Map(desigs.map((d) => [d.code.toUpperCase(), d.id]));
    const locByCode = new Map(locs.map((l) => [l.code.toUpperCase(), l.id]));
    const shiftByCode = new Map(shifts.map((s) => [s.code.toUpperCase(), s.id]));
    const existingCodes = new Set(existingEmps.map((e) => e.employeeCode.toUpperCase()));
    const existingEmails = new Set(existingEmps.map((e) => e.workEmail.toLowerCase()));
    const seenCodes = new Set<string>();
    const seenEmails = new Set<string>();

    const previewRows: CsvImportPreviewRow[] = [];
    const resolvedValid: Array<{
      employeeCode: string;
      fullName: string;
      workEmail: string;
      departmentId: string | null;
      designationId: string | null;
      locationId: string | null;
      shiftId: string | null;
      employmentType: EmploymentType;
      status: EmployeeStatus;
      joinedOn: string;
      phone: string;
    }> = [];

    for (const row of parsed.rows) {
      const check = csvEmployeeRowSchema.safeParse({
        employeeCode: row.values.employeeCode ?? '',
        fullName: row.values.fullName ?? '',
        workEmail: row.values.workEmail ?? '',
        departmentCode: row.values.departmentCode ?? '',
        designationCode: row.values.designationCode ?? '',
        locationCode: row.values.locationCode ?? '',
        shiftCode: row.values.shiftCode ?? '',
        employmentType: row.values.employmentType || undefined,
        status: row.values.status || undefined,
        joinedOn: row.values.joinedOn ?? '',
        phone: row.values.phone ?? '',
      });

      const errors: string[] = [];
      if (!check.success) {
        errors.push(...check.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
        previewRows.push({ rowNumber: row.rowNumber, valid: false, data: row.values as never, errors });
        continue;
      }

      const d = check.data;
      if (existingCodes.has(d.employeeCode) || seenCodes.has(d.employeeCode)) {
        errors.push(`Duplicate employeeCode: ${d.employeeCode}`);
      }
      if (existingEmails.has(d.workEmail) || seenEmails.has(d.workEmail)) {
        errors.push(`Duplicate workEmail: ${d.workEmail}`);
      }

      const departmentId = d.departmentCode ? (deptByCode.get(d.departmentCode) ?? null) : null;
      if (d.departmentCode && !departmentId) {
        errors.push(`Unknown departmentCode: ${d.departmentCode}`);
      }
      const designationId = d.designationCode ? (desigByCode.get(d.designationCode) ?? null) : null;
      if (d.designationCode && !designationId) {
        errors.push(`Unknown designationCode: ${d.designationCode}`);
      }
      const locationId = d.locationCode ? (locByCode.get(d.locationCode) ?? null) : null;
      if (d.locationCode && !locationId) {
        errors.push(`Unknown locationCode: ${d.locationCode}`);
      }
      const shiftId = d.shiftCode ? (shiftByCode.get(d.shiftCode) ?? null) : null;
      if (d.shiftCode && !shiftId) {
        errors.push(`Unknown shiftCode: ${d.shiftCode}`);
      }

      if (errors.length > 0) {
        previewRows.push({ rowNumber: row.rowNumber, valid: false, data: d, errors });
        continue;
      }

      seenCodes.add(d.employeeCode);
      seenEmails.add(d.workEmail);
      previewRows.push({ rowNumber: row.rowNumber, valid: true, data: d, errors: [] });
      resolvedValid.push({
        employeeCode: d.employeeCode,
        fullName: d.fullName,
        workEmail: d.workEmail,
        departmentId,
        designationId,
        locationId,
        shiftId,
        employmentType: d.employmentType,
        status: d.status,
        joinedOn: d.joinedOn,
        phone: d.phone,
      });
    }

    return { previewRows, resolvedValid };
  }

  // POST /api/employees/import/preview
  router.post('/import/preview', requirePermission('employees:manage'), async (req, res, next) => {
    try {
      const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
      if (!csvText.trim()) throw new AppError(400, 'EMPTY_CSV', 'Provide CSV content to preview');
      const { previewRows, resolvedValid } = await validateCsvBatch(csvText);
      sendSuccess(req, res, {
        totalRows: previewRows.length,
        validCount: resolvedValid.length,
        errorCount: previewRows.length - resolvedValid.length,
        rows: previewRows,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/employees/import/commit
  router.post('/import/commit', requirePermission('employees:manage'), async (req, res, next) => {
    try {
      const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
      if (!csvText.trim()) throw new AppError(400, 'EMPTY_CSV', 'Provide CSV content to import');
      const { previewRows, resolvedValid } = await validateCsvBatch(csvText);

      const createdCodes: string[] = [];
      for (const row of resolvedValid) {
        const emp = await orgStore.createEmployee({
          employeeCode: row.employeeCode,
          fullName: row.fullName,
          workEmail: row.workEmail,
          departmentId: row.departmentId,
          designationId: row.designationId,
          locationId: row.locationId,
          shiftId: row.shiftId,
          reportingManagerId: null,
          employmentType: row.employmentType,
          status: row.status,
          joinedOn: row.joinedOn,
          probationEndsOn: null,
          phone: row.phone,
          personalEmail: '',
          dateOfBirth: null,
          address: '',
          emergencyContactName: '',
          emergencyContactPhone: '',
          panEncrypted: null,
          panLast4: null,
          aadhaarEncrypted: null,
          aadhaarLast4: null,
          bankAccountEncrypted: null,
          bankAccountLast4: null,
          bankIfsc: '',
          bankName: '',
          createdBy: req.authUser!.id,
        });
        createdCodes.push(emp.employeeCode);
      }

      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'employee.bulk_imported',
        targetType: 'Employee',
        metadata: {
          importedCount: createdCodes.length,
          skippedCount: previewRows.length - createdCodes.length,
        },
        ...auditMeta(req),
      });

      sendSuccess(
        req,
        res,
        {
          importedCount: createdCodes.length,
          skippedCount: previewRows.length - createdCodes.length,
          createdCodes,
        },
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  // GET /api/employees (search & filter; Employee sees directory work details only)
  router.get('/', requirePermission('employees:read_directory'), async (req, res, next) => {
    try {
      const canSeeAll = hasPermission(req.authUser!.role, 'employees:read_all');
      const filter = {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        departmentId:
          typeof req.query.departmentId === 'string' && req.query.departmentId
            ? req.query.departmentId
            : undefined,
        locationId:
          typeof req.query.locationId === 'string' && req.query.locationId
            ? req.query.locationId
            : undefined,
        status:
          typeof req.query.status === 'string' && req.query.status
            ? (req.query.status as EmployeeStatus)
            : undefined,
        employmentType:
          typeof req.query.employmentType === 'string' && req.query.employmentType
            ? (req.query.employmentType as EmploymentType)
            : undefined,
      };

      const [employees, maps] = await Promise.all([
        orgStore.listEmployees(filter),
        buildLookupMaps(orgStore),
      ]);

      const visible = canSeeAll
        ? employees
        : employees.filter((e) => e.status !== 'offboarded');

      sendSuccess(req, res, { items: visible.map((e) => toDirectoryDto(e, maps)) });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/employees/:id (Admin/HR full masked profile; Employee self or work-details-only)
  router.get('/:id', requirePermission('employees:read_directory'), async (req, res, next) => {
    try {
      const emp = await orgStore.findEmployeeById(req.params.id ?? '');
      if (!emp) throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');

      const canReadAll = hasPermission(req.authUser!.role, 'employees:read_all');
      const isSelf = emp.userId === req.authUser!.id;

      if (!canReadAll && !isSelf && emp.status === 'offboarded') {
        throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');
      }

      const maps = await buildLookupMaps(orgStore);
      sendSuccess(req, res, {
        employee: toProfileDto(emp, maps, canReadAll || isSelf),
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/employees
  router.post('/', requirePermission('employees:manage'), async (req, res, next) => {
    try {
      const input = employeeCreateSchema.parse(req.body);
      if (await orgStore.findEmployeeByCode(input.employeeCode)) {
        throw new AppError(409, 'CODE_EXISTS', `Employee code ${input.employeeCode} already exists`);
      }
      if (await orgStore.findEmployeeByEmail(input.workEmail)) {
        throw new AppError(409, 'EMAIL_EXISTS', `Work email ${input.workEmail} already exists`);
      }

      const emp = await orgStore.createEmployee({
        employeeCode: input.employeeCode,
        fullName: input.fullName,
        workEmail: input.workEmail,
        departmentId: input.departmentId ?? null,
        designationId: input.designationId ?? null,
        shiftId: input.shiftId ?? null,
        locationId: input.locationId ?? null,
        reportingManagerId: input.reportingManagerId ?? null,
        employmentType: input.employmentType,
        status: input.status,
        joinedOn: input.joinedOn,
        probationEndsOn: input.probationEndsOn ?? null,
        phone: input.phone,
        personalEmail: input.personalEmail,
        dateOfBirth: input.dateOfBirth ?? null,
        address: input.address,
        emergencyContactName: input.emergencyContactName,
        emergencyContactPhone: input.emergencyContactPhone,
        panEncrypted: input.panNumber ? encryptField(input.panNumber, config.dataEncryptionKey) : null,
        panLast4: input.panNumber ? normalizeTail(input.panNumber) : null,
        aadhaarEncrypted: input.aadhaarNumber
          ? encryptField(input.aadhaarNumber.replace(/\s+/g, ''), config.dataEncryptionKey)
          : null,
        aadhaarLast4: input.aadhaarNumber ? normalizeTail(input.aadhaarNumber) : null,
        bankAccountEncrypted: input.bankAccountNumber
          ? encryptField(input.bankAccountNumber, config.dataEncryptionKey)
          : null,
        bankAccountLast4: input.bankAccountNumber ? normalizeTail(input.bankAccountNumber) : null,
        bankIfsc: input.bankIfsc,
        bankName: input.bankName,
        createdBy: req.authUser!.id,
      });

      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'employee.created',
        targetType: 'Employee',
        targetId: emp.id,
        metadata: { employeeCode: emp.employeeCode, workEmail: emp.workEmail },
        ...auditMeta(req),
      });

      const maps = await buildLookupMaps(orgStore);
      sendSuccess(req, res, { employee: toProfileDto(emp, maps, true) }, 201);
    } catch (err) {
      next(err);
    }
  });

  // PATCH /api/employees/:id
  router.patch('/:id', requirePermission('employees:manage'), async (req, res, next) => {
    try {
      const targetId = req.params.id ?? '';
      const existing = await orgStore.findEmployeeById(targetId);
      if (!existing) throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');

      const input = employeeUpdateSchema.parse(req.body);
      if (input.reportingManagerId === targetId) {
        throw new AppError(400, 'INVALID_MANAGER', 'An employee cannot report to themselves');
      }

      const patch: Partial<EmployeeRecord> = {
        ...(input.employeeCode !== undefined ? { employeeCode: input.employeeCode } : {}),
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.workEmail !== undefined ? { workEmail: input.workEmail } : {}),
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        ...(input.designationId !== undefined ? { designationId: input.designationId } : {}),
        ...(input.shiftId !== undefined ? { shiftId: input.shiftId } : {}),
        ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
        ...(input.reportingManagerId !== undefined
          ? { reportingManagerId: input.reportingManagerId }
          : {}),
        ...(input.employmentType !== undefined ? { employmentType: input.employmentType } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.joinedOn !== undefined ? { joinedOn: input.joinedOn } : {}),
        ...(input.probationEndsOn !== undefined ? { probationEndsOn: input.probationEndsOn } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.personalEmail !== undefined ? { personalEmail: input.personalEmail } : {}),
        ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.emergencyContactName !== undefined
          ? { emergencyContactName: input.emergencyContactName }
          : {}),
        ...(input.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: input.emergencyContactPhone }
          : {}),
        ...(input.bankIfsc !== undefined ? { bankIfsc: input.bankIfsc } : {}),
        ...(input.bankName !== undefined ? { bankName: input.bankName } : {}),
      };

      if (input.panNumber) {
        patch.panEncrypted = encryptField(input.panNumber, config.dataEncryptionKey);
        patch.panLast4 = normalizeTail(input.panNumber);
      }
      if (input.aadhaarNumber) {
        patch.aadhaarEncrypted = encryptField(
          input.aadhaarNumber.replace(/\s+/g, ''),
          config.dataEncryptionKey,
        );
        patch.aadhaarLast4 = normalizeTail(input.aadhaarNumber);
      }
      if (input.bankAccountNumber) {
        patch.bankAccountEncrypted = encryptField(
          input.bankAccountNumber,
          config.dataEncryptionKey,
        );
        patch.bankAccountLast4 = normalizeTail(input.bankAccountNumber);
      }

      const updated = await orgStore.updateEmployee(targetId, patch);
      if (!updated) throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');

      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'employee.updated',
        targetType: 'Employee',
        targetId: updated.id,
        metadata: {
          employeeCode: updated.employeeCode,
          fieldsUpdated: Object.keys(input),
        },
        ...auditMeta(req),
      });

      const maps = await buildLookupMaps(orgStore);
      sendSuccess(req, res, { employee: toProfileDto(updated, maps, true) });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/employees/:id/offboard
  router.post('/:id/offboard', requirePermission('employees:manage'), async (req, res, next) => {
    try {
      const targetId = req.params.id ?? '';
      const existing = await orgStore.findEmployeeById(targetId);
      if (!existing) throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');
      if (existing.userId && existing.userId === req.authUser!.id) {
        throw new AppError(403, 'SELF_APPROVAL_BLOCKED', 'You cannot offboard your own record');
      }

      const input = offboardEmployeeSchema.parse(req.body);
      const updated = await orgStore.updateEmployee(targetId, {
        status: 'offboarded',
        offboardedAt: input.offboardedAt,
        offboardReason: input.reason,
      });

      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'employee.offboarded',
        targetType: 'Employee',
        targetId: targetId,
        metadata: { employeeCode: existing.employeeCode, offboardedAt: input.offboardedAt },
        ...auditMeta(req),
      });

      const maps = await buildLookupMaps(orgStore);
      sendSuccess(req, res, { employee: toProfileDto(updated!, maps, true) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
