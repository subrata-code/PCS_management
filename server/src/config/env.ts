import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { APP_CURRENCY, APP_NAME, APP_TIMEZONE } from '@office-pulse/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRootEnv = path.resolve(__dirname, '../../../.env');
const serverLocalEnv = path.resolve(__dirname, '../../.env');

dotenv.config({ path: repoRootEnv });
dotenv.config({ path: serverLocalEnv, override: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  APP_NAME: z.string().min(1).default(APP_NAME),
  APP_TIMEZONE: z.string().min(1).default(APP_TIMEZONE),
  APP_CURRENCY: z.string().min(1).default(APP_CURRENCY),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().trim().optional().default(''),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900_000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
});

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  appName: string;
  timezone: string;
  currency: string;
  corsOrigins: string[];
  mongodbUri: string;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
}

export function loadConfig(rawEnv: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  const data = parsed.data;
  const corsOrigins = data.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv: data.NODE_ENV,
    port: data.PORT,
    appName: data.APP_NAME,
    timezone: data.APP_TIMEZONE,
    currency: data.APP_CURRENCY,
    corsOrigins,
    mongodbUri: data.MONGODB_URI,
    rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: data.RATE_LIMIT_MAX_REQUESTS,
  };
}
