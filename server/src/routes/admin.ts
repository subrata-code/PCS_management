import { Router, type Request } from 'express';
import {
  approvalDecisionSchema,
  canReadSalary,
  canReadTeamLeaveOrTasks,
  createInviteSchema,
  hasPermission,
  updateManagerSchema,
  updateUserRoleSchema,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { generateInviteCode, maskSensitiveValue, sha256Hex } from '../security/crypto.js';
import {
  buildAuditReadScope,
  buildLeaveOrTaskReadScope,
  buildSalaryReadScope,
  projectUserForDirectory,
} from '../security/queryScopes.js';
import type { AuthStore } from '../services/authStore.js';
import { toAuditLogDto, toAuthUserDto, toInviteSummaryDto } from '../services/authPresenters.js';
import { sendSuccess } from '../utils/respond.js';

function auditMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.header('user-agent')?.slice(0, 200) ?? null,
    requestId: req.requestId ?? null,
  };
}

export function createUsersRouter(config: AppConfig, store: AuthStore): Router {
  const router = Router();
  const { authenticate, requireAnyPermission, requirePermission, requireNotSelf } =
    createAuthMiddleware(store, config);

  router.use(authenticate);

  // GET /api/users/directory (all active roles — employees see work details only)
  router.get('/directory', requirePermission('employees:read_directory'), async (req, res, next) => {
    try {
      const actor = { id: req.authUser!.id, role: req.authUser!.role };
      const users = await store.listUsersScoped(actor);
      sendSuccess(req, res, {
        users: users.map((u) => projectUserForDirectory(u, actor)),
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/users/pending (Admin sees HR + Employee; HR sees Employee ONLY)
  router.get(
    '/pending',
    requireAnyPermission(['accounts:approve_employee', 'accounts:approve_hr']),
    async (req, res, next) => {
      try {
        const actor = { id: req.authUser!.id, role: req.authUser!.role };
        const canApproveHr = hasPermission(actor.role, 'accounts:approve_hr');
        const pending = await store.listUsersScoped(actor, { status: 'pending_approval' });
        const visible = pending.filter((user) => (user.role === 'hr' ? canApproveHr : true));
        sendSuccess(req, res, {
          users: visible.map((u) => toAuthUserDto(u, config)),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // POST /api/users/:id/decision (approve or reject pending join request)
  router.post(
    '/:id/decision',
    requireAnyPermission(['accounts:approve_employee', 'accounts:approve_hr']),
    requireNotSelf((req) => req.params.id, 'account_approval'),
    async (req, res, next) => {
      try {
        const input = approvalDecisionSchema.parse(req.body);
        const actor = req.authUser!;
        const target = await store.findUserById(req.params.id ?? '');
        if (!target || target.isDeleted) {
          throw new AppError(404, 'USER_NOT_FOUND', 'User request not found');
        }
        if (target.status !== 'pending_approval') {
          throw new AppError(
            409,
            'NOT_PENDING_APPROVAL',
            `User status is ${target.status}, not pending_approval`,
          );
        }

        // Strict Section 4/5 guard: HR accounts can ONLY be approved by Admin.
        if (target.role === 'hr' && !hasPermission(actor.role, 'accounts:approve_hr')) {
          await store.createAuditLog({
            actorId: actor.id,
            actorRole: actor.role,
            action: 'account.hr_approval_denied',
            targetType: 'User',
            targetId: target.id,
            metadata: { attemptedDecision: input.decision },
            ...auditMeta(req),
          });
          throw new AppError(403, 'ADMIN_ONLY', 'Only Admin can approve or reject HR accounts');
        }

        const nextStatus = input.decision === 'approve' ? 'active' : 'rejected';
        const updated = await store.updateUser(target.id, {
          status: nextStatus,
          approvedBy: actor.id,
          approvedAt: new Date(),
          approvalNote: input.note ?? null,
        });

        await store.createAuditLog({
          actorId: actor.id,
          actorRole: actor.role,
          action: input.decision === 'approve' ? 'account.approved' : 'account.rejected',
          targetType: 'User',
          targetId: target.id,
          metadata: { targetRole: target.role, note: input.note ?? null },
          ...auditMeta(req),
        });

        sendSuccess(req, res, { user: toAuthUserDto(updated!, config) });
      } catch (err) {
        next(err);
      }
    },
  );

  // PATCH /api/users/:id/role (Admin ONLY; cannot change own role)
  router.patch(
    '/:id/role',
    requirePermission('roles:manage'),
    requireNotSelf((req) => req.params.id, 'account_approval'),
    async (req, res, next) => {
      try {
        const input = updateUserRoleSchema.parse(req.body);
        const target = await store.findUserById(req.params.id ?? '');
        if (!target || target.isDeleted) {
          throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        const previousRole = target.role;
        const updated = await store.updateUser(target.id, { role: input.role });
        await store.revokeAllUserRefreshTokens(target.id);

        await store.createAuditLog({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'user.role_changed',
          targetType: 'User',
          targetId: target.id,
          metadata: { previousRole, newRole: input.role },
          ...auditMeta(req),
        });

        sendSuccess(req, res, { user: toAuthUserDto(updated!, config) });
      } catch (err) {
        next(err);
      }
    },
  );

  // PATCH /api/users/:id/manager (sets reporting-manager relation — not a fourth role)
  router.patch('/:id/manager', requirePermission('employees:manage'), async (req, res, next) => {
    try {
      const input = updateManagerSchema.parse(req.body);
      const targetId = req.params.id ?? '';
      const target = await store.findUserById(targetId);
      if (!target || target.isDeleted) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
      }
      if (input.reportingManagerId === target.id) {
        throw new AppError(400, 'INVALID_MANAGER', 'An employee cannot report to themselves');
      }
      if (input.reportingManagerId) {
        const manager = await store.findUserById(input.reportingManagerId);
        if (!manager || manager.status !== 'active') {
          throw new AppError(400, 'INVALID_MANAGER', 'Reporting manager must be an active user');
        }
      }

      const previousManagerId = target.reportingManagerId;
      const updated = await store.updateUser(target.id, {
        reportingManagerId: input.reportingManagerId,
      });

      await store.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'user.manager_updated',
        targetType: 'User',
        targetId: target.id,
        metadata: { previousManagerId, reportingManagerId: input.reportingManagerId },
        ...auditMeta(req),
      });

      sendSuccess(req, res, { user: toAuthUserDto(updated!, config) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createInvitesRouter(config: AppConfig, store: AuthStore): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(store, config);

  router.use(authenticate, requirePermission('invites:manage'));

  router.get('/', async (req, res, next) => {
    try {
      const invites = await store.listInvites();
      sendSuccess(req, res, { invites: invites.map(toInviteSummaryDto) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const input = createInviteSchema.parse(req.body);
      const rawCode = generateInviteCode();
      const expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);

      const invite = await store.createInvite({
        codeHash: sha256Hex(rawCode),
        codePreview: maskSensitiveValue(rawCode, 4),
        email: input.email ?? null,
        department: input.department ?? null,
        role: 'employee',
        maxUses: input.maxUses,
        expiresAt,
        createdBy: req.authUser!.id,
      });

      await store.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'invite.created',
        targetType: 'Invite',
        targetId: invite.id,
        metadata: {
          email: invite.email,
          department: invite.department,
          maxUses: invite.maxUses,
          expiresAt: invite.expiresAt.toISOString(),
        },
        ...auditMeta(req),
      });

      // Raw invite code is returned ONCE; only its SHA-256 hash is persisted.
      sendSuccess(req, res, { code: rawCode, invite: toInviteSummaryDto(invite) }, 201);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/revoke', async (req, res, next) => {
    try {
      const invite = await store.revokeInvite(req.params.id ?? '');
      if (!invite) {
        throw new AppError(404, 'INVITE_NOT_FOUND', 'Invite not found');
      }

      await store.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'invite.revoked',
        targetType: 'Invite',
        targetId: invite.id,
        ...auditMeta(req),
      });

      sendSuccess(req, res, { invite: toInviteSummaryDto(invite) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createAuditLogsRouter(config: AppConfig, store: AuthStore): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(store, config);

  router.use(authenticate, requirePermission('audit:read'));

  router.get('/', async (req, res, next) => {
    try {
      const actor = { id: req.authUser!.id, role: req.authUser!.role };
      if (!buildAuditReadScope(actor)) {
        throw new AppError(403, 'FORBIDDEN', 'Audit log access is restricted to Admin');
      }
      const limit = Number(req.query.limit ?? 100);
      const logs = await store.listAuditLogsScoped(actor, Number.isFinite(limit) ? limit : 100);
      sendSuccess(req, res, { logs: logs.map(toAuditLogDto) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

/**
 * Lightweight policy verification routes for Phase 2 role/manager/self-approval tests.
 * Full feature routes replace/extend these in Phases 4-8.
 */
export function createAccessCheckRouter(config: AppConfig, store: AuthStore): Router {
  const router = Router();
  const { authenticate, requireAnyPermission, requirePermission, requireNotSelf } =
    createAuthMiddleware(store, config);

  router.use(authenticate);

  router.get('/settings', requirePermission('settings:manage'), (req, res) => {
    sendSuccess(req, res, { allowed: true, scope: 'company_settings' });
  });

  router.get('/payroll-approval', requirePermission('payroll:approve_lock'), (req, res) => {
    sendSuccess(req, res, { allowed: true, scope: 'payroll_approval' });
  });

  router.get('/payroll-prepare', requirePermission('payroll:prepare'), (req, res) => {
    sendSuccess(req, res, { allowed: true, scope: 'payroll_prepare' });
  });

  router.get('/salary/:targetUserId', async (req, res, next) => {
    try {
      const actor = { id: req.authUser!.id, role: req.authUser!.role };
      const targetUserId = req.params.targetUserId ?? '';
      if (!canReadSalary({ actorId: actor.id, actorRole: actor.role, targetUserId })) {
        throw new AppError(403, 'SALARY_FORBIDDEN', 'You cannot view this employee salary');
      }
      sendSuccess(req, res, {
        allowed: true,
        queryScope: buildSalaryReadScope(actor),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/team-leave/:targetUserId', async (req, res, next) => {
    try {
      const actor = { id: req.authUser!.id, role: req.authUser!.role };
      const target = await store.findUserById(req.params.targetUserId ?? '');
      if (!target) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Employee not found');
      }
      const allowed = canReadTeamLeaveOrTasks({
        actorId: actor.id,
        actorRole: actor.role,
        targetUserId: target.id,
        targetReportingManagerId: target.reportingManagerId,
      });
      if (!allowed) {
        throw new AppError(403, 'LEAVE_FORBIDDEN', 'You cannot view this employee leave record');
      }
      sendSuccess(req, res, {
        allowed: true,
        queryScope: buildLeaveOrTaskReadScope(actor),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/leave-decision/:targetUserId',
    requirePermission('leave:approve'),
    requireNotSelf((req) => req.params.targetUserId, 'leave_approval'),
    (req, res) => {
      sendSuccess(req, res, { allowed: true, targetUserId: req.params.targetUserId });
    },
  );

  router.post(
    '/salary-change/:targetUserId',
    requireAnyPermission(['salary:manage', 'salary:edit']),
    requireNotSelf((req) => req.params.targetUserId, 'salary_change'),
    (req, res) => {
      sendSuccess(req, res, { allowed: true, targetUserId: req.params.targetUserId });
    },
  );

  router.post(
    '/attendance-correction/:targetUserId',
    requirePermission('attendance:correct'),
    requireNotSelf((req) => req.params.targetUserId, 'attendance_correction'),
    (req, res) => {
      sendSuccess(req, res, { allowed: true, targetUserId: req.params.targetUserId });
    },
  );

  return router;
}
