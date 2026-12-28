import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { hashPassword } from './security/crypto.js';
import { signDocumentDownloadToken, verifyDocumentDownloadToken } from './security/signedUrls.js';
import { MemoryAuthStore } from './test/memoryAuthStore.js';
import { MemoryOrgStore } from './test/memoryOrgStore.js';
import { MemoryPayrollStore } from './test/memoryPayrollStore.js';
import { MemoryWorkforceStore } from './test/memoryWorkforceStore.js';

async function setup() {
  const storageRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'op-docs-'));
  const authStore = new MemoryAuthStore();
  const orgStore = new MemoryOrgStore();
  const workforceStore = new MemoryWorkforceStore();
  const payrollStore = new MemoryPayrollStore();
  const config = loadConfig({ NODE_ENV: 'test', AUTH_REQUIRE_ADMIN_2FA: 'false' });
  const app = createApp(config, { store: authStore, orgStore, workforceStore, payrollStore, storageRoot });

  const make = async (code: string, name: string, email: string, role: 'admin' | 'hr' | 'employee', mgrId: string | null = null) => {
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
      departmentId: null,
      designationId: null,
      shiftId: null,
      locationId: null,
      reportingManagerId: mgrId,
      employmentType: 'full_time',
      status: 'active',
      joinedOn: '2026-01-10',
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
    const token = (await request(app).post('/api/auth/login').send({ email, password: 'ValidPass123' })).body.data.accessToken as string;
    return { user, emp, token };
  };

  const admin = await make('OP-1001', 'Admin', 'admin@op.local', 'admin');
  const hr = await make('OP-1002', 'HR', 'hr@op.local', 'hr');
  const mgr = await make('OP-1003', 'Manager', 'mgr@op.local', 'employee');
  const emp = await make('OP-1004', 'Employee', 'emp@op.local', 'employee', mgr.emp.id);

  return { app, storageRoot, admin, hr, mgr, emp };
}

