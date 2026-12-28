import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { hashPassword } from './security/crypto.js';
import { MemoryAuthStore } from './test/memoryAuthStore.js';
import { MemoryOrgStore } from './test/memoryOrgStore.js';
import { MemoryWorkforceStore } from './test/memoryWorkforceStore.js';

async function setup() {
  let currentNow = new Date('2026-01-23T04:30:00.000Z'); // Fri 23 Jan 2026 10:00 IST (15m late vs 09:45 grace cutoff!)
  const authStore = new MemoryAuthStore();
  const orgStore = new MemoryOrgStore();
  const workforceStore = new MemoryWorkforceStore();
  const config = loadConfig({ NODE_ENV: 'test', AUTH_REQUIRE_ADMIN_2FA: 'false' });
  const app = createApp(config, {
    store: authStore,
    orgStore,
    workforceStore,
    now: () => currentNow,
  });

  const setNow = (iso: string) => {
    currentNow = new Date(iso);
  };

  const dept = await orgStore.createDepartment({ name: 'Engineering', code: 'ENG', description: '', headEmployeeId: null }, 'sys');
  const shift = await orgStore.createShift(
    {
      name: 'General IST',
      code: 'GEN',
      startTime: '09:30',
      endTime: '18:30',
      graceMinutes: 15,
      halfDayMinutes: 240,
      fullDayMinutes: 480,
      overtimeThresholdMinutes: 540,
      weeklyOffDays: [0, 6],
    },
    'sys',
  );
  await orgStore.createHoliday({ name: 'Republic Day', dateKey: '2026-01-26', locationId: null, optional: false }, 'sys');
  const cl = await orgStore.createLeaveType(
    { name: 'Casual Leave', code: 'CL', annualQuota: 3, paid: true, carryForward: false, maxCarryForward: 0, requiresDocumentAfterDays: 0 },
    'sys',
  );
  const lop = await orgStore.createLeaveType(
    { name: 'Loss of Pay', code: 'LOP', annualQuota: 0, paid: false, carryForward: false, maxCarryForward: 0, requiresDocumentAfterDays: 0 },
    'sys',
  );

  async function seedStaff(params: {
    code: string;
    name: string;
    email: string;
    role: 'admin' | 'hr' | 'employee';
    reportingManagerId?: string | null;
  }) {
    const user = await authStore.createUser({
      name: params.name,
      email: params.email,
      passwordHash: await hashPassword('ValidPass123'),
      role: params.role,
      status: 'active',
      emailVerified: true,
    });
    const emp = await orgStore.createEmployee({
      userId: user.id,
      employeeCode: params.code,
      fullName: params.name,
      workEmail: params.email,
      departmentId: dept.id,
      designationId: null,
      shiftId: shift.id,
      locationId: null,
      reportingManagerId: params.reportingManagerId ?? null,
      employmentType: 'full_time',
      status: 'active',
      joinedOn: '2025-01-01',
      probationEndsOn: null,
      phone: '',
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
      createdBy: null,
    });
    const login = await request(app).post('/api/auth/login').send({ email: params.email, password: 'ValidPass123' });
    return { user, emp, token: login.body.data.accessToken as string };
  }

  const hr = await seedStaff({ code: 'OP-1001', name: 'HR Lead', email: 'hr@officepulse.local', role: 'hr' });
  const mgr = await seedStaff({ code: 'OP-1002', name: 'Tech Lead', email: 'mgr@officepulse.local', role: 'employee' });
  const emp1 = await seedStaff({ code: 'OP-1003', name: 'Asha', email: 'asha@officepulse.local', role: 'employee', reportingManagerId: mgr.emp.id });
  const emp2 = await seedStaff({ code: 'OP-1004', name: 'Vikram', email: 'vikram@officepulse.local', role: 'employee' });

  return { app, setNow, cl, lop, hr, mgr, emp1, emp2 };
}

