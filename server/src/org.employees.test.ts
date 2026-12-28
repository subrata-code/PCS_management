import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { decryptField, hashPassword } from './security/crypto.js';
import { MemoryAuthStore } from './test/memoryAuthStore.js';
import { MemoryOrgStore } from './test/memoryOrgStore.js';
import { parseCsv } from './utils/csv.js';

async function setup() {
  const authStore = new MemoryAuthStore();
  const orgStore = new MemoryOrgStore();
  const config = loadConfig({
    NODE_ENV: 'test',
    AUTH_REQUIRE_ADMIN_2FA: 'false',
  });
  const app = createApp(config, { store: authStore, orgStore });

  const makeToken = async (email: string, role: 'admin' | 'hr' | 'employee') => {
    const user = await authStore.createUser({
      name: role.toUpperCase(),
      email,
      passwordHash: await hashPassword('ValidPass123'),
      role,
      status: 'active',
      emailVerified: true,
    });
    const login = await request(app).post('/api/auth/login').send({ email, password: 'ValidPass123' });
    return { user, token: login.body.data.accessToken as string };
  };

  const admin = await makeToken('admin@officepulse.local', 'admin');
  const hr = await makeToken('hr@officepulse.local', 'hr');
  const emp = await makeToken('emp@officepulse.local', 'employee');

  return { app, config, authStore, orgStore, admin, hr, emp };
}

