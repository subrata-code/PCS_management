import { Router } from 'express';
import type { AppConfig } from '../config/env.js';
import type { AuthStore } from '../services/authStore.js';
import { createNotificationSink, type NotificationSink } from '../services/authPresenters.js';
import type { OperationsStore } from '../services/operationsStore.js';
import type { OrgStore } from '../services/orgStore.js';
import type { PayrollStore } from '../services/payrollStore.js';
import type { PolicyStore } from '../services/policyStore.js';
import type { WorkforceStore } from '../services/workforceStore.js';
import {
  createAccessCheckRouter,
  createAuditLogsRouter,
  createInvitesRouter,
  createUsersRouter,
} from './admin.js';
import { createAiRouter } from './ai.js';
import { createAttendanceRouter } from './attendance.js';
import { createAuthRouter } from './auth.js';
import { createDashboardRouter } from './dashboard.js';
import { createDocumentsRouter } from './documents.js';
import { createHealthRouter } from './health.js';
import { createLeaveRouter } from './leave.js';
import {
  createAnnouncementsRouter,
  createAssetsRouter,
  createHelpdeskRouter,
  createPerformanceRouter,
  createRecruitmentRouter,
} from './operations.js';
import { createEmployeesRouter, createOrgRouter } from './org.js';
import { createPayrollRouter } from './payroll.js';

export interface ApiRouterOptions {
  store?: AuthStore;
  orgStore?: OrgStore;
  workforceStore?: WorkforceStore;
  payrollStore?: PayrollStore;
  operationsStore?: OperationsStore;
  policyStore?: PolicyStore;
  storageRoot?: string;
  notifications?: NotificationSink;
  now?: () => Date;
}

export function createApiRouter(config: AppConfig, options: ApiRouterOptions = {}): Router {
  const router = Router();
  router.use('/health', createHealthRouter(config));

  if (options.store) {
    router.use(
      '/auth',
      createAuthRouter(config, options.store, options.notifications ?? createNotificationSink(config)),
    );
    router.use('/users', createUsersRouter(config, options.store));
    router.use('/invites', createInvitesRouter(config, options.store));
    router.use('/audit-logs', createAuditLogsRouter(config, options.store));
    router.use('/access-check', createAccessCheckRouter(config, options.store));

    if (options.policyStore) {
      router.use(
        '/ai',
        createAiRouter(
          config,
          options.store,
          options.policyStore,
          options.orgStore,
          options.workforceStore,
          options.now,
        ),
      );
    }

    if (options.operationsStore) {
      router.use('/recruitment', createRecruitmentRouter(config, options.store, options.operationsStore));
      router.use('/performance', createPerformanceRouter(config, options.store, options.operationsStore));
      router.use('/assets', createAssetsRouter(config, options.store, options.operationsStore));
      router.use('/helpdesk', createHelpdeskRouter(config, options.store, options.operationsStore));
      router.use('/announcements', createAnnouncementsRouter(config, options.store, options.operationsStore));
    }

    if (options.orgStore) {
      router.use('/org', createOrgRouter(config, options.store, options.orgStore));
      router.use('/employees', createEmployeesRouter(config, options.store, options.orgStore));

      if (options.workforceStore) {
        router.use(
          '/attendance',
          createAttendanceRouter(
            config,
            options.store,
            options.orgStore,
            options.workforceStore,
            options.now,
          ),
        );
        router.use(
          '/leave',
          createLeaveRouter(
            config,
            options.store,
            options.orgStore,
            options.workforceStore,
            options.now,
          ),
        );
        router.use(
          '/dashboard',
          createDashboardRouter(
            config,
            options.store,
            options.orgStore,
            options.workforceStore,
            options.now,
          ),
        );

        if (options.payrollStore) {
          router.use(
            '/payroll',
            createPayrollRouter(
              config,
              options.store,
              options.orgStore,
              options.workforceStore,
              options.payrollStore,
              options.now,
            ),
          );
          router.use(
            '/documents',
            createDocumentsRouter(
              config,
              options.store,
              options.orgStore,
              options.payrollStore,
              options.storageRoot,
            ),
          );
        }
      }
    }
  }

  return router;
}
