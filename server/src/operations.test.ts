import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { hashPassword } from './security/crypto.js';
import { MemoryAuthStore } from './test/memoryAuthStore.js';
import { MemoryOperationsStore } from './test/memoryOperationsStore.js';

async function setup() {
  const store = new MemoryAuthStore();
  const operationsStore = new MemoryOperationsStore();
  const config = loadConfig({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:5173',
    AUTH_REQUIRE_ADMIN_2FA: 'false',
    AUTH_REQUIRE_ADMIN_EMAIL_OTP: 'false',
  });
  const app = createApp(config, { store, operationsStore });

  const admin = await store.createUser({
    name: 'Admin',
    email: 'admin@op.local',
    passwordHash: await hashPassword('AdminPass123'),
    role: 'admin',
    status: 'active',
    department: 'Executive',
    emailVerified: true,
  });
  const hr = await store.createUser({
    name: 'HR',
    email: 'hr@op.local',
    passwordHash: await hashPassword('HrPass1234'),
    role: 'hr',
    status: 'active',
    department: 'HR',
    emailVerified: true,
  });
  const manager = await store.createUser({
    name: 'Manager',
    email: 'mgr@op.local',
    passwordHash: await hashPassword('MgrPass1234'),
    role: 'employee',
    status: 'active',
    department: 'Engineering',
    emailVerified: true,
  });
  const emp1 = await store.createUser({
    name: 'Employee One',
    email: 'emp1@op.local',
    passwordHash: await hashPassword('EmpPass1234'),
    role: 'employee',
    status: 'active',
    department: 'Engineering',
    emailVerified: true,
    reportingManagerId: manager.id,
  });
  const emp2 = await store.createUser({
    name: 'Employee Two',
    email: 'emp2@op.local',
    passwordHash: await hashPassword('EmpPass1234'),
    role: 'employee',
    status: 'active',
    department: 'Design',
    emailVerified: true,
  });

  const tok = async (email: string, password: string) =>
    (await request(app).post('/api/auth/login').send({ email, password })).body.data
      .accessToken as string;

  return {
    app,
    store,
    admin,
    hr,
    manager,
    emp1,
    emp2,
    adminTok: await tok(admin.email, 'AdminPass123'),
    hrTok: await tok(hr.email, 'HrPass1234'),
    mgrTok: await tok(manager.email, 'MgrPass1234'),
    emp1Tok: await tok(emp1.email, 'EmpPass1234'),
    emp2Tok: await tok(emp2.email, 'EmpPass1234'),
  };
}