describe('Phase 5: attendance, breaks, corrections, leave rules, clash warnings, and RBAC', () => {
  it('records server-time IST check-in, breaks, overtime, late minutes, and blocks duplicate check-in', async () => {
    const { app, setNow, emp1, hr } = await setup();

    // 10:00 IST -> 15m late vs 09:45 grace cutoff
    const checkIn = await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${emp1.token}`)
      .send({ workMode: 'office' });
    expect(checkIn.status).toBe(201);
    expect(checkIn.body.data.record.lateMinutes).toBe(15);
    expect(checkIn.body.data.record.status).toBe('late');

    // Duplicate check-in blocked
    const dup = await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${emp1.token}`)
      .send({ workMode: 'office' });
    expect(dup.status).toBe(409);

    // 30m break (13:00 -> 13:30 IST)
    setNow('2026-01-23T07:30:00.000Z');
    const bStart = await request(app).post('/api/attendance/break/start').set('Authorization', `Bearer ${emp1.token}`);
    expect(bStart.status).toBe(200);
    expect((await request(app).post('/api/attendance/break/start').set('Authorization', `Bearer ${emp1.token}`)).status).toBe(409);

    setNow('2026-01-23T08:00:00.000Z');
    const bEnd = await request(app).post('/api/attendance/break/end').set('Authorization', `Bearer ${emp1.token}`);
    expect(bEnd.body.data.record.breakMinutes).toBe(30);

    // Checkout at 20:00 IST -> 10h elapsed - 30m break = 570m worked -> 30m overtime
    setNow('2026-01-23T14:30:00.000Z');
    const out = await request(app).post('/api/attendance/check-out').set('Authorization', `Bearer ${emp1.token}`);
    expect(out.status).toBe(200);
    expect(out.body.data.record.totalWorkedMinutes).toBe(570);
    expect(out.body.data.record.overtimeMinutes).toBe(30);

    // HR cannot approve own attendance correction!
    const selfCorr = await request(app)
      .post('/api/attendance/corrections')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ dateKey: '2026-01-22', reason: 'Forgot to punch out' });
    expect(selfCorr.status).toBe(201);

    const selfApprove = await request(app)
      .post(`/api/attendance/corrections/${selfCorr.body.data.correction.id}/decision`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ decision: 'approve' });
    expect(selfApprove.status).toBe(403);
    expect(selfApprove.body.error.code).toBe('SELF_APPROVAL_BLOCKED');
  });

  it('excludes holidays/offs, blocks overlaps & negative balance, warns on team clashes, and enforces manager scope', async () => {
    const { app, cl, lop, hr, mgr, emp1, emp2 } = await setup();

    // Weekend + Republic Day holiday only -> NO_WORKING_DAYS
    const allOff = await request(app)
      .post('/api/leave/requests')
      .set('Authorization', `Bearer ${emp1.token}`)
      .send({ leaveTypeId: cl.id, startDateKey: '2026-01-24', endDateKey: '2026-01-26', halfDay: false, reason: 'Weekend trip' });
    expect(allOff.status).toBe(400);
    expect(allOff.body.error.code).toBe('NO_WORKING_DAYS');

    // 23 Jan (Fri) .. 27 Jan (Tue) excludes Sat, Sun, Republic Day -> exactly 2 days!
    const apply1 = await request(app)
      .post('/api/leave/requests')
      .set('Authorization', `Bearer ${emp1.token}`)
      .send({ leaveTypeId: cl.id, startDateKey: '2026-01-23', endDateKey: '2026-01-27', halfDay: false, reason: 'Family function' });
    expect(apply1.status).toBe(201);
    expect(apply1.body.data.request.daysCount).toBe(2);
    const req1Id = apply1.body.data.request.id as string;

    // Overlapping request blocked
    const overlap = await request(app)
      .post('/api/leave/requests')
      .set('Authorization', `Bearer ${emp1.token}`)
      .send({ leaveTypeId: cl.id, startDateKey: '2026-01-27', endDateKey: '2026-01-28', halfDay: false, reason: 'Overlap test' });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('LEAVE_OVERLAP');

    // Only 1 CL left (3 - 2 pending = 1) -> requesting 2 days blocked!
    const overBalance = await request(app)
      .post('/api/leave/requests')
      .set('Authorization', `Bearer ${emp1.token}`)
      .send({ leaveTypeId: cl.id, startDateKey: '2026-02-02', endDateKey: '2026-02-03', halfDay: false, reason: 'Too many days' });
    expect(overBalance.status).toBe(400);
    expect(overBalance.body.error.code).toBe('INSUFFICIENT_BALANCE');

    // Unpaid leave (LOP) allowed even at 0 balance!
    const unpaidOk = await request(app)
      .post('/api/leave/requests')
      .set('Authorization', `Bearer ${emp1.token}`)
      .send({ leaveTypeId: lop.id, startDateKey: '2026-02-02', endDateKey: '2026-02-03', halfDay: false, reason: 'Personal work' });
    expect(unpaidOk.status).toBe(201);

    // Peer in same department applies overlapping dates -> clash warning triggers!
    const peerClash = await request(app)
      .post('/api/leave/requests')
      .set('Authorization', `Bearer ${emp2.token}`)
      .send({ leaveTypeId: cl.id, startDateKey: '2026-01-27', endDateKey: '2026-01-27', halfDay: false, reason: 'Doctor visit' });
    expect(peerClash.status).toBe(201);
    expect(peerClash.body.data.request.clash.hasWarning).toBe(true);
    expect(peerClash.body.data.request.clash.overlappingNames).toContain('Asha');

    // Manager sees direct report emp1's leave, NOT unrelated emp2's leave!
    const mgrView = await request(app)
      .get('/api/leave/requests')
      .set('Authorization', `Bearer ${mgr.token}`);
    expect(mgrView.status).toBe(200);
    const seenEmpIds = new Set(mgrView.body.data.items.map((i: { employeeId: string }) => i.employeeId));
    expect(seenEmpIds.has(emp1.emp.id)).toBe(true);
    expect(seenEmpIds.has(emp2.emp.id)).toBe(false);

    // HR approves emp1's leave -> balance moves pending -> used, attendance marked leave!
    const approve = await request(app)
      .post(`/api/leave/requests/${req1Id}/decision`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ decision: 'approve', reviewNote: 'Enjoy!' });
    expect(approve.status).toBe(200);
    expect(approve.body.data.request.status).toBe('approved');

    const balAfter = await request(app)
      .get('/api/leave/balances')
      .set('Authorization', `Bearer ${emp1.token}`);
    const clBal = balAfter.body.data.items.find((b: { leaveTypeCode: string }) => b.leaveTypeCode === 'CL');
    expect(clBal.used).toBe(2);
    expect(clBal.pending).toBe(0);
    expect(clBal.available).toBe(1);

    // HR CANNOT approve own leave!
    const hrLeave = await request(app)
      .post('/api/leave/requests')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ leaveTypeId: cl.id, startDateKey: '2026-03-02', endDateKey: '2026-03-02', halfDay: false, reason: 'Self test' });
    const hrSelfApprove = await request(app)
      .post(`/api/leave/requests/${hrLeave.body.data.request.id}/decision`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ decision: 'approve' });
    expect(hrSelfApprove.status).toBe(403);
    expect(hrSelfApprove.body.error.code).toBe('SELF_APPROVAL_BLOCKED');

    // Cancel own pending unpaid leave restores pending -> 0.
    const cancel = await request(app)
      .post(`/api/leave/requests/${unpaidOk.body.data.request.id}/cancel`)
      .set('Authorization', `Bearer ${emp1.token}`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.request.status).toBe('cancelled');
  });
});
