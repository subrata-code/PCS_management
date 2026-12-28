import { Router } from 'express';
import type {
  ControlRoomDashboardDto,
  FloorPersonDto,
  FloorRoomDto,
  LeaveBalanceDto,
  MyDeskDashboardDto,
  PeopleDeskDashboardDto,
  PeopleDeskPersonChipDto,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { toIstDateKey } from '../domain/attendanceLeaveRules.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import type { AuthStore } from '../services/authStore.js';
import type { EmployeeRecord, OrgStore } from '../services/orgStore.js';
import type { AttendanceRecord, WorkforceStore } from '../services/workforceStore.js';
import { resolveActorEmployee } from './attendance.js';
import { sendSuccess } from '../utils/respond.js';

function buildRooms(params: {
  activeEmployees: EmployeeRecord[];
  departments: Array<{ id: string; name: string; code: string }>;
  desigName: Map<string, string>;
  todayByEmp: Map<string, AttendanceRecord>;
}): FloorRoomDto[] {
  const bucket = new Map<string, { id: string; name: string; code: string; members: FloorPersonDto[] }>();
  for (const dept of params.departments) {
    bucket.set(dept.id, { id: dept.id, name: dept.name, code: dept.code, members: [] });
  }

  for (const emp of params.activeEmployees) {
    const deptKey = emp.departmentId && bucket.has(emp.departmentId) ? emp.departmentId : '__unassigned__';
    if (!bucket.has(deptKey)) {
      bucket.set(deptKey, {
        id: '__unassigned__',
        name: 'General Floor',
        code: 'GEN',
        members: [],
      });
    }
    const att = params.todayByEmp.get(emp.id);
    const attendanceStatus: FloorPersonDto['attendanceStatus'] = !att
      ? 'unmarked'
      : att.status === 'present' ||
          att.status === 'late' ||
          att.status === 'remote' ||
          att.status === 'leave' ||
          att.status === 'half_day' ||
          att.status === 'absent'
        ? att.status
        : 'present';

    bucket.get(deptKey)!.members.push({
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      designationName: emp.designationId ? (params.desigName.get(emp.designationId) ?? null) : null,
      attendanceStatus,
    });
  }

  return Array.from(bucket.values())
    .filter((room) => room.members.length > 0 || room.id !== '__unassigned__')
    .map((room) => ({
      id: room.id,
      name: room.name,
      code: room.code,
      headcount: room.members.length,
      presentCount: room.members.filter((m) => m.attendanceStatus === 'present').length,
      lateCount: room.members.filter((m) => m.attendanceStatus === 'late').length,
      remoteCount: room.members.filter((m) => m.attendanceStatus === 'remote').length,
      leaveCount: room.members.filter((m) => m.attendanceStatus === 'leave').length,
      members: room.members,
    }));
}

function buildHeadcountTrend(allEmployees: EmployeeRecord[], nowDateKey: string) {
  const [yrStr, moStr] = nowDateKey.split('-');
  const year = Number(yrStr);
  const month = Number(moStr); // 1..12
  const months: Array<{ month: string; headcount: number }> = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(year, month - 1 - offset, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const endKey = `${y}-${String(m).padStart(2, '0')}-31`;
    const count = allEmployees.filter((emp) => {
      if (emp.joinedOn > endKey) return false;
      if (emp.offboardedAt && emp.offboardedAt <= endKey) return false;
      return true;
    }).length;
    months.push({ month: `${monthNames[m - 1]} ${String(y).slice(-2)}`, headcount: count });
  }
  return months;
}

export function createDashboardRouter(
  config: AppConfig,
  authStore: AuthStore,
  orgStore: OrgStore,
  workforceStore: WorkforceStore,
  nowFn: () => Date = () => new Date(),
): Router {
  const router = Router();
  const { authenticate, requireRole, requirePermission } = createAuthMiddleware(authStore, config);
  router.use(authenticate);

  // GET /api/dashboard/control-room (Admin ONLY)
  router.get('/control-room', requireRole('admin'), async (req, res, next) => {
    try {
      const todayKey = toIstDateKey(nowFn());
      const actor = { id: req.authUser!.id, role: req.authUser!.role };

      const [
        allEmployees,
        departments,
        designations,
        todayAttendance,
        pendingUsers,
        allLeaves,
        pendingCorrections,
        leaveTypes,
      ] = await Promise.all([
        orgStore.listEmployees(),
        orgStore.listDepartments(),
        orgStore.listDesignations(),
        workforceStore.listAttendance({ dateKey: todayKey }),
        authStore.listUsersScoped(actor, { status: 'pending_approval' }),
        workforceStore.listLeaveRequests({}),
        workforceStore.listCorrections({ status: 'pending' }),
        orgStore.listLeaveTypes(),
      ]);

      const activeEmployees = allEmployees.filter((e) => e.status !== 'offboarded');
      const offboardedCount = allEmployees.filter((e) => e.status === 'offboarded').length;
      const desigName = new Map(designations.map((d) => [d.id, d.name]));
      const todayByEmp = new Map(todayAttendance.map((a) => [a.employeeId, a]));

      const presentToday = todayAttendance.filter((a) => a.status === 'present').length;
      const lateToday = todayAttendance.filter((a) => a.status === 'late').length;
      const remoteToday = todayAttendance.filter((a) => a.status === 'remote').length;
      const onLeaveToday = todayAttendance.filter((a) => a.status === 'leave').length;
      const attendedToday = presentToday + lateToday + remoteToday;
      const pendingLeaveRequests = allLeaves.filter((l) => l.status === 'pending').length;

      const rooms = buildRooms({ activeEmployees, departments, desigName, todayByEmp });
      const departmentSplit = rooms
        .filter((r) => r.headcount > 0)
        .map((r) => ({ name: r.name, count: r.headcount }));

      const leaveMap = new Map<string, { name: string; days: number; count: number }>();
      const ltName = new Map(leaveTypes.map((lt) => [lt.id, lt.name]));
      for (const reqItem of allLeaves) {
        if (reqItem.status === 'cancelled' || reqItem.status === 'rejected') continue;
        const label = ltName.get(reqItem.leaveTypeId) ?? 'Leave';
        const cur = leaveMap.get(label) ?? { name: label, days: 0, count: 0 };
        cur.days += reqItem.daysCount;
        cur.count += 1;
        leaveMap.set(label, cur);
      }

      const payload: ControlRoomDashboardDto = {
        dateKey: todayKey,
        kpis: {
          headcount: activeEmployees.length,
          attendanceTodayCount: attendedToday,
          attendanceRatePercent:
            activeEmployees.length > 0
              ? Math.round((attendedToday / activeEmployees.length) * 100)
              : 0,
          presentToday,
          lateToday,
          remoteToday,
          onLeaveToday,
          pendingAccountRequests: pendingUsers.length,
          pendingLeaveRequests,
          pendingCorrections: pendingCorrections.length,
          pendingApprovalsTotal:
            pendingUsers.length + pendingLeaveRequests + pendingCorrections.length,
          offboardedCount,
          attritionPercent:
            allEmployees.length > 0
              ? Math.round((offboardedCount / allEmployees.length) * 100)
              : 0,
        },
        rooms,
        headcountTrend: buildHeadcountTrend(allEmployees, todayKey),
        departmentSplit,
        leavePattern: Array.from(leaveMap.values()),
      };

      sendSuccess(req, res, payload);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/dashboard/people-desk (HR & Admin ONLY)
  router.get('/people-desk', requireRole('hr', 'admin'), async (req, res, next) => {
    try {
      const todayKey = toIstDateKey(nowFn());
      const mmdd = todayKey.slice(5, 10);
      const in30Days = new Date(nowFn().getTime() + 30 * 86_400_000);
      const in30Key = toIstDateKey(in30Days);

      const [
        allEmployees,
        departments,
        designations,
        todayAttendance,
        pendingUsers,
        allLeaves,
        pendingCorrections,
        leaveTypes,
      ] = await Promise.all([
        orgStore.listEmployees(),
        orgStore.listDepartments(),
        orgStore.listDesignations(),
        workforceStore.listAttendance({ dateKey: todayKey }),
        authStore.listUsersScoped(
          { id: req.authUser!.id, role: req.authUser!.role },
          { status: 'pending_approval' },
        ),
        workforceStore.listLeaveRequests({ statuses: ['pending', 'approved'] }),
        workforceStore.listCorrections({ status: 'pending' }),
        orgStore.listLeaveTypes(),
      ]);

      const activeEmployees = allEmployees.filter((e) => e.status !== 'offboarded');
      const deptName = new Map(departments.map((d) => [d.id, d.name]));
      const desigName = new Map(designations.map((d) => [d.id, d.name]));
      const ltCode = new Map(leaveTypes.map((l) => [l.id, l.code]));
      const todayByEmp = new Map(todayAttendance.map((a) => [a.employeeId, a]));

      // HR sees pending EMPLOYEE account requests only (never HR requests).
      const visiblePendingAccounts =
        req.authUser!.role === 'admin'
          ? pendingUsers
          : pendingUsers.filter((u) => u.role === 'employee');

      const toChip = (emp: EmployeeRecord, detail: string): PeopleDeskPersonChipDto => ({
        id: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        departmentName: emp.departmentId ? (deptName.get(emp.departmentId) ?? null) : null,
        detail,
      });

      const absentees = activeEmployees
        .filter((e) => {
          const att = todayByEmp.get(e.id);
          return !att || att.status === 'absent';
        })
        .map((e) => toChip(e, todayByEmp.get(e.id)?.status === 'absent' ? 'Marked absent' : 'Not checked in'));

      const lateArrivals = activeEmployees
        .filter((e) => todayByEmp.get(e.id)?.status === 'late')
        .map((e) => toChip(e, `${todayByEmp.get(e.id)?.lateMinutes ?? 0}m late`));

      const birthdays = activeEmployees
        .filter((e) => e.dateOfBirth && e.dateOfBirth.slice(5, 10) === mmdd)
        .map((e) => toChip(e, 'Birthday today'));

      const anniversaries = activeEmployees
        .filter(
          (e) =>
            e.joinedOn.slice(5, 10) === mmdd && e.joinedOn.slice(0, 4) < todayKey.slice(0, 4),
        )
        .map((e) => {
          const years = Number(todayKey.slice(0, 4)) - Number(e.joinedOn.slice(0, 4));
          return toChip(e, `${years} yr anniversary`);
        });

      const probationEnding = activeEmployees
        .filter(
          (e) =>
            e.status === 'probation' &&
            e.probationEndsOn &&
            e.probationEndsOn >= todayKey &&
            e.probationEndsOn <= in30Key,
        )
        .map((e) => toChip(e, `Ends ${e.probationEndsOn}`));

      const empById = new Map(allEmployees.map((e) => [e.id, e]));
      const upcomingLeaves = allLeaves
        .filter((l) => l.endDateKey >= todayKey && l.startDateKey <= in30Key)
        .sort((a, b) => a.startDateKey.localeCompare(b.startDateKey))
        .slice(0, 30)
        .map((l) => {
          const emp = empById.get(l.employeeId);
          return {
            id: l.id,
            employeeName: emp?.fullName ?? 'Employee',
            departmentName: emp?.departmentId ? (deptName.get(emp.departmentId) ?? null) : null,
            leaveTypeCode: ltCode.get(l.leaveTypeId) ?? 'LV',
            startDateKey: l.startDateKey,
            endDateKey: l.endDateKey,
            daysCount: l.daysCount,
            status: l.status,
          };
        });

      const pendingLeavesCount = allLeaves.filter((l) => l.status === 'pending').length;

      const payload: PeopleDeskDashboardDto = {
        dateKey: todayKey,
        todayStrip: {
          absenteesCount: absentees.length,
          lateArrivalsCount: lateArrivals.length,
          pendingRequestsCount:
            visiblePendingAccounts.length + pendingLeavesCount + pendingCorrections.length,
          birthdaysCount: birthdays.length,
          anniversariesCount: anniversaries.length,
          probationEndingCount: probationEnding.length,
        },
        absentees,
        lateArrivals,
        birthdays,
        anniversaries,
        probationEnding,
        upcomingLeaves,
        rooms: buildRooms({ activeEmployees, departments, desigName, todayByEmp }),
      };

      sendSuccess(req, res, payload);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/dashboard/my-desk (all authenticated users; work-details-only org tree!)
  router.get('/my-desk', requirePermission('employees:read_directory'), async (req, res, next) => {
    try {
      const todayKey = toIstDateKey(nowFn());
      const year = Number(todayKey.slice(0, 4));
      const self = await resolveActorEmployee(req.authUser!, orgStore);

      const [allEmployees, departments, designations, locations, holidays, leaveTypes] =
        await Promise.all([
          orgStore.listEmployees(),
          orgStore.listDepartments(),
          orgStore.listDesignations(),
          orgStore.listLocations(),
          orgStore.listHolidays(),
          orgStore.listLeaveTypes(),
        ]);

      const deptName = new Map(departments.map((d) => [d.id, d.name]));
      const desigName = new Map(designations.map((d) => [d.id, d.name]));
      const locName = new Map(locations.map((l) => [l.id, l.name]));
      const empName = new Map(allEmployees.map((e) => [e.id, e.fullName]));

      const activeEmployees = allEmployees.filter((e) => e.status !== 'offboarded');
      // Org tree exposes WORK DETAILS ONLY — never salary, PAN, Aadhaar, bank, or phone!
      const orgTree = activeEmployees.map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        departmentName: e.departmentId ? (deptName.get(e.departmentId) ?? null) : null,
        designationName: e.designationId ? (desigName.get(e.designationId) ?? null) : null,
        reportingManagerId: e.reportingManagerId,
      }));

      const upcomingHolidays = holidays
        .filter((h) => h.dateKey >= todayKey)
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
        .slice(0, 6)
        .map((h) => ({ id: h.id, name: h.name, dateKey: h.dateKey, optional: h.optional }));

      if (!self) {
        const payload: MyDeskDashboardDto = {
          dateKey: todayKey,
          hasProfile: false,
          role: req.authUser!.role,
          employee: null,
          todayAttendance: null,
          leaveBalances: [],
          journey: [],
          upcomingHolidays,
          orgTree,
        };
        sendSuccess(req, res, payload);
        return;
      }

      const todayAtt = await workforceStore.findAttendance(self.id, todayKey);
      const leaveBalances: LeaveBalanceDto[] = [];
      for (const lt of leaveTypes) {
        const bal = await workforceStore.getOrCreateBalance({
          employeeId: self.id,
          leaveTypeId: lt.id,
          year,
          defaultAllocated: lt.annualQuota,
        });
        leaveBalances.push({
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
            : 999,
        });
      }

      const journey = [
        {
          id: 'joined',
          dateKey: self.joinedOn,
          title: 'Joined Office Pulse',
          detail: `${self.designationId ? (desigName.get(self.designationId) ?? 'Member') : 'Member'} · ${self.departmentId ? (deptName.get(self.departmentId) ?? 'Team') : 'Team'}`,
        },
        ...(self.probationEndsOn
          ? [
              {
                id: 'probation',
                dateKey: self.probationEndsOn,
                title: self.probationEndsOn <= todayKey ? 'Probation period elapsed' : 'Probation milestone',
                detail: `Scheduled review date`,
              },
            ]
          : []),
      ].sort((a, b) => a.dateKey.localeCompare(b.dateKey));

      const payload: MyDeskDashboardDto = {
        dateKey: todayKey,
        hasProfile: true,
        role: req.authUser!.role,
        employee: {
          id: self.id,
          employeeCode: self.employeeCode,
          fullName: self.fullName,
          departmentName: self.departmentId ? (deptName.get(self.departmentId) ?? null) : null,
          designationName: self.designationId ? (desigName.get(self.designationId) ?? null) : null,
          locationName: self.locationId ? (locName.get(self.locationId) ?? null) : null,
          reportingManagerName: self.reportingManagerId
            ? (empName.get(self.reportingManagerId) ?? null)
            : null,
          joinedOn: self.joinedOn,
          probationEndsOn: self.probationEndsOn,
          status: self.status,
        },
        todayAttendance: todayAtt
          ? {
              status: todayAtt.status,
              checkInAt: todayAtt.checkInAt ? todayAtt.checkInAt.toISOString() : null,
              checkOutAt: todayAtt.checkOutAt ? todayAtt.checkOutAt.toISOString() : null,
              totalWorkedMinutes: todayAtt.totalWorkedMinutes,
              isOnBreak: todayAtt.breaks.some((b) => !b.endAt),
            }
          : null,
        leaveBalances,
        journey,
        upcomingHolidays,
        orgTree,
      };

      sendSuccess(req, res, payload);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