describe('Phase 7: payroll lifecycle, RBAC, and private expiring documents', () => {
  it('enforces Draft -> Reviewed -> Approved -> Locked, blocks locked edits, self-salary edit, and manager salary access', async () => {
    const { app, admin, hr, mgr, emp } = await setup();

    // HR CANNOT edit statutory rates (Admin only).
    expect(
      (await request(app).put('/api/payroll/settings').set('Authorization', `Bearer ${hr.token}`).send({ pfEmployeePercent: 12 })).status,
    ).toBe(403);

    // HR CANNOT edit own salary (no self-approval).
    const selfSal = await request(app)
      .put('/api/payroll/salaries')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ employeeId: hr.emp.id, effectiveFrom: '2026-01-01', monthlyBasic: 60_000 });
    expect(selfSal.status).toBe(403);
    expect(selfSal.body.error.code).toBe('SELF_APPROVAL_BLOCKED');

    // HR sets employee salary.
    expect(
      (
        await request(app)
          .put('/api/payroll/salaries')
          .set('Authorization', `Bearer ${hr.token}`)
          .send({ employeeId: emp.emp.id, effectiveFrom: '2026-01-01', monthlyBasic: 50_000, hra: 20_000 })
      ).status,
    ).toBe(200);

    // Reporting manager CANNOT view direct report's salary!
    expect(
      (await request(app).get(`/api/payroll/salaries/${emp.emp.id}`).set('Authorization', `Bearer ${mgr.token}`)).status,
    ).toBe(403);

    // Employee CAN view own salary.
    expect(
      (await request(app).get(`/api/payroll/salaries/${emp.emp.id}`).set('Authorization', `Bearer ${emp.token}`)).status,
    ).toBe(200);

    // HR prepares Draft -> marks Reviewed.
    const draft = await request(app)
      .post('/api/payroll/runs/prepare')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ year: 2026, month: 12 });
    expect(draft.status).toBe(201);
    const runId = draft.body.data.run.id as string;
    expect(draft.body.data.run.status).toBe('draft');
    expect(draft.body.data.run.disclaimer).toContain('Verify rates with accounts team');

    // HR CANNOT approve or lock.
    expect((await request(app).post(`/api/payroll/runs/${runId}/approve`).set('Authorization', `Bearer ${hr.token}`)).status).toBe(403);

    const rev = await request(app).post(`/api/payroll/runs/${runId}/review`).set('Authorization', `Bearer ${hr.token}`);
    expect(rev.status).toBe(200);

    // Admin approves & locks.
    expect((await request(app).post(`/api/payroll/runs/${runId}/approve`).set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);
    expect((await request(app).post(`/api/payroll/runs/${runId}/lock`).set('Authorization', `Bearer ${admin.token}`)).status).toBe(200);

    // Locked month CANNOT be re-prepared/edited!
    const lockedEdit = await request(app)
      .post('/api/payroll/runs/prepare')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ year: 2026, month: 12 });
    expect(lockedEdit.status).toBe(409);
    expect(lockedEdit.body.error.code).toBe('PAYROLL_LOCKED');

    // Employee sees own payslip only (NOT others').
    const ownSlips = await request(app).get('/api/payroll/payslips').set('Authorization', `Bearer ${emp.token}`);
    expect(ownSlips.status).toBe(200);
    expect(ownSlips.body.data.items).toHaveLength(1);
    expect(ownSlips.body.data.items[0].netPay).toBe(70_000);
    expect((await request(app).get(`/api/payroll/payslips?employeeId=${emp.emp.id}`).set('Authorization', `Bearer ${mgr.token}`)).status).toBe(403);
  });

  it('stores private letters/uploads safely and serves them only via valid unexpired HMAC signed URLs', async () => {
    const { app, storageRoot, hr, emp, mgr } = await setup();

    // Check token expiry helper directly.
    const t = signDocumentDownloadToken({ documentId: 'd1', ttlSeconds: 60, secret: 's'.repeat(32), nowMs: 1_000 });
    expect(verifyDocumentDownloadToken({ documentId: 'd1', token: t.token, secret: 's'.repeat(32), nowMs: 50_000 })).toBe(true);
    expect(verifyDocumentDownloadToken({ documentId: 'd1', token: t.token, secret: 's'.repeat(32), nowMs: 70_000 })).toBe(false);

    // HR generates offer letter for employee.
    const letter = await request(app)
      .post('/api/documents/letters')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({ employeeId: emp.emp.id, kind: 'offer_letter', extraNote: 'Welcome aboard!' });
    expect(letter.status).toBe(201);
    const docId = letter.body.data.document.id as string;

    // Peer manager CANNOT get signed link to another employee's offer letter.
    expect(
      (await request(app).post(`/api/documents/${docId}/signed-url`).set('Authorization', `Bearer ${mgr.token}`)).status,
    ).toBe(403);

    // Owner gets expiring signed URL and downloads with nosniff + attachment headers.
    const signed = await request(app).post(`/api/documents/${docId}/signed-url`).set('Authorization', `Bearer ${emp.token}`);
    expect(signed.status).toBe(200);

    const dl = await request(app).get(signed.body.data.downloadUrl as string);
    expect(dl.status).toBe(200);
    expect(dl.headers['x-content-type-options']).toBe('nosniff');
    expect(dl.headers['content-disposition']).toContain('attachment');
    expect(dl.text).toContain('OFFER LETTER');

    // Tampered token rejected.
    expect((await request(app).get(`/api/documents/${docId}/download?token=bad.token.sig`)).status).toBe(403);

    // Unsupported MIME type rejected.
    const badMime = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${hr.token}`)
      .send({
        category: 'other',
        title: 'Bad Exec',
        fileName: 'evil.exe',
        mimeType: 'application/x-msdownload',
        contentBase64: Buffer.from('x').toString('base64'),
      });
    expect(badMime.status).toBe(400);

    await fs.rm(storageRoot, { recursive: true, force: true });
  });
});
