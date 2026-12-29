import { randomBytes } from 'node:crypto';
import { Router, type Request } from 'express';
import {
  addTicketCommentSchema,
  assignAssetSchema,
  completeReviewSchema,
  createAnnouncementSchema,
  createAssetSchema,
  createCandidateSchema,
  createGoalSchema,
  createJobOpeningSchema,
  createReferralSchema,
  createReviewCycleSchema,
  createTaskSchema,
  createTicketSchema,
  hasPermission,
  isSelfApprovalBlocked,
  reportAssetIssueSchema,
  returnAssetSchema,
  submitSelfReviewSchema,
  updateAssetSchema,
  updateCandidateSchema,
  updateGoalSchema,
  updateJobOpeningSchema,
  updateReviewCycleSchema,
  updateTaskSchema,
  updateTicketSchema,
  type AnnouncementDto,
  type AssetDto,
  type CandidateDto,
  type GoalDto,
  type JobOpeningDto,
  type ReviewCycleDto,
  type ReviewDto,
  type TaskDto,
  type TicketDto,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AuthStore } from '../services/authStore.js';
import type {
  AnnouncementRecord,
  AssetAssignmentRecord,
  AssetRecord,
  CandidateRecord,
  GoalRecord,
  JobOpeningRecord,
  OperationsStore,
  ReviewCycleRecord,
  ReviewRecord,
  TaskRecord,
  TicketRecord,
} from '../services/operationsStore.js';
import { sendSuccess } from '../utils/respond.js';

function auditMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.header('user-agent')?.slice(0, 200) ?? null,
    requestId: req.requestId ?? null,
  };
}

function parseOptionalDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    throw new AppError(400, 'INVALID_DATE', `Invalid date: ${raw}`);
  }
  return d;
}

async function userNameMap(authStore: AuthStore, actor: { id: string; role: 'admin' | 'hr' | 'employee' }) {
  const users = await authStore.listUsersScoped(actor);
  const map = new Map<string, { name: string; department: string | null; reportingManagerId: string | null }>();
  for (const u of users) {
    map.set(u.id, { name: u.name, department: u.department, reportingManagerId: u.reportingManagerId });
  }
  return map;
}

async function directReportIds(authStore: AuthStore, managerId: string): Promise<string[]> {
  const users = await authStore.listUsersScoped({ id: managerId, role: 'hr' });
  return users.filter((u) => u.reportingManagerId === managerId).map((u) => u.id);
}

const toJobDto = (j: JobOpeningRecord): JobOpeningDto => ({
  id: j.id,
  title: j.title,
  department: j.department,
  location: j.location,
  openings: j.openings,
  description: j.description,
  status: j.status,
  createdAt: j.createdAt.toISOString(),
});

const toCandidateDto = (c: CandidateRecord, jobTitles: Map<string, string>): CandidateDto => ({
  id: c.id,
  jobOpeningId: c.jobOpeningId,
  jobTitle: jobTitles.get(c.jobOpeningId),
  name: c.name,
  email: c.email,
  phone: c.phone,
  source: c.source,
  stage: c.stage,
  referredByUserId: c.referredByUserId,
  resumeNote: c.resumeNote,
  notes: c.notes,
  interviewDate: c.interviewDate ? c.interviewDate.toISOString() : null,
  createdAt: c.createdAt.toISOString(),
  updatedAt: c.updatedAt.toISOString(),
});

const toCycleDto = (c: ReviewCycleRecord): ReviewCycleDto => ({
  id: c.id,
  title: c.title,
  periodLabel: c.periodLabel,
  startDate: c.startDate.toISOString(),
  endDate: c.endDate.toISOString(),
  status: c.status,
  createdAt: c.createdAt.toISOString(),
});

const toReviewDto = (
  r: ReviewRecord,
  cycleTitles: Map<string, string>,
  users: Map<string, { name: string; department: string | null }>,
): ReviewDto => ({
  id: r.id,
  cycleId: r.cycleId,
  cycleTitle: cycleTitles.get(r.cycleId),
  userId: r.userId,
  userName: users.get(r.userId)?.name,
  department: users.get(r.userId)?.department ?? null,
  status: r.status,
  selfSummary: r.selfSummary,
  selfRating: r.selfRating,
  selfSubmittedAt: r.selfSubmittedAt ? r.selfSubmittedAt.toISOString() : null,
  managerFeedback: r.managerFeedback,
  finalRating: r.finalRating,
  reviewedByUserId: r.reviewedByUserId,
  completedAt: r.completedAt ? r.completedAt.toISOString() : null,
  updatedAt: r.updatedAt.toISOString(),
});

