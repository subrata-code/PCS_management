import { Router } from 'express';
import { formatDateIst, formatTimeIst, type HealthResponse } from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { getDatabaseStatus } from '../config/database.js';
import { sendSuccess } from '../utils/respond.js';

export function createHealthRouter(config: AppConfig): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const now = new Date();
    const dbStatus = getDatabaseStatus();
    const dbConfigured = Boolean(config.mongodbUri);

    const payload: HealthResponse = {
      status: dbConfigured && dbStatus !== 'connected' ? 'degraded' : 'ok',
      service: config.appName,
      environment: config.nodeEnv,
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      serverTimeUtc: now.toISOString(),
      serverTimeIst: formatTimeIst(now, true),
      displayDateIst: formatDateIst(now),
      timezone: config.timezone,
      currency: config.currency,
      database: {
        status: dbStatus,
        configured: dbConfigured,
      },
    };

    sendSuccess(req, res, payload);
  });

  return router;
}