describe('Phase 4: company setup, employees, encryption, CSV import, and RBAC', () => {
  it('parses quoted CSV fields and CRLF cleanly', () => {
    const parsed = parseCsv('a,b\r\n"hello, world","say ""hi"""\r\n\r\n1,2');
    expect(parsed.headers).toEqual(['a', 'b']);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]?.values).toEqual({ a: 'hello, world', b: 'say "hi"' });
  });

  it('enforces Section 5 RBAC on departments, designations, shifts, holidays, leave types, and locations', async () => {
    const { app, admin, hr, emp } = await setup();

    // HR can create/edit departments & designations, CANNOT delete them.
    const dept = await request(app)
      .post('/api/org/departments')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ name: 'Product Engineering', code: 'ENG' });
    expect(dept.status).toBe(201);
    const deptId = dept.body.data.item.id as string;

    expect(
      (
        await request(app)
          .patch(`/api/org/departments/${deptId}`)
          .set('Authorization', `Bearer ${hr.token}`)
          .send({ description: 'Core product teams' })
      ).status,
    ).toBe(200);

    expect(
      (
        await request(app)
          .delete(`/api/org/departments/${deptId}`)
          .set('Authorization', `Bearer ${hr.token}`)
      ).status,
    ).toBe(403);

    // Employee can view departments, CANNOT create.
    expect(
      (
        await request(app)
          .get('/api/org/departments')
          .set('Authorization', `Bearer ${emp.token}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .post('/api/org/departments')
          .set('Authorization', `Bearer ${emp.token}`)
          .send({ name: 'Blocked', code: 'BLK' })
      ).status,
    ).toBe(403);

    // Shifts, locations, holidays, leave-types are Admin-write only.
    for (const [path, body] of [
      ['/api/org/locations', { name: 'Bengaluru HQ', code: 'BLR', city: 'Bengaluru', state: 'KA' }],
      ['/api/org/shifts', { name: 'General IST', code: 'GEN', startTime: '09:30', endTime: '18:30' }],
      ['/api/org/holidays', { name: 'Republic Day', dateKey: '2026-01-26' }],
      ['/api/org/leave-types', { name: 'Casual Leave', code: 'CL', annualQuota: 12 }],
    ] as const) {
      expect(
        (await request(app).post(path).set('Authorization', `Bearer ${hr.token}`).send(body)).status,
      ).toBe(403);
      expect(
        (await request(app).post(path).set('Authorization', `Bearer ${admin.token}`).send(body)).status,
      ).toBe(201);
    }

    // Admin can delete department.
    expect(
      (
        await request(app)
          .delete(`/api/org/departments/${deptId}`)
          .set('Authorization', `Bearer ${admin.token}`)
      ).status,
    ).toBe(200);
  });

  it('encrypts PAN/Aadhaar/bank at rest, masks them on API responses, hides private info from peers, and handles offboarding', async () => {
    const { app, config, orgStore, authStore, hr, emp } = await setup();

    const created = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        employeeCode: 'OP-1001',
        fullName: 'Ananya Nair',
        workEmail: 'ananya@company.in',
        joinedOn: '2026-01-15',
        phone: '9876543210',
        address: 'Indiranagar, Bengaluru',
        panNumber: 'ABCDE1234F',
        aadhaarNumber: '1234 5678 9012',
        bankAccountNumber: '12345678901234',
        bankIfsc: 'HDFC0001234',
      });
    expect(created.status).toBe(201);
    const empId = created.body.data.employee.id as string;

    // Never return plaintext sensitive IDs in API responses!
    expect(created.body.data.employee.panMasked).toBe('••••••234F');
    expect(created.body.data.employee.aadhaarMasked).toBe('••••••••9012');
    expect(created.body.data.employee.bankAccountMasked).toBe('••••••••1234');
    expect(created.body.data.employee.panNumber).toBeUndefined();

    // Stored record holds encrypted AES-256-GCM ciphertext decryptable only with server key.
    const raw = await orgStore.findEmployeeById(empId);
    expect(raw?.panEncrypted?.startsWith('v1:')).toBe(true);
    expect(decryptField(raw!.panEncrypted!, config.dataEncryptionKey)).toBe('ABCDE1234F');
    expect(decryptField(raw!.aadhaarEncrypted!, config.dataEncryptionKey)).toBe('123456789012');

    // Audit entry does NOT leak PAN/Aadhaar/bank.
    const audit = authStore.auditLogs.find((l) => l.action === 'employee.created');
    expect(JSON.stringify(audit?.metadata ?? {})).not.toContain('ABCDE1234F');

    // Peer employee gets work details only (no phone, address, PAN/Aadhaar/bank).
    const peerView = await request(app)
      .get(`/api/employees/${empId}`)
      .set('Authorization', `Bearer ${emp.token}`);
    expect(peerView.status).toBe(200);
    expect(peerView.body.data.employee.isWorkDetailsOnly).toBe(true);
    expect(peerView.body.data.employee.phone).toBeUndefined();
    expect(peerView.body.data.employee.panMasked).toBeUndefined();

    // HR offboards employee; offboarded employee disappears from peer directory.
    const off = await request(app)
      .post(`/api/employees/${empId}/offboard`)
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ offboardedAt: '2026-12-28', reason: 'Completed contract' });
    expect(off.status).toBe(200);
    expect(off.body.data.employee.status).toBe('offboarded');

    const peerDir = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${emp.token}`);
    expect(peerDir.body.data.items).toHaveLength(0);
  });

  it('previews CSV rows with errors without committing, then imports only valid rows', async () => {
    const { app, hr, orgStore } = await setup();
    await request(app)
      .post('/api/org/departments')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ name: 'Design', code: 'DES' });

    const csvText = [
      'employeeCode,fullName,workEmail,departmentCode,joinedOn',
      'OP-2001,Meera Iyer,meera@company.in,DES,2026-03-01',
      'BADCODE,Invalid Row,bad@company.in,DES,2026-03-01',
      'OP-2002,Unknown Dept,unk@company.in,NOPE,2026-03-01',
      'OP-2001,Duplicate Code,dup@company.in,DES,2026-03-01',
    ].join('\n');

    const preview = await request(app)
      .post('/api/employees/import/preview')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ csvText });
    expect(preview.status).toBe(200);
    expect(preview.body.data.totalRows).toBe(4);
    expect(preview.body.data.validCount).toBe(1);
    expect(preview.body.data.errorCount).toBe(3);
    expect((await orgStore.listEmployees()).length).toBe(0); // NOTHING committed on preview!

    const commit = await request(app)
      .post('/api/employees/import/commit')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ csvText });
    expect(commit.status).toBe(201);
    expect(commit.body.data.importedCount).toBe(1);
    expect(commit.body.data.skippedCount).toBe(3);
    expect(commit.body.data.createdCodes).toEqual(['OP-2001']);
  });
});