const toGoalDto = (g: GoalRecord, users: Map<string, { name: string }>): GoalDto => ({
  id: g.id,
  ownerUserId: g.ownerUserId,
  ownerName: users.get(g.ownerUserId)?.name,
  title: g.title,
  description: g.description,
  targetDate: g.targetDate ? g.targetDate.toISOString() : null,
  progressPct: g.progressPct,
  status: g.status,
  createdAt: g.createdAt.toISOString(),
  updatedAt: g.updatedAt.toISOString(),
});

const toTaskDto = (t: TaskRecord, users: Map<string, { name: string }>): TaskDto => ({
  id: t.id,
  assigneeUserId: t.assigneeUserId,
  assigneeName: users.get(t.assigneeUserId)?.name,
  title: t.title,
  description: t.description,
  dueDate: t.dueDate ? t.dueDate.toISOString() : null,
  priority: t.priority,
  status: t.status,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});

const toAssetDto = (
  a: AssetRecord,
  assignment: AssetAssignmentRecord | null,
  users: Map<string, { name: string }>,
): AssetDto => ({
  id: a.id,
  assetTag: a.assetTag,
  name: a.name,
  category: a.category,
  serialNumber: a.serialNumber,
  status: a.status,
  notes: a.notes,
  activeAssignment: assignment
    ? {
        id: assignment.id,
        assetId: assignment.assetId,
        assigneeUserId: assignment.assigneeUserId,
        assigneeName: users.get(assignment.assigneeUserId)?.name,
        assignedAt: assignment.assignedAt.toISOString(),
        returnedAt: assignment.returnedAt ? assignment.returnedAt.toISOString() : null,
        conditionNote: assignment.conditionNote,
        issueReported: assignment.issueReported,
        issueNote: assignment.issueNote,
        issueReportedAt: assignment.issueReportedAt ? assignment.issueReportedAt.toISOString() : null,
      }
    : null,
  createdAt: a.createdAt.toISOString(),
});

const toTicketDto = (t: TicketRecord, users: Map<string, { name: string }>): TicketDto => ({
  id: t.id,
  ticketCode: t.ticketCode,
  requesterUserId: t.requesterUserId,
  requesterName: users.get(t.requesterUserId)?.name,
  subject: t.subject,
  category: t.category,
  priority: t.priority,
  status: t.status,
  description: t.description,
  assignedToUserId: t.assignedToUserId,
  resolutionNote: t.resolutionNote,
  comments: t.comments.map((c) => ({
    id: c.id,
    authorUserId: c.authorUserId,
    authorName: c.authorName,
    authorRole: c.authorRole,
    message: c.message,
    createdAt: c.createdAt.toISOString(),
  })),
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});

const toAnnouncementDto = (a: AnnouncementRecord, viewerId: string): AnnouncementDto => ({
  id: a.id,
  title: a.title,
  body: a.body,
  category: a.category,
  pinned: a.pinned,
  authorName: a.authorName,
  acknowledgedCount: a.acknowledgedByUserIds.length,
  acknowledgedByMe: a.acknowledgedByUserIds.includes(viewerId),
  createdAt: a.createdAt.toISOString(),
});

