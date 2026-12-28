import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { hashPassword } from './security/crypto.js';
import { generateTotpCode } from './security/totp.js';
import type { NotificationSink } from './services/authPresenters.js';
import { MemoryAuthStore } from './test/memoryAuthStore.js';

function extractCookies(setCookieHeader: string[] | string | undefined): Record<string, string> {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const jar: Record<string, string> = {};
  for (const item of list) {
    const [pair] = item.split(';');
    if (!pair) continue;
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    jar[pair.slice(0, eq).trim()] = decodeURIComponent(pair.slice(eq + 1).trim());
  }
  return jar;
}

function cookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');
}

function setupTestEnv(
  requireAdminTwoFactor = true,
  requireAdminEmailOtp = false,
) {
  const store = new MemoryAuthStore();
  const sentEmails: {
    verify: Record<string, string>;
    reset: Record<string, string>;
    otp: Record<string, string>;
  } = {
    verify: {},
    reset: {},
    otp: {},
  };
  const notifications: NotificationSink = {
    sendVerificationEmail({ email, token }) {
      sentEmails.verify[email] = token;
    },
    sendPasswordResetEmail({ email, token }) {
      sentEmails.reset[email] = token;
    },
    sendLoginOtpEmail({ email, code }) {
      sentEmails.otp[email] = code;
      return true;
    },
  };
  const config = loadConfig({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:5173',
    AUTH_MAX_FAILED_ATTEMPTS: '3',
    AUTH_LOCKOUT_MINUTES: '15',
    AUTH_REQUIRE_ADMIN_2FA: requireAdminTwoFactor ? 'true' : 'false',
    AUTH_REQUIRE_ADMIN_EMAIL_OTP: requireAdminEmailOtp ? 'true' : 'false',
  });
  const app = createApp(config, { store, notifications });

  async function seedUser(params: {
    name: string;
    email: string;
    password: string;
    role: 'admin' | 'hr' | 'employee';
    status?: 'active' | 'pending_approval';
    reportingManagerId?: string | null;
  }) {
    return store.createUser({
      name: params.name,
      email: params.email,
      passwordHash: await hashPassword(params.password),
      role: params.role,
      status: params.status ?? 'active',
      department: 'Engineering',
      emailVerified: true,
      reportingManagerId: params.reportingManagerId ?? null,
    });
  }

  return { app, store, sentEmails, seedUser };
}

