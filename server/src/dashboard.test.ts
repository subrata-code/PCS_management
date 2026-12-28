import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { hashPassword } from './security/crypto.js';
import { MemoryAuthStore } from './test/memoryAuthStore.js';
import { MemoryOrgStore } from './test/memoryOrgStore.js';
import { MemoryWorkforceStore } from './test/memoryWorkforceStore.js';

describe('Phase 6: dashboards RBAC and real aggregations', () => {
  it('enforces role boundaries on Control Room, People Desk, and My Desk with real DB numbers and no sensitive org-tree fields', async () => {
    const authStore = new MemoryAuthStore();
    const orgStore = new MemoryOrgStore();
    const workforceStore = new MemoryWorkforceStore();
    const config = loadConfig({ NODE_ENV: 'test', AUTH_REQUIRE_ADMIN_2FA: 'false' });
    const now = new Date('2026-12-28T04:10:00.000Z'); // 09:40 IST
    const app = createApp(config, { store: authStore, orgStore, workforceStore, now: () => now });

    const dept = await orgStore.createDepartment(
      { name: 'Engineering', code: 'ENG', description: '', headEmployeeId: null },
      'sys',
    );
    await orgStore.createLeaveType(
      { name: 'Casual Leave', code: 'CL', annualQuota: 12, paid: true, carryForward: false, maxCarryForward: 0, requiresDocumentAfterDays: 0 },
      'sys',
    );

    const make = async (code: string, name: string, email: string, role: 'admin' | 'hr' | 'employee') => {
      const user = await authStore.createUser({
        name,
        email,
        passwordHash: await hashPassword('ValidPass123'),
        role,
        status: 'active',
        emailVerified: true,
      });
      const emp = await orgStore.createEmployee({
        userId: user.id,
        employeeCode: code,
        fullName: name,
        workEmail: email,
        departmentId: dept.id,
        designationId: null,
        shiftId: null,
        locationId: null,
        reportingManagerId: null,
        employmentType: 'full_time',
        status: 'active',
        joinedOn: '2026-10-01',
        probationEndsOn: null,
        phone: '9999999999',
        personalEmail: 'secret@personal.in',
        dateOfBirth: '1995-12-28',
        address: 'Private Home',
        emergencyContactName: '',
        emergencyContactPhone: '',
        panEncrypted: 'v1:secret',
        panLast4: '234F',
        aadhaarEncrypted: null,
        aadhaarLast4: null,
        bankAccountEncrypted: null,
        bankAccountLast4: null,
        bankIfsc: '',
        bankName: '',
        createdBy: null,
      });
      const token = (await request(app).post('/api/auth/login').send({ email, password: 'ValidPass123' }))
        .body.data.accessToken as string;
      return { user, emp, token };
    };

    const admin = await make('OP-1001', 'Admin', 'admin@officepulse.local', 'admin');
    const hr = await make('OP-1002', 'HR Lead', 'hr@officepulse.local', 'hr');
    const emp = await make('OP-1003', 'Dev', 'dev@officepulse.local', 'employee');

    await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${emp.token}`)
      .send({ workMode: 'office' });

    // RBAC guards
    expect((await request(app).get('/api/dashboard/control-room').set('Authorization', `Bearer ${emp.token}`)).status).toBe(403);
    expect((await request(app).get('/api/dashboard/control-room').set('Authorization', `Bearer ${hr.token}`)).status).toBe(403);
    expect((await request(app).get('/api/dashboard/people-desk').set('Authorization', `Bearer ${emp.token}`)).status).toBe(403);

    // Admin Control Room returns real counts & room breakdown
    const cr = await request(app).get('/api/dashboard/control-room').set('Authorization', `Bearer ${admin.token}`);
    expect(cr.status).toBe(200);
    expect(cr.body.data.kpis.headcount).toBe(3);
    expect(cr.body.data.kpis.attendanceTodayCount).toBe(1);
    expect(cr.body.data.rooms[0].name).toBe('Engineering');
    expect(cr.body.data.headcountTrend).toHaveLength(6);

    // HR People Desk detects birthday today (1995-12-28) & absentees accurately
    const pd = await request(app).get('/api/dashboard/people-desk').set('Authorization', `Bearer ${hr.token}`);
    expect(pd.status).toBe(200);
    expect(pd.body.data.todayStrip.birthdaysCount).toBe(3);
    expect(pd.body.data.todayStrip.absenteesCount).toBe(2);

    // Employee My Desk returns work-details-only org tree (NO phone, PAN, address, personal email!)
    const md = await request(app).get('/api/dashboard/my-desk').set('Authorization', `Bearer ${emp.token}`);
    expect(md.status).toBe(200);
    expect(md.body.data.hasProfile).toBe(true);
    expect(md.body.data.leaveBalances).toHaveLength(1);
    const orgNode = md.body.data.orgTree[0];
    expect(orgNode.phone).toBeUndefined();
    expect(orgNode.panLast4).toBeUndefined();
    expect(orgNode.personalEmail).toBeUndefined();
  });
});