// ---------------------------------------------------------------------------
// 1. Recruitment Router (/api/recruitment)
// ---------------------------------------------------------------------------
export function createRecruitmentRouter(
  config: AppConfig,
  authStore: AuthStore,
  opsStore: OperationsStore,
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);

  router.get('/jobs', authenticate, async (req, res, next) => {
    try {
      const canManage = hasPermission(req.authUser!.role, 'recruitment:manage');
      const jobs = await opsStore.listJobs(!canManage);
      sendSuccess(req, res, { jobs: jobs.map(toJobDto) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/jobs', authenticate, requirePermission('recruitment:manage'), async (req, res, next) => {
    try {
      const input = createJobOpeningSchema.parse(req.body);
      const job = await opsStore.createJob({
        title: input.title,
        department: input.department,
        location: input.location,
        openings: input.openings,
        description: input.description ?? null,
        status: input.status,
        createdBy: req.authUser!.id,
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'recruitment.job_created',
        targetType: 'JobOpening',
        targetId: job.id,
        metadata: { title: job.title, department: job.department },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { job: toJobDto(job) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/jobs/:id', authenticate, requirePermission('recruitment:manage'), async (req, res, next) => {
    try {
      const input = updateJobOpeningSchema.parse(req.body);
      const updated = await opsStore.updateJob(String(req.params.id), input);
      if (!updated) throw new AppError(404, 'JOB_NOT_FOUND', 'Job opening not found');
      sendSuccess(req, res, { job: toJobDto(updated) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/candidates', authenticate, async (req, res, next) => {
    try {
      const canManage = hasPermission(req.authUser!.role, 'recruitment:manage');
      const [jobs, candidates] = await Promise.all([
        opsStore.listJobs(false),
        // Employees only ever see their own referrals; DB query itself enforces the scope.
        opsStore.listCandidates(canManage ? undefined : { referredByUserId: req.authUser!.id }),
      ]);
      const titles = new Map(jobs.map((j) => [j.id, j.title]));
      sendSuccess(req, res, { candidates: candidates.map((c) => toCandidateDto(c, titles)) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/referrals', authenticate, requirePermission('referrals:create'), async (req, res, next) => {
    try {
      const input = createReferralSchema.parse(req.body);
      const job = await opsStore.findJobById(input.jobOpeningId);
      if (!job || job.status !== 'open') {
        throw new AppError(404, 'JOB_NOT_OPEN', 'Selected job opening is not accepting referrals');
      }
      const candidate = await opsStore.createCandidate({
        jobOpeningId: job.id,
        name: input.name,
        email: input.email,
        phone: input.phone ?? null,
        source: 'referral',
        stage: 'applied',
        referredByUserId: req.authUser!.id,
        resumeNote: input.resumeNote ?? null,
        notes: null,
        interviewDate: null,
        createdBy: req.authUser!.id,
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'recruitment.referral_submitted',
        targetType: 'Candidate',
        targetId: candidate.id,
        metadata: { jobOpeningId: job.id, stage: 'applied' },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { candidate: toCandidateDto(candidate, new Map([[job.id, job.title]])) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.post('/candidates', authenticate, requirePermission('recruitment:manage'), async (req, res, next) => {
    try {
      const input = createCandidateSchema.parse(req.body);
      const job = await opsStore.findJobById(input.jobOpeningId);
      if (!job) throw new AppError(404, 'JOB_NOT_FOUND', 'Job opening not found');
      const candidate = await opsStore.createCandidate({
        jobOpeningId: job.id,
        name: input.name,
        email: input.email,
        phone: input.phone ?? null,
        source: input.source,
        stage: 'applied',
        referredByUserId: input.source === 'referral' ? req.authUser!.id : null,
        resumeNote: input.resumeNote ?? null,
        notes: input.notes ?? null,
        interviewDate: null,
        createdBy: req.authUser!.id,
      });
      sendSuccess(req, res, { candidate: toCandidateDto(candidate, new Map([[job.id, job.title]])) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/candidates/:id', authenticate, requirePermission('recruitment:manage'), async (req, res, next) => {
    try {
      const input = updateCandidateSchema.parse(req.body);
      const existing = await opsStore.findCandidateById(String(req.params.id));
      if (!existing) throw new AppError(404, 'CANDIDATE_NOT_FOUND', 'Candidate not found');
      const updated = await opsStore.updateCandidate(existing.id, {
        ...(input.stage !== undefined ? { stage: input.stage } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.interviewDate !== undefined ? { interviewDate: parseOptionalDate(input.interviewDate) } : {}),
      });
      if (input.stage && input.stage !== existing.stage) {
        await authStore.createAuditLog({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'recruitment.candidate_stage_changed',
          targetType: 'Candidate',
          targetId: existing.id,
          metadata: { from: existing.stage, to: input.stage },
          ...auditMeta(req),
        });
      }
      const job = await opsStore.findJobById(existing.jobOpeningId);
      sendSuccess(req, res, {
        candidate: toCandidateDto(updated!, job ? new Map([[job.id, job.title]]) : new Map()),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

// ---------------------------------------------------------------------------
// 2. Performance Router (/api/performance)
// ---------------------------------------------------------------------------
export function createPerformanceRouter(
  config: AppConfig,
  authStore: AuthStore,
  opsStore: OperationsStore,
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);

  router.get('/cycles', authenticate, async (req, res, next) => {
    try {
      const canManage = hasPermission(req.authUser!.role, 'reviews:manage_cycles');
      const cycles = await opsStore.listReviewCycles(!canManage);
      sendSuccess(req, res, { cycles: cycles.map(toCycleDto) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/cycles', authenticate, requirePermission('reviews:manage_cycles'), async (req, res, next) => {
    try {
      const input = createReviewCycleSchema.parse(req.body);
      const startDate = parseOptionalDate(input.startDate);
      const endDate = parseOptionalDate(input.endDate);
      if (!startDate || !endDate || endDate < startDate) {
        throw new AppError(400, 'INVALID_RANGE', 'End date must be on or after start date');
      }
      const cycle = await opsStore.createReviewCycle({
        title: input.title,
        periodLabel: input.periodLabel,
        startDate,
        endDate,
        status: input.status,
        createdBy: req.authUser!.id,
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'performance.cycle_created',
        targetType: 'ReviewCycle',
        targetId: cycle.id,
        metadata: { title: cycle.title },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { cycle: toCycleDto(cycle) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/cycles/:id', authenticate, requirePermission('reviews:manage_cycles'), async (req, res, next) => {
    try {
      const input = updateReviewCycleSchema.parse(req.body);
      const updated = await opsStore.updateReviewCycle(String(req.params.id), {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.periodLabel !== undefined ? { periodLabel: input.periodLabel } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.startDate !== undefined ? { startDate: parseOptionalDate(input.startDate) ?? undefined } : {}),
        ...(input.endDate !== undefined ? { endDate: parseOptionalDate(input.endDate) ?? undefined } : {}),
      });
      if (!updated) throw new AppError(404, 'CYCLE_NOT_FOUND', 'Review cycle not found');
      sendSuccess(req, res, { cycle: toCycleDto(updated) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reviews', authenticate, async (req, res, next) => {
    try {
      const canReadAll = hasPermission(req.authUser!.role, 'reviews:read_all');
      const [cycles, reviews, users] = await Promise.all([
        opsStore.listReviewCycles(false),
        // Section 5: Admin sees all reviews; HR and Employee see own review & result only.
        opsStore.listReviews(canReadAll ? undefined : { userId: req.authUser!.id }),
        userNameMap(authStore, req.authUser!),
      ]);
      const cycleTitles = new Map(cycles.map((c) => [c.id, c.title]));
      sendSuccess(req, res, { reviews: reviews.map((r) => toReviewDto(r, cycleTitles, users)) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reviews/self', authenticate, requirePermission('reviews:self'), async (req, res, next) => {
    try {
      const input = submitSelfReviewSchema.parse(req.body);
      const cycle = await opsStore.findReviewCycleById(input.cycleId);
      if (!cycle || cycle.status !== 'active') {
        throw new AppError(400, 'CYCLE_NOT_ACTIVE', 'This review cycle is not open for self-review');
      }
      const existing = await opsStore.findReviewByCycleAndUser(cycle.id, req.authUser!.id);
      if (existing && existing.status === 'completed') {
        throw new AppError(409, 'REVIEW_COMPLETED', 'Completed reviews cannot be edited');
      }
      const review = await opsStore.upsertSelfReview({
        cycleId: cycle.id,
        userId: req.authUser!.id,
        selfSummary: input.selfSummary,
        selfRating: input.selfRating,
        createdBy: req.authUser!.id,
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'performance.self_review_submitted',
        targetType: 'Review',
        targetId: review.id,
        metadata: { cycleId: cycle.id },
        ...auditMeta(req),
      });
      sendSuccess(
        req,
        res,
        { review: toReviewDto(review, new Map([[cycle.id, cycle.title]]), new Map()) },
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  router.patch('/reviews/:id', authenticate, requirePermission('reviews:read_all'), async (req, res, next) => {
    try {
      const input = completeReviewSchema.parse(req.body);
      const existing = await opsStore.findReviewById(String(req.params.id));
      if (!existing) throw new AppError(404, 'REVIEW_NOT_FOUND', 'Review not found');
      if (isSelfApprovalBlocked(req.authUser!.id, existing.userId)) {
        throw new AppError(403, 'SELF_APPROVAL_BLOCKED', 'You cannot finalize your own review');
      }
      const updated = await opsStore.updateReview(existing.id, {
        managerFeedback: input.managerFeedback,
        finalRating: input.finalRating,
        reviewedByUserId: req.authUser!.id,
        completedAt: new Date(),
        status: 'completed',
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'performance.review_completed',
        targetType: 'Review',
        targetId: existing.id,
        metadata: { userId: existing.userId, finalRating: input.finalRating },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { review: toReviewDto(updated!, new Map(), new Map()) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/goals', authenticate, async (req, res, next) => {
    try {
      const isAdmin = req.authUser!.role === 'admin';
      const reports = isAdmin ? [] : await directReportIds(authStore, req.authUser!.id);
      const [goals, users] = await Promise.all([
        opsStore.listGoals(isAdmin ? undefined : { ownerUserIds: [req.authUser!.id, ...reports] }),
        userNameMap(authStore, req.authUser!),
      ]);
      sendSuccess(req, res, { goals: goals.map((g) => toGoalDto(g, users)) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/goals', authenticate, async (req, res, next) => {
    try {
      const input = createGoalSchema.parse(req.body);
      const ownerUserId = input.ownerUserId ?? req.authUser!.id;
      if (ownerUserId !== req.authUser!.id) {
        const reports = await directReportIds(authStore, req.authUser!.id);
        const allowed = req.authUser!.role === 'admin' || reports.includes(ownerUserId);
        if (!allowed) {
          throw new AppError(403, 'FORBIDDEN', 'You can only set goals for yourself or direct reports');
        }
      }
      const goal = await opsStore.createGoal({
        ownerUserId,
        title: input.title,
        description: input.description ?? null,
        targetDate: parseOptionalDate(input.targetDate),
        progressPct: input.progressPct,
        status: input.status,
        createdBy: req.authUser!.id,
      });
      sendSuccess(req, res, { goal: toGoalDto(goal, new Map()) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/goals/:id', authenticate, async (req, res, next) => {
    try {
      const input = updateGoalSchema.parse(req.body);
      const existing = await opsStore.findGoalById(String(req.params.id));
      if (!existing) throw new AppError(404, 'GOAL_NOT_FOUND', 'Goal not found');
      if (existing.ownerUserId !== req.authUser!.id && req.authUser!.role !== 'admin') {
        throw new AppError(403, 'FORBIDDEN', 'Only the owner or Admin can edit this goal');
      }
      const updated = await opsStore.updateGoal(existing.id, {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.progressPct !== undefined ? { progressPct: input.progressPct } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.targetDate !== undefined ? { targetDate: parseOptionalDate(input.targetDate) } : {}),
      });
      sendSuccess(req, res, { goal: toGoalDto(updated!, new Map()) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tasks', authenticate, async (req, res, next) => {
    try {
      const isPrivileged = req.authUser!.role === 'admin' || req.authUser!.role === 'hr';
      const reports = isPrivileged ? [] : await directReportIds(authStore, req.authUser!.id);
      const [tasks, users] = await Promise.all([
        opsStore.listTasks(
          isPrivileged ? undefined : { assigneeUserIds: [req.authUser!.id, ...reports] },
        ),
        userNameMap(authStore, req.authUser!),
      ]);
      sendSuccess(req, res, { tasks: tasks.map((t) => toTaskDto(t, users)) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/tasks', authenticate, async (req, res, next) => {
    try {
      const input = createTaskSchema.parse(req.body);
      const assigneeUserId = input.assigneeUserId ?? req.authUser!.id;
      if (assigneeUserId !== req.authUser!.id) {
        const isPrivileged = req.authUser!.role === 'admin' || req.authUser!.role === 'hr';
        const reports = isPrivileged ? [] : await directReportIds(authStore, req.authUser!.id);
        if (!isPrivileged && !reports.includes(assigneeUserId)) {
          throw new AppError(403, 'FORBIDDEN', 'You can only assign tasks to yourself or direct reports');
        }
      }
      const task = await opsStore.createTask({
        assigneeUserId,
        title: input.title,
        description: input.description ?? null,
        dueDate: parseOptionalDate(input.dueDate),
        priority: input.priority,
        status: input.status,
        createdBy: req.authUser!.id,
      });
      sendSuccess(req, res, { task: toTaskDto(task, new Map()) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/tasks/:id', authenticate, async (req, res, next) => {
    try {
      const input = updateTaskSchema.parse(req.body);
      const existing = await opsStore.findTaskById(String(req.params.id));
      if (!existing) throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
      const isPrivileged = req.authUser!.role === 'admin' || req.authUser!.role === 'hr';
      const reports = isPrivileged ? [] : await directReportIds(authStore, req.authUser!.id);
      if (
        existing.assigneeUserId !== req.authUser!.id &&
        !isPrivileged &&
        !reports.includes(existing.assigneeUserId)
      ) {
        throw new AppError(403, 'FORBIDDEN', 'You cannot modify this task');
      }
      const updated = await opsStore.updateTask(existing.id, {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.dueDate !== undefined ? { dueDate: parseOptionalDate(input.dueDate) } : {}),
      });
      sendSuccess(req, res, { task: toTaskDto(updated!, new Map()) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

// ---------------------------------------------------------------------------
// 3. Assets Router (/api/assets)
// ---------------------------------------------------------------------------
export function createAssetsRouter(
  config: AppConfig,
  authStore: AuthStore,
  opsStore: OperationsStore,
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);

  router.get('/', authenticate, async (req, res, next) => {
    try {
      const canSeeAll =
        hasPermission(req.authUser!.role, 'assets:manage') ||
        hasPermission(req.authUser!.role, 'assets:assign');
      const [assets, assignments, users] = await Promise.all([
        opsStore.listAssets(),
        opsStore.listActiveAssignments(canSeeAll ? undefined : { assigneeUserId: req.authUser!.id }),
        userNameMap(authStore, req.authUser!),
      ]);
      const byAsset = new Map(assignments.map((a) => [a.assetId, a]));
      const visibleAssets = canSeeAll ? assets : assets.filter((a) => byAsset.has(a.id));
      sendSuccess(req, res, {
        assets: visibleAssets.map((a) => toAssetDto(a, byAsset.get(a.id) ?? null, users)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', authenticate, requirePermission('assets:manage'), async (req, res, next) => {
    try {
      const input = createAssetSchema.parse(req.body);
      const dup = await opsStore.findAssetByTag(input.assetTag);
      if (dup) throw new AppError(409, 'ASSET_TAG_EXISTS', 'An asset with this tag already exists');
      const asset = await opsStore.createAsset({
        assetTag: input.assetTag,
        name: input.name,
        category: input.category,
        serialNumber: input.serialNumber ?? null,
        status: 'available',
        notes: input.notes ?? null,
        createdBy: req.authUser!.id,
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'assets.created',
        targetType: 'Asset',
        targetId: asset.id,
        metadata: { assetTag: asset.assetTag, category: asset.category },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { asset: toAssetDto(asset, null, new Map()) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', authenticate, requirePermission('assets:manage'), async (req, res, next) => {
    try {
      const input = updateAssetSchema.parse(req.body);
      const updated = await opsStore.updateAsset(String(req.params.id), input);
      if (!updated) throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset not found');
      const active = await opsStore.findActiveAssignmentByAssetId(updated.id);
      sendSuccess(req, res, { asset: toAssetDto(updated, active, new Map()) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/assign', authenticate, requirePermission('assets:assign'), async (req, res, next) => {
    try {
      const input = assignAssetSchema.parse(req.body);
      const asset = await opsStore.findAssetById(String(req.params.id));
      if (!asset) throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset not found');
      if (asset.status !== 'available') {
        throw new AppError(409, 'ASSET_NOT_AVAILABLE', `Asset is currently ${asset.status}`);
      }
      const assignee = await authStore.findUserById(input.assigneeUserId);
      if (!assignee) throw new AppError(404, 'USER_NOT_FOUND', 'Assignee user not found');
      const assignment = await opsStore.createAssetAssignment({
        assetId: asset.id,
        assigneeUserId: assignee.id,
        conditionNote: input.conditionNote ?? null,
        createdBy: req.authUser!.id,
      });
      const updated = await opsStore.updateAsset(asset.id, { status: 'assigned' });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'assets.assigned',
        targetType: 'Asset',
        targetId: asset.id,
        metadata: { assetTag: asset.assetTag, assigneeUserId: assignee.id },
        ...auditMeta(req),
      });
      sendSuccess(req, res, {
        asset: toAssetDto(updated!, assignment, new Map([[assignee.id, { name: assignee.name }]])),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/return', authenticate, requirePermission('assets:assign'), async (req, res, next) => {
    try {
      const input = returnAssetSchema.parse(req.body);
      const asset = await opsStore.findAssetById(String(req.params.id));
      if (!asset) throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset not found');
      const active = await opsStore.findActiveAssignmentByAssetId(asset.id);
      if (!active) throw new AppError(409, 'NOT_ASSIGNED', 'Asset has no active assignment');
      await opsStore.updateAssetAssignment(active.id, {
        returnedAt: new Date(),
        ...(input.conditionNote ? { conditionNote: input.conditionNote } : {}),
      });
      const updated = await opsStore.updateAsset(asset.id, { status: 'available' });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'assets.returned',
        targetType: 'Asset',
        targetId: asset.id,
        metadata: { assetTag: asset.assetTag },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { asset: toAssetDto(updated!, null, new Map()) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/report-issue', authenticate, requirePermission('assets:report_issue'), async (req, res, next) => {
    try {
      const input = reportAssetIssueSchema.parse(req.body);
      const asset = await opsStore.findAssetById(String(req.params.id));
      if (!asset) throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset not found');
      const active = await opsStore.findActiveAssignmentByAssetId(asset.id);
      const isManager =
        hasPermission(req.authUser!.role, 'assets:manage') ||
        hasPermission(req.authUser!.role, 'assets:assign');
      if (!active || (active.assigneeUserId !== req.authUser!.id && !isManager)) {
        throw new AppError(403, 'FORBIDDEN', 'You can only report issues on assets assigned to you');
      }
      const updatedAssignment = await opsStore.updateAssetAssignment(active.id, {
        issueReported: true,
        issueNote: input.issueNote,
        issueReportedAt: new Date(),
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'assets.issue_reported',
        targetType: 'Asset',
        targetId: asset.id,
        metadata: { assetTag: asset.assetTag },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { asset: toAssetDto(asset, updatedAssignment, new Map()) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

// ---------------------------------------------------------------------------
// 4. Helpdesk Router (/api/helpdesk)
// ---------------------------------------------------------------------------
export function createHelpdeskRouter(
  config: AppConfig,
  authStore: AuthStore,
  opsStore: OperationsStore,
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);

  router.get('/', authenticate, async (req, res, next) => {
    try {
      const canSeeAll =
        hasPermission(req.authUser!.role, 'helpdesk:read_all') ||
        hasPermission(req.authUser!.role, 'helpdesk:handle');
      const [tickets, users] = await Promise.all([
        opsStore.listTickets(canSeeAll ? undefined : { requesterUserId: req.authUser!.id }),
        userNameMap(authStore, req.authUser!),
      ]);
      sendSuccess(req, res, { tickets: tickets.map((t) => toTicketDto(t, users)) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', authenticate, requirePermission('helpdesk:own'), async (req, res, next) => {
    try {
      const input = createTicketSchema.parse(req.body);
      const code = `TKT-${randomBytes(3).toString('hex').toUpperCase()}`;
      const ticket = await opsStore.createTicket({
        ticketCode: code,
        requesterUserId: req.authUser!.id,
        subject: input.subject,
        category: input.category,
        priority: input.priority,
        status: 'open',
        description: input.description,
        assignedToUserId: null,
        resolutionNote: null,
        createdBy: req.authUser!.id,
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'helpdesk.ticket_created',
        targetType: 'Ticket',
        targetId: ticket.id,
        metadata: { ticketCode: ticket.ticketCode, category: ticket.category },
        ...auditMeta(req),
      });
      sendSuccess(
        req,
        res,
        { ticket: toTicketDto(ticket, new Map([[req.authUser!.id, { name: req.authUser!.name }]])) },
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', authenticate, async (req, res, next) => {
    try {
      const ticket = await opsStore.findTicketById(String(req.params.id));
      if (!ticket) throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
      const canSeeAll =
        hasPermission(req.authUser!.role, 'helpdesk:read_all') ||
        hasPermission(req.authUser!.role, 'helpdesk:handle');
      if (!canSeeAll && ticket.requesterUserId !== req.authUser!.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view your own helpdesk tickets');
      }
      const users = await userNameMap(authStore, req.authUser!);
      sendSuccess(req, res, { ticket: toTicketDto(ticket, users) });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', authenticate, requirePermission('helpdesk:handle'), async (req, res, next) => {
    try {
      const input = updateTicketSchema.parse(req.body);
      const existing = await opsStore.findTicketById(String(req.params.id));
      if (!existing) throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
      const updated = await opsStore.updateTicket(existing.id, input);
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'helpdesk.ticket_updated',
        targetType: 'Ticket',
        targetId: existing.id,
        metadata: { ticketCode: existing.ticketCode, status: input.status ?? existing.status },
        ...auditMeta(req),
      });
      const users = await userNameMap(authStore, req.authUser!);
      sendSuccess(req, res, { ticket: toTicketDto(updated!, users) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/comments', authenticate, async (req, res, next) => {
    try {
      const input = addTicketCommentSchema.parse(req.body);
      const existing = await opsStore.findTicketById(String(req.params.id));
      if (!existing) throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
      const canSeeAll =
        hasPermission(req.authUser!.role, 'helpdesk:read_all') ||
        hasPermission(req.authUser!.role, 'helpdesk:handle');
      if (!canSeeAll && existing.requesterUserId !== req.authUser!.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only comment on your own tickets');
      }
      const updated = await opsStore.addTicketComment(existing.id, {
        authorUserId: req.authUser!.id,
        authorName: req.authUser!.name,
        authorRole: req.authUser!.role,
        message: input.message,
      });
      const users = await userNameMap(authStore, req.authUser!);
      sendSuccess(req, res, { ticket: toTicketDto(updated!, users) }, 201);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

// ---------------------------------------------------------------------------
// 5. Announcements Router (/api/announcements)
// ---------------------------------------------------------------------------
export function createAnnouncementsRouter(
  config: AppConfig,
  authStore: AuthStore,
  opsStore: OperationsStore,
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);

  router.get('/', authenticate, requirePermission('announcements:read'), async (req, res, next) => {
    try {
      const items = await opsStore.listAnnouncements();
      sendSuccess(req, res, {
        announcements: items.map((a) => toAnnouncementDto(a, req.authUser!.id)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', authenticate, requirePermission('announcements:create'), async (req, res, next) => {
    try {
      const input = createAnnouncementSchema.parse(req.body);
      const item = await opsStore.createAnnouncement({
        title: input.title,
        body: input.body,
        category: input.category,
        pinned: input.pinned,
        authorName: req.authUser!.name,
        createdBy: req.authUser!.id,
      });
      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'announcements.created',
        targetType: 'Announcement',
        targetId: item.id,
        metadata: { title: item.title, category: item.category },
        ...auditMeta(req),
      });
      sendSuccess(req, res, { announcement: toAnnouncementDto(item, req.authUser!.id) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/:id/acknowledge',
    authenticate,
    requirePermission('announcements:acknowledge'),
    async (req, res, next) => {
      try {
        const updated = await opsStore.acknowledgeAnnouncement(
          String(req.params.id),
          req.authUser!.id,
        );
        if (!updated) throw new AppError(404, 'ANNOUNCEMENT_NOT_FOUND', 'Announcement not found');
        sendSuccess(req, res, { announcement: toAnnouncementDto(updated, req.authUser!.id) });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