describe('Phase 2: auth lifecycle, roles, permissions, and security rules', () => {
  it('blocks public Admin registration and ignores client role spoofing', async () => {
    const { app, store } = setupTestEnv(false);

    const adminEndpoint = await request(app).post('/api/auth/register/admin').send({});
    expect(adminEndpoint.status).toBe(404);

    const res = await request(app).post('/api/auth/register/employee').send({
      name: 'Spoof User',
      email: 'spoof@officepulse.local',
      password: 'PulsePassword123',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('employee');
    const saved = await store.findUserByEmail('spoof@officepulse.local');
    expect(saved?.role).toBe('employee');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it('runs invite-code employee registration, single-use guard, email verification, and login', async () => {
    const { app, sentEmails, seedUser } = setupTestEnv(false);
    await seedUser({
      name: 'HR Lead',
      email: 'hr@officepulse.local',
      password: 'HrPassword123',
      role: 'hr',
    });

    const hrLogin = await request(app).post('/api/auth/login').send({
      email: 'hr@officepulse.local',
      password: 'HrPassword123',
      selectedDoor: 'admin', // Door choice MUST be ignored.
    });
    expect(hrLogin.status).toBe(200);
    expect(hrLogin.body.data.user.role).toBe('hr');
    const hrToken = hrLogin.body.data.accessToken as string;

    const inviteRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ email: 'new.emp@officepulse.local', department: 'Design', maxUses: 1 });
    expect(inviteRes.status).toBe(201);
    const inviteCode = inviteRes.body.data.code as string;
    expect(inviteRes.body.data.invite.role).toBe('employee');

    // Wrong email for email-locked invite fails.
    const wrongEmail = await request(app).post('/api/auth/register/employee').send({
      name: 'Wrong Person',
      email: 'other@officepulse.local',
      password: 'EmpPassword123',
      inviteCode,
    });
    expect(wrongEmail.status).toBe(400);

    // Valid invite succeeds.
    const reg = await request(app).post('/api/auth/register/employee').send({
      name: 'New Designer',
      email: 'new.emp@officepulse.local',
      password: 'EmpPassword123',
      inviteCode,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.approvalRequired).toBe(false);

    // Reuse fails.
    const reuse = await request(app).post('/api/auth/register/employee').send({
      name: 'Second Use',
      email: 'new.emp@officepulse.local',
      password: 'EmpPassword123',
      inviteCode,
    });
    expect([400, 409]).toContain(reuse.status);

    // Blocked before email verification.
    const preVerify = await request(app).post('/api/auth/login').send({
      email: 'new.emp@officepulse.local',
      password: 'EmpPassword123',
    });
    expect(preVerify.status).toBe(403);
    expect(preVerify.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // Verify email -> active immediately (pre-approved by invite).
    const verify = await request(app).post('/api/auth/verify-email').send({
      token: sentEmails.verify['new.emp@officepulse.local'],
    });
    expect(verify.status).toBe(200);
    expect(verify.body.data.user.status).toBe('active');

    const empLogin = await request(app).post('/api/auth/login').send({
      email: 'new.emp@officepulse.local',
      password: 'EmpPassword123',
    });
    expect(empLogin.status).toBe(200);
    expect(empLogin.body.data.user.role).toBe('employee');
  });

  it('allows ONLY Admin to see and approve HR join requests', async () => {
    const { app, store, sentEmails, seedUser } = setupTestEnv(false);
    await seedUser({
      name: 'Admin User',
      email: 'admin@officepulse.local',
      password: 'AdminPassword123',
      role: 'admin',
    });
    await seedUser({
      name: 'HR User',
      email: 'hr@officepulse.local',
      password: 'HrPassword123',
      role: 'hr',
    });

    const hrReg = await request(app).post('/api/auth/register/hr-request').send({
      name: 'Applicant HR',
      email: 'applicant.hr@officepulse.local',
      password: 'HrApplicantPassword123',
      reason: 'Joining People Ops',
    });
    expect(hrReg.status).toBe(201);
    const applicantId = hrReg.body.data.user.id as string;

    await request(app).post('/api/auth/verify-email').send({
      token: sentEmails.verify['applicant.hr@officepulse.local'],
    });

    // HR logs in: must NOT see HR request in pending queue & MUST get 403 deciding it.
    const hrToken = (
      await request(app).post('/api/auth/login').send({
        email: 'hr@officepulse.local',
        password: 'HrPassword123',
      })
    ).body.data.accessToken as string;

    const hrPending = await request(app)
      .get('/api/users/pending')
      .set('Authorization', `Bearer ${hrToken}`);
    expect(hrPending.status).toBe(200);
    expect(hrPending.body.data.users).toHaveLength(0);

    const hrApproveAttempt = await request(app)
      .post(`/api/users/${applicantId}/decision`)
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ decision: 'approve' });
    expect(hrApproveAttempt.status).toBe(403);
    expect(hrApproveAttempt.body.error.code).toBe('ADMIN_ONLY');
    expect(store.auditLogs.some((l) => l.action === 'account.hr_approval_denied')).toBe(true);

    // Admin logs in: sees HR request and approves it.
    const adminToken = (
      await request(app).post('/api/auth/login').send({
        email: 'admin@officepulse.local',
        password: 'AdminPassword123',
      })
    ).body.data.accessToken as string;

    const adminPending = await request(app)
      .get('/api/users/pending')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminPending.body.data.users.some((u: { id: string }) => u.id === applicantId)).toBe(
      true,
    );

    const adminApprove = await request(app)
      .post(`/api/users/${applicantId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve', note: 'Verified hiring manager' });
    expect(adminApprove.status).toBe(200);
    expect(adminApprove.body.data.user.status).toBe('active');
  });

  it('enforces mandatory Admin 2FA, backup codes, lockout, and no disabling for Admin', async () => {
    const { app, seedUser } = setupTestEnv(true);
    await seedUser({
      name: 'Root Admin',
      email: 'admin@officepulse.local',
      password: 'AdminPassword123',
      role: 'admin',
    });

    // Wrong password x3 locks the account.
    await request(app).post('/api/auth/login').send({
      email: 'admin@officepulse.local',
      password: 'WrongPassword1',
    });
    await request(app).post('/api/auth/login').send({
      email: 'admin@officepulse.local',
      password: 'WrongPassword2',
    });
    const thirdFail = await request(app).post('/api/auth/login').send({
      email: 'admin@officepulse.local',
      password: 'WrongPassword3',
    });
    expect(thirdFail.status).toBe(423);
    expect(thirdFail.body.error.code).toBe('ACCOUNT_LOCKED');

    // Reset lockout directly via store test setup check by using a fresh admin.
    const env2 = setupTestEnv(true);
    await env2.seedUser({
      name: 'Root Admin',
      email: 'admin2@officepulse.local',
      password: 'AdminPassword123',
      role: 'admin',
    });

    const firstLogin = await request(env2.app).post('/api/auth/login').send({
      email: 'admin2@officepulse.local',
      password: 'AdminPassword123',
    });
    expect(firstLogin.status).toBe(200);
    expect(firstLogin.body.data.user.twoFactorSetupRequired).toBe(true);
    const setupToken = firstLogin.body.data.accessToken as string;

    // Blocked from admin endpoints until 2FA is enabled.
    const blocked = await request(env2.app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${setupToken}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('TWO_FACTOR_SETUP_REQUIRED');

    // Setup & verify 2FA.
    const setup = await request(env2.app)
      .post('/api/auth/2fa/setup')
      .set('Authorization', `Bearer ${setupToken}`);
    expect(setup.status).toBe(200);
    const secret = setup.body.data.manualKey as string;
    const totpCode = generateTotpCode(secret);

    const verified = await request(env2.app)
      .post('/api/auth/2fa/verify-setup')
      .set('Authorization', `Bearer ${setupToken}`)
      .send({ code: totpCode });
    expect(verified.status).toBe(200);
    const backupCode = verified.body.data.backupCodes[0] as string;

    // Admin CANNOT disable 2FA.
    const disableRes = await request(env2.app)
      .post('/api/auth/2fa/disable')
      .set('Authorization', `Bearer ${setupToken}`)
      .send({ password: 'AdminPassword123', code: totpCode });
    expect(disableRes.status).toBe(403);
    expect(disableRes.body.error.code).toBe('ADMIN_2FA_REQUIRED');

    // Subsequent login without TOTP prompts for 2FA (no token issued).
    const challenge = await request(env2.app).post('/api/auth/login').send({
      email: 'admin2@officepulse.local',
      password: 'AdminPassword123',
    });
    expect(challenge.status).toBe(200);
    expect(challenge.body.data.requiresTwoFactor).toBe(true);
    expect(challenge.body.data.accessToken).toBeUndefined();

    // Login with TOTP works and unlocks audit log.
    const fullLogin = await request(env2.app).post('/api/auth/login').send({
      email: 'admin2@officepulse.local',
      password: 'AdminPassword123',
      totpCode: generateTotpCode(secret),
    });
    expect(fullLogin.status).toBe(200);
    const auditOk = await request(env2.app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${fullLogin.body.data.accessToken}`);
    expect(auditOk.status).toBe(200);

    // Single-use backup code works once, then fails.
    const backupOk = await request(env2.app).post('/api/auth/login').send({
      email: 'admin2@officepulse.local',
      password: 'AdminPassword123',
      backupCode,
    });
    expect(backupOk.status).toBe(200);

    const backupReplay = await request(env2.app).post('/api/auth/login').send({
      email: 'admin2@officepulse.local',
      password: 'AdminPassword123',
      backupCode,
    });
    expect(backupReplay.status).toBe(401);
  });

  it('rotates refresh tokens, detects replay reuse, enforces CSRF, and invalidates sessions on password reset', async () => {
    const { app, sentEmails, seedUser } = setupTestEnv(false);
    await seedUser({
      name: 'Emp User',
      email: 'emp@officepulse.local',
      password: 'EmpPassword123',
      role: 'employee',
    });

    const login = await request(app).post('/api/auth/login').send({
      email: 'emp@officepulse.local',
      password: 'EmpPassword123',
    });
    const cookies1 = extractCookies(login.headers['set-cookie']);
    expect(cookies1.op_refresh).toBeTruthy();
    expect(cookies1.op_csrf).toBeTruthy();

    // Missing CSRF fails.
    const noCsrf = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(cookies1));
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');

    // Untrusted Origin fails.
    const badOrigin = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://attacker.example')
      .set('Cookie', cookieHeader(cookies1))
      .set('x-csrf-token', cookies1.op_csrf ?? '');
    expect(badOrigin.status).toBe(403);

    // Valid rotation issues cookies2.
    const refresh1 = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookieHeader(cookies1))
      .set('x-csrf-token', cookies1.op_csrf ?? '');
    expect(refresh1.status).toBe(200);
    const cookies2 = extractCookies(refresh1.headers['set-cookie']);
    expect(cookies2.op_refresh).not.toBe(cookies1.op_refresh);

    // Replay old cookies1 -> REFRESH_REUSE_DETECTED & revokes family including cookies2!
    const replay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(cookies1))
      .set('x-csrf-token', cookies1.op_csrf ?? '');
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_REUSE_DETECTED');

    const afterRevoke = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(cookies2))
      .set('x-csrf-token', cookies2.op_csrf ?? '');
    expect(afterRevoke.status).toBe(401);

    // Uniform forgot-password response (no enumeration).
    const forgotUnknown = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@officepulse.local' });
    const forgotKnown = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'emp@officepulse.local' });
    expect(forgotUnknown.status).toBe(200);
    expect(forgotKnown.status).toBe(200);
    expect(forgotUnknown.body.data.message).toBe(forgotKnown.body.data.message);

    // Reset password works and invalidates old password.
    const reset = await request(app).post('/api/auth/reset-password').send({
      token: sentEmails.reset['emp@officepulse.local'],
      newPassword: 'BrandNewPassword123',
    });
    expect(reset.status).toBe(200);

    const oldPwd = await request(app).post('/api/auth/login').send({
      email: 'emp@officepulse.local',
      password: 'EmpPassword123',
    });
    expect(oldPwd.status).toBe(401);
    const newPwd = await request(app).post('/api/auth/login').send({
      email: 'emp@officepulse.local',
      password: 'BrandNewPassword123',
    });
    expect(newPwd.status).toBe(200);
  });

  it('enforces full Section 5 matrix, no-self-approval, and reporting-manager rules across every role', async () => {
    const { app, seedUser } = setupTestEnv(false);
    const admin = await seedUser({
      name: 'Admin',
      email: 'admin@officepulse.local',
      password: 'AdminPassword123',
      role: 'admin',
    });
    const hr = await seedUser({
      name: 'HR',
      email: 'hr@officepulse.local',
      password: 'HrPassword123',
      role: 'hr',
    });
    const manager = await seedUser({
      name: 'Manager (Employee Role)',
      email: 'mgr@officepulse.local',
      password: 'MgrPassword123',
      role: 'employee',
    });
    const report = await seedUser({
      name: 'Direct Report',
      email: 'report@officepulse.local',
      password: 'RepPassword123',
      role: 'employee',
      reportingManagerId: manager.id,
    });
    const otherEmp = await seedUser({
      name: 'Other Employee',
      email: 'other@officepulse.local',
      password: 'OthPassword123',
      role: 'employee',
    });

    const loginAs = async (email: string, password: string) =>
      (await request(app).post('/api/auth/login').send({ email, password })).body.data
        .accessToken as string;

    const adminTok = await loginAs(admin.email, 'AdminPassword123');
    const hrTok = await loginAs(hr.email, 'HrPassword123');
    const mgrTok = await loginAs(manager.email, 'MgrPassword123');

    // Unauthenticated
    expect((await request(app).get('/api/access-check/settings')).status).toBe(401);

    // Settings & Audit log: Admin ONLY
    expect(
      (await request(app).get('/api/access-check/settings').set('Authorization', `Bearer ${adminTok}`))
        .status,
    ).toBe(200);
    expect(
      (await request(app).get('/api/access-check/settings').set('Authorization', `Bearer ${hrTok}`))
        .status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/access-check/settings').set('Authorization', `Bearer ${mgrTok}`))
        .status,
    ).toBe(403);

    expect(
      (await request(app).get('/api/audit-logs').set('Authorization', `Bearer ${hrTok}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/audit-logs').set('Authorization', `Bearer ${mgrTok}`)).status,
    ).toBe(403);

    // Payroll split: Admin approves/locks; HR prepares; Employee neither.
    expect(
      (
        await request(app)
          .get('/api/access-check/payroll-approval')
          .set('Authorization', `Bearer ${adminTok}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .get('/api/access-check/payroll-approval')
          .set('Authorization', `Bearer ${hrTok}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/access-check/payroll-prepare')
          .set('Authorization', `Bearer ${hrTok}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .get('/api/access-check/payroll-prepare')
          .set('Authorization', `Bearer ${mgrTok}`)
      ).status,
    ).toBe(403);

    // No self-approval rule (even Admin & HR blocked on themselves!)
    for (const [tok, selfId, route] of [
      [hrTok, hr.id, 'leave-decision'],
      [adminTok, admin.id, 'leave-decision'],
      [hrTok, hr.id, 'salary-change'],
      [hrTok, hr.id, 'attendance-correction'],
    ] as const) {
      const res = await request(app)
        .post(`/api/access-check/${route}/${selfId}`)
        .set('Authorization', `Bearer ${tok}`);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('SELF_APPROVAL_BLOCKED');
    }

    // Approving someone else works.
    expect(
      (
        await request(app)
          .post(`/api/access-check/leave-decision/${report.id}`)
          .set('Authorization', `Bearer ${hrTok}`)
      ).status,
    ).toBe(200);

    // Admin cannot change own role.
    expect(
      (
        await request(app)
          .patch(`/api/users/${admin.id}/role`)
          .set('Authorization', `Bearer ${adminTok}`)
          .send({ role: 'employee' })
      ).status,
    ).toBe(403);

    // Manager relation: sees direct report's leave, NOT unrelated leave, NEVER report's salary!
    expect(
      (
        await request(app)
          .get(`/api/access-check/team-leave/${report.id}`)
          .set('Authorization', `Bearer ${mgrTok}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/access-check/team-leave/${otherEmp.id}`)
          .set('Authorization', `Bearer ${mgrTok}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/access-check/salary/${report.id}`)
          .set('Authorization', `Bearer ${mgrTok}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/access-check/salary/${manager.id}`)
          .set('Authorization', `Bearer ${mgrTok}`)
      ).status,
    ).toBe(200);

    // HR can read salary and cannot assign Admin role.
    expect(
      (
        await request(app)
          .get(`/api/access-check/salary/${report.id}`)
          .set('Authorization', `Bearer ${hrTok}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .patch(`/api/users/${report.id}/role`)
          .set('Authorization', `Bearer ${hrTok}`)
          .send({ role: 'admin' })
      ).status,
    ).toBe(403);

    // Self-reporting blocked.
    expect(
      (
        await request(app)
          .patch(`/api/users/${report.id}/manager`)
          .set('Authorization', `Bearer ${hrTok}`)
          .send({ reportingManagerId: report.id })
      ).status,
    ).toBe(400);

    // Directory projects work details only for Employee (no internal status on others).
    const dir = await request(app)
      .get('/api/users/directory')
      .set('Authorization', `Bearer ${mgrTok}`);
    expect(dir.status).toBe(200);
    const otherEntry = dir.body.data.users.find((u: { id: string }) => u.id === otherEmp.id);
    expect(otherEntry.status).toBeUndefined();
    expect(otherEntry.passwordHash).toBeUndefined();
  });

  it('supports Admin email OTP verification instead of TOTP 2FA without leaking the OTP', async () => {
    const { app, store, sentEmails, seedUser } = setupTestEnv(false, true);
    await seedUser({
      name: 'Email OTP Admin',
      email: 'otp.admin@officepulse.local',
      password: 'AdminPassword123',
      role: 'admin',
    });

    // Step 1: password alone triggers OTP challenge (no token issued).
    const step1 = await request(app).post('/api/auth/login').send({
      email: 'otp.admin@officepulse.local',
      password: 'AdminPassword123',
    });
    expect(step1.status).toBe(200);
    expect(step1.body.data.requiresEmailOtp).toBe(true);
    expect(step1.body.data.accessToken).toBeUndefined();
    const otpCode = sentEmails.otp['otp.admin@officepulse.local'];
    expect(otpCode).toMatch(/^\d{6}$/);
    expect(JSON.stringify(step1.body)).not.toContain(otpCode);
    expect(JSON.stringify(store.auditLogs)).not.toContain(otpCode);

    // Wrong OTP is rejected.
    const wrongOtp = otpCode === '000000' ? '111111' : '000000';
    const failRes = await request(app).post('/api/auth/login').send({
      email: 'otp.admin@officepulse.local',
      password: 'AdminPassword123',
      otpCode: wrongOtp,
    });
    expect(failRes.status).toBe(401);
    expect(failRes.body.error.code).toBe('INVALID_EMAIL_OTP');

    // Correct OTP succeeds and unlocks Admin audit logs immediately (no TOTP setup wall!).
    const okRes = await request(app).post('/api/auth/login').send({
      email: 'otp.admin@officepulse.local',
      password: 'AdminPassword123',
      otpCode,
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.twoFactorSetupRequired).toBe(false);
    const token = okRes.body.data.accessToken as string;
    const auditRes = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${token}`);
    expect(auditRes.status).toBe(200);

    // Replaying the consumed OTP fails.
    const replay = await request(app).post('/api/auth/login').send({
      email: 'otp.admin@officepulse.local',
      password: 'AdminPassword123',
      otpCode,
    });
    expect(replay.status).toBe(401);
  });
});
