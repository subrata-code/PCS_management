import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import type { AppConfig } from './config/env.js';
import { requestContext } from './middleware/requestContext.js';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createApiRouter, type ApiRouterOptions } from './routes/index.js';

export function createApp(config: AppConfig, options: ApiRouterOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestContext);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-origin' },
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (config.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CORS_DENIED', 'Origin is not permitted by CORS policy'));
      },
      credentials: true,
    }),
  );

  app.use(
    rateLimit({
      windowMs: config.rateLimitWindowMs,
      max: config.rateLimitMaxRequests,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path === '/api/health',
      message: {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests, please try again shortly.',
        },
      },
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.use('/api', createApiRouter(config, options));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