describe('Phase 8: Recruitment, performance, assets, helpdesk, and announcements', () => {
  it('enforces recruitment pipeline & referral-only isolation for employees', async () => {
    const { app, hrTok, emp1Tok, emp2Tok } = await setup();

    // Employee cannot create job openings.
    expect(
      (
        await request(app)
          .post('/api/recruitment/jobs')
          .set('Authorization', `Bearer ${emp1Tok}`)
          .send({ title: 'SDE', department: 'Eng', location: 'Remote' })
      ).status,
    ).toBe(403);

    const jobRes = await request(app)
      .post('/api/recruitment/jobs')
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ title: 'Frontend Engineer', department: 'Engineering', location: 'Bengaluru' });
    expect(jobRes.status).toBe(201);
    const jobId = jobRes.body.data.job.id as string;

    // HR adds direct candidate; Emp1 refers one.
    await request(app)
      .post('/api/recruitment/candidates')
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ jobOpeningId: jobId, name: 'Direct Cand', email: 'direct@cand.in' });
    const refRes = await request(app)
      .post('/api/recruitment/referrals')
      .set('Authorization', `Bearer ${emp1Tok}`)
      .send({ jobOpeningId: jobId, name: 'Ref Cand', email: 'ref@cand.in' });
    expect(refRes.status).toBe(201);
    expect(refRes.body.data.candidate.source).toBe('referral');
    const refId = refRes.body.data.candidate.id as string;

    // Emp1 sees ONLY own referral; Emp2 sees 0; HR sees both.
    const emp1List = await request(app)
      .get('/api/recruitment/candidates')
      .set('Authorization', `Bearer ${emp1Tok}`);
    expect(emp1List.body.data.candidates).toHaveLength(1);
    expect(emp1List.body.data.candidates[0].id).toBe(refId);

    const emp2List = await request(app)
      .get('/api/recruitment/candidates')
      .set('Authorization', `Bearer ${emp2Tok}`);
    expect(emp2List.body.data.candidates).toHaveLength(0);

    const hrList = await request(app)
      .get('/api/recruitment/candidates')
      .set('Authorization', `Bearer ${hrTok}`);
    expect(hrList.body.data.candidates).toHaveLength(2);

    // HR advances pipeline stage; employee blocked.
    expect(
      (
        await request(app)
          .patch(`/api/recruitment/candidates/${refId}`)
          .set('Authorization', `Bearer ${emp1Tok}`)
          .send({ stage: 'offer' })
      ).status,
    ).toBe(403);
    const stageRes = await request(app)
      .patch(`/api/recruitment/candidates/${refId}`)
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ stage: 'interview' });
    expect(stageRes.status).toBe(200);
    expect(stageRes.body.data.candidate.stage).toBe('interview');
  });

  it('enforces performance review isolation, no self-finalization, and manager team visibility', async () => {
    const { app, adminTok, hrTok, mgrTok, emp1, emp1Tok, emp2, emp2Tok } = await setup();

    // HR creates cycle; Employee blocked.
    expect(
      (
        await request(app)
          .post('/api/performance/cycles')
          .set('Authorization', `Bearer ${emp1Tok}`)
          .send({ title: 'X', periodLabel: 'H1', startDate: '2027-01-01', endDate: '2027-06-30' })
      ).status,
    ).toBe(403);
    const cycRes = await request(app)
      .post('/api/performance/cycles')
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ title: 'H1 Review', periodLabel: 'H1 2027', startDate: '2027-01-01', endDate: '2027-06-30' });
    expect(cycRes.status).toBe(201);
    const cycleId = cycRes.body.data.cycle.id as string;

    // Emp1 submits self-review; Admin also submits own self-review.
    const self1 = await request(app)
      .post('/api/performance/reviews/self')
      .set('Authorization', `Bearer ${emp1Tok}`)
      .send({ cycleId, selfSummary: 'Shipped payroll UI cleanly on schedule.', selfRating: 4 });
    expect(self1.status).toBe(201);
    const reviewId = self1.body.data.review.id as string;

    const adminSelf = await request(app)
      .post('/api/performance/reviews/self')
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ cycleId, selfSummary: 'Led company-wide rollout successfully.', selfRating: 5 });
    const adminReviewId = adminSelf.body.data.review.id as string;

    // HR manages cycles, NOT read_all reviews (cannot see emp1's review).
    const hrReviews = await request(app)
      .get('/api/performance/reviews')
      .set('Authorization', `Bearer ${hrTok}`);
    expect(hrReviews.body.data.reviews).toHaveLength(0);

    // Admin CANNOT finalize own review.
    const selfFin = await request(app)
      .patch(`/api/performance/reviews/${adminReviewId}`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ managerFeedback: 'Great work', finalRating: 5 });
    expect(selfFin.status).toBe(403);
    expect(selfFin.body.error.code).toBe('SELF_APPROVAL_BLOCKED');

    // Admin finalizes emp1's review.
    const fin = await request(app)
      .patch(`/api/performance/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ managerFeedback: 'Strong delivery.', finalRating: 4 });
    expect(fin.status).toBe(200);
    expect(fin.body.data.review.status).toBe('completed');

    // Manager sees direct report's task, NOT unrelated emp2's task!
    await request(app)
      .post('/api/performance/tasks')
      .set('Authorization', `Bearer ${emp1Tok}`)
      .send({ title: 'Report task' });
    await request(app)
      .post('/api/performance/tasks')
      .set('Authorization', `Bearer ${emp2Tok}`)
      .send({ title: 'Unrelated task' });

    const mgrTasks = await request(app)
      .get('/api/performance/tasks')
      .set('Authorization', `Bearer ${mgrTok}`);
    expect(mgrTasks.body.data.tasks.map((t: { assigneeUserId: string }) => t.assigneeUserId)).toContain(emp1.id);
    expect(mgrTasks.body.data.tasks.map((t: { assigneeUserId: string }) => t.assigneeUserId)).not.toContain(emp2.id);
  });

  it('enforces asset ownership, helpdesk privacy, and idempotent announcement acknowledgements', async () => {
    const { app, adminTok, hrTok, emp1, emp1Tok, emp2Tok } = await setup();

    // Assets: HR cannot create (403); Admin creates; HR assigns to emp1.
    expect(
      (
        await request(app)
          .post('/api/assets')
          .set('Authorization', `Bearer ${hrTok}`)
          .send({ assetTag: 'OP-1', name: 'Laptop', category: 'laptop' })
      ).status,
    ).toBe(403);
    const assetRes = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ assetTag: 'OP-LAP-101', name: 'ThinkPad T14', category: 'laptop' });
    expect(assetRes.status).toBe(201);
    const assetId = assetRes.body.data.asset.id as string;

    const assignRes = await request(app)
      .post(`/api/assets/${assetId}/assign`)
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ assigneeUserId: emp1.id });
    expect(assignRes.status).toBe(200);

    // Emp1 sees it & reports issue; Emp2 sees 0 and gets 403 reporting issue.
    expect(
      (await request(app).get('/api/assets').set('Authorization', `Bearer ${emp1Tok}`)).body.data.assets,
    ).toHaveLength(1);
    expect(
      (await request(app).get('/api/assets').set('Authorization', `Bearer ${emp2Tok}`)).body.data.assets,
    ).toHaveLength(0);
    expect(
      (
        await request(app)
          .post(`/api/assets/${assetId}/report-issue`)
          .set('Authorization', `Bearer ${emp2Tok}`)
          .send({ issueNote: 'Screen cracked badly' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/assets/${assetId}/report-issue`)
          .set('Authorization', `Bearer ${emp1Tok}`)
          .send({ issueNote: 'Battery drains fast' })
      ).status,
    ).toBe(200);

    // Helpdesk: Emp1 raises ticket; Emp2 cannot read it; HR handles & comments.
    const tktRes = await request(app)
      .post('/api/helpdesk')
      .set('Authorization', `Bearer ${emp1Tok}`)
      .send({ subject: 'VPN access', category: 'it', priority: 'high', description: 'Cannot connect to office VPN' });
    expect(tktRes.status).toBe(201);
    const ticketId = tktRes.body.data.ticket.id as string;

    expect(
      (await request(app).get(`/api/helpdesk/${ticketId}`).set('Authorization', `Bearer ${emp2Tok}`)).status,
    ).toBe(403);
    const commentRes = await request(app)
      .post(`/api/helpdesk/${ticketId}/comments`)
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ message: 'Resetting your VPN profile now.' });
    expect(commentRes.status).toBe(201);
    const resolveRes = await request(app)
      .patch(`/api/helpdesk/${ticketId}`)
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ status: 'resolved', resolutionNote: 'Profile reset complete' });
    expect(resolveRes.status).toBe(200);

    // Announcements: Emp1 blocked creating; HR creates; Emp1 acknowledges twice idempotently.
    expect(
      (
        await request(app)
          .post('/api/announcements')
          .set('Authorization', `Bearer ${emp1Tok}`)
          .send({ title: 'Bad', body: 'Nope not allowed' })
      ).status,
    ).toBe(403);
    const annRes = await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${hrTok}`)
      .send({ title: 'Holiday Schedule', body: 'Updated 2027 holiday list is live.', category: 'policy', pinned: true });
    expect(annRes.status).toBe(201);
    const annId = annRes.body.data.announcement.id as string;

    const ack1 = await request(app)
      .post(`/api/announcements/${annId}/acknowledge`)
      .set('Authorization', `Bearer ${emp1Tok}`);
    const ack2 = await request(app)
      .post(`/api/announcements/${annId}/acknowledge`)
      .set('Authorization', `Bearer ${emp1Tok}`);
    expect(ack1.body.data.announcement.acknowledgedCount).toBe(1);
    expect(ack2.body.data.announcement.acknowledgedCount).toBe(1);
    expect(ack2.body.data.announcement.acknowledgedByMe).toBe(true);
  });
});
