import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { sanitizeForAi } from './services/aiService.js';
import { hashPassword } from './security/crypto.js';
import { MemoryAuthStore } from './test/memoryAuthStore.js';
import { MemoryOrgStore } from './test/memoryOrgStore.js';
import { MemoryPolicyStore } from './test/memoryPolicyStore.js';
import { MemoryWorkforceStore } from './test/memoryWorkforceStore.js';

async function setup() {
  const store = new MemoryAuthStore();
  const orgStore = new MemoryOrgStore();
  const workforceStore = new MemoryWorkforceStore();
  const policyStore = new MemoryPolicyStore();

  const config = loadConfig({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:5173',
    AUTH_REQUIRE_ADMIN_2FA: 'false',
    AUTH_REQUIRE_ADMIN_EMAIL_OTP: 'false',
    GEMINI_API_KEY: '', // Confirm app works cleanly when AI key is unset.
  });

  const app = createApp(config, { store, orgStore, workforceStore, policyStore });

  const hr = await store.createUser({
    name: 'HR Lead',
    email: 'hr@op.local',
    passwordHash: await hashPassword('HrPass1234'),
    role: 'hr',
    status: 'active',
    department: 'HR',
    emailVerified: true,
  });
  const emp = await store.createUser({
    name: 'Employee',
    email: 'emp@op.local',
    passwordHash: await hashPassword('EmpPass1234'),
    role: 'employee',
    status: 'active',
    department: 'Engineering',
    emailVerified: true,
  });

  const tok = async (email: string, password: string) =>
    (await request(app).post('/api/auth/login').send({ email, password })).body.data
      .accessToken as string;

  return {
    app,
    store,
    policyStore,
    hrTok: await tok(hr.email, 'HrPass1234'),
    empTok: await tok(emp.email, 'EmpPass1234'),
  };
}

describe('Phase 9: AI features, safety sanitizer, fallbacks, and RBAC', () => {
  it('strips PAN, Aadhaar, bank account numbers, and salary amounts before AI calls', () => {
    const raw =
      'PAN ABCDE1234F, Aadhaar 1234 5678 9012, Account No: 9876543210123, salary is ₹85,000 per month';
    const safe = sanitizeForAi(raw);
    expect(safe).not.toContain('ABCDE1234F');
    expect(safe).not.toContain('1234 5678 9012');
    expect(safe).not.toContain('9876543210123');
    expect(safe).not.toContain('85,000');
    expect(safe).toContain('[REDACTED_PAN]');
    expect(safe).toContain('[REDACTED_AADHAAR]');
    expect(safe).toContain('[REDACTED_BANK_INFO]');
    expect(safe).toContain('[REDACTED_SALARY]');
  });

  it('grounds Ask HR in policy documents, cites sections, offers tickets when missing, and logs actions', async () => {
    const { app, store, hrTok, empTok } = await setup();

    // Employee cannot upload policy documents.
    expect(
      (
        await request(app)
          .post('/api/ai/policies')
          .set('Authorization', `Bearer ${empTok}`)
          .send({
            title: 'Leave Policy',
            sectionTitle: 'Casual Leave',
            category: 'leave',
            content: 'Employees receive 12 casual leave days each calendar year.',
          })
      ).status,
    ).toBe(403);

    // HR uploads policy document (with accidental PAN that must be redacted).
    const upload = await request(app)
      .post('/api/ai/policies')
      .set('Authorization', `Bearer ${hrTok}`)
      .send({
        title: 'Leave Policy 2027',
        sectionTitle: 'Casual Leave',
        category: 'leave',
        content: 'Full-time employees receive 12 casual leave days per year. Sample PAN ABCDE1234F.',
      });
    expect(upload.status).toBe(201);
    expect(upload.body.data.policy.content).not.toContain('ABCDE1234F');

    // Ask matching question -> found with citation.
    const found = await request(app)
      .post('/api/ai/ask-hr')
      .set('Authorization', `Bearer ${empTok}`)
      .send({ question: 'How many casual leave days do we get?' });
    expect(found.status).toBe(200);
    expect(found.body.data.found).toBe(true);
    expect(found.body.data.citations[0].sectionTitle).toBe('Casual Leave');
    expect(found.body.data.mode).toBe('local_search');

    // Ask unmatched question -> says not found and offers ticket.
    const missing = await request(app)
      .post('/api/ai/ask-hr')
      .set('Authorization', `Bearer ${empTok}`)
      .send({ question: 'What is the submarine relocation stipend?' });
    expect(missing.status).toBe(200);
    expect(missing.body.data.found).toBe(false);
    expect(missing.body.data.suggestTicket).toBe(true);
    expect(store.auditLogs.some((l) => l.action === 'ai.ask_hr')).toBe(true);
  });

  it('enforces command confirmation previews and Admin/HR RBAC on insights and drafts', async () => {
    const { app, hrTok, empTok } = await setup();

    // Plain-English leave request always asks for confirmation.
    const cmd = await request(app)
      .post('/api/ai/command')
      .set('Authorization', `Bearer ${empTok}`)
      .send({ query: 'apply leave next Friday' });
    expect(cmd.status).toBe(200);
    expect(cmd.body.data.kind).toBe('apply_leave_preview');
    expect(cmd.body.data.requiresConfirmation).toBe(true);
    expect(cmd.body.data.targetPath).toBe('/leave');

    // Employee blocked from navigating to Company Setup.
    const deniedCmd = await request(app)
      .post('/api/ai/command')
      .set('Authorization', `Bearer ${empTok}`)
      .send({ query: 'open company setup' });
    expect(deniedCmd.body.data.targetPath).toBeUndefined();

    // Employee blocked from Draft Helper, Leave Clash Insight, and Weekly Summary.
    expect(
      (
        await request(app)
          .post('/api/ai/draft-helper')
          .set('Authorization', `Bearer ${empTok}`)
          .send({ kind: 'announcement', topic: 'Test' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/ai/leave-clash-insight')
          .set('Authorization', `Bearer ${empTok}`)
          .send({})
      ).status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/ai/weekly-summary').set('Authorization', `Bearer ${empTok}`))
        .status,
    ).toBe(403);

    // HR can use all three with graceful fallback when Gemini key is unset.
    const draft = await request(app)
      .post('/api/ai/draft-helper')
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ kind: 'announcement', tone: 'warm', topic: 'Annual Day Celebration' });
    expect(draft.status).toBe(200);
    expect(draft.body.data.notice).toMatch(/review and edit/i);
    expect(draft.body.data.mode).toBe('local_template');

    const clash = await request(app)
      .post('/api/ai/leave-clash-insight')
      .set('Authorization', `Bearer ${hrTok}`)
      .send({});
    expect(clash.status).toBe(200);
    expect(clash.body.data.riskLevel).toBe('low');

    const summary = await request(app)
      .get('/api/ai/weekly-summary')
      .set('Authorization', `Bearer ${hrTok}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data.metrics).toBeDefined();
  });
});
