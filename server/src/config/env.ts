import { randomBytes } from 'node:crypto';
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
  FRONTEND_URL: z.string().trim().optional().default(''),
  MONGODB_URI: z.string().trim().optional().default(''),
  MONGO_URI: z.string().trim().optional().default(''),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900_000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(25),
  JWT_ACCESS_SECRET: z.string().trim().optional().default(''),
  JWT_SECRET: z.string().trim().optional().default(''),
  JWT_REFRESH_SECRET: z.string().trim().optional().default(''),
  JWT_ACCESS_EXPIRES_IN_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  JWT_REFRESH_EXPIRES_IN_SECONDS: z.coerce.number().int().min(300).max(2_592_000).default(604_800),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  DATA_ENCRYPTION_KEY: z.string().trim().optional().default(''),
  AUTH_MAX_FAILED_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  AUTH_LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
  AUTH_REQUIRE_ADMIN_2FA: z.enum(['true', 'false']).default('true'),
  AUTH_REQUIRE_ADMIN_EMAIL_OTP: z.enum(['true', 'false']).default('false'),
  SEED_ADMIN_NAME: z.string().trim().default('Office Pulse Admin'),
  SEED_ADMIN_EMAIL: z.string().trim().default(''),
  DEFAULT_ADMIN_EMAIL: z.string().trim().default(''),
  SEED_ADMIN_PASSWORD: z.string().default(''),
  DEFAULT_ADMIN_PASSWORD: z.string().default(''),
  RESEND_API_KEY: z.string().trim().optional().default(''),
  EMAIL_FROM: z.string().trim().optional().default(''),
  EMAIL_FROM_NAME: z.string().trim().optional().default(''),
  EMAIL_REPLY_TO: z.string().trim().optional().default(''),
  APPS_SCRIPT_EMAIL_URL: z.string().trim().optional().default(''),
  APPS_SCRIPT_EMAIL_SECRET: z.string().trim().optional().default(''),
  GEMINI_API_KEY: z.string().trim().optional().default(''),
  GEMINI_MODEL: z.string().trim().default('gemini-2.5-flash'),
});

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  appName: string;
  timezone: string;
  currency: string;
  corsOrigins: string[];
  frontendUrl: string;
  mongodbUri: string;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  authRateLimitMax: number;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiresInSeconds: number;
  jwtRefreshExpiresInSeconds: number;
  cookieSecure: boolean;
  dataEncryptionKey: Buffer;
  authMaxFailedAttempts: number;
  authLockoutMinutes: number;
  requireAdminTwoFactor: boolean;
  requireAdminEmailOtp: boolean;
  seedAdminName: string;
  seedAdminEmail: string;
  seedAdminPassword: string;
  resendApiKey: string;
  emailFrom: string;
  emailFromName: string;
  emailReplyTo: string;
  appsScriptEmailUrl: string;
  appsScriptEmailSecret: string;
  geminiApiKey: string;
  geminiModel: string;
}

function resolveSecret(
  name: string,
  value: string,
  nodeEnv: 'development' | 'test' | 'production',
): string {
  if (value.length >= 32) return value;
  if (nodeEnv === 'production') {
    throw new Error(`${name} must be set and at least 32 characters long in production`);
  }
  return randomBytes(32).toString('base64url');
}

function resolveEncryptionKey(
  value: string,
  nodeEnv: 'development' | 'test' | 'production',
): Buffer {
  if (value) {
    const decoded = Buffer.from(value, 'base64');
    if (decoded.length !== 32) {
      throw new Error('DATA_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
    }
    return decoded;
  }
  if (nodeEnv === 'production') {
    throw new Error('DATA_ENCRYPTION_KEY must be set in production');
  }
  return randomBytes(32);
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
  const corsOrigins = Array.from(
    new Set(
      [
        ...data.CORS_ORIGINS.split(',').map((origin) => origin.trim()),
        data.FRONTEND_URL.replace(/\/$/, ''),
      ].filter(Boolean),
    ),
  );
  const rawAccessSecret = data.JWT_ACCESS_SECRET || data.JWT_SECRET;
  const resolvedFrontendUrl = data.FRONTEND_URL || corsOrigins[0] || 'http://localhost:5173';

  return {
    nodeEnv: data.NODE_ENV,
    port: data.PORT,
    appName: data.APP_NAME,
    timezone: data.APP_TIMEZONE,
    currency: data.APP_CURRENCY,
    corsOrigins,
    frontendUrl: resolvedFrontendUrl.replace(/\/$/, ''),
    mongodbUri: data.MONGODB_URI || data.MONGO_URI,
    rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: data.RATE_LIMIT_MAX_REQUESTS,
    authRateLimitMax: data.AUTH_RATE_LIMIT_MAX,
    jwtAccessSecret: resolveSecret('JWT_ACCESS_SECRET', rawAccessSecret, data.NODE_ENV),
    jwtRefreshSecret: resolveSecret('JWT_REFRESH_SECRET', data.JWT_REFRESH_SECRET, data.NODE_ENV),
    jwtAccessExpiresInSeconds: data.JWT_ACCESS_EXPIRES_IN_SECONDS,
    jwtRefreshExpiresInSeconds: data.JWT_REFRESH_EXPIRES_IN_SECONDS,
    cookieSecure:
      data.COOKIE_SECURE !== undefined ? data.COOKIE_SECURE === 'true' : data.NODE_ENV === 'production',
    dataEncryptionKey: resolveEncryptionKey(data.DATA_ENCRYPTION_KEY, data.NODE_ENV),
    authMaxFailedAttempts: data.AUTH_MAX_FAILED_ATTEMPTS,
    authLockoutMinutes: data.AUTH_LOCKOUT_MINUTES,
    requireAdminTwoFactor: data.AUTH_REQUIRE_ADMIN_2FA === 'true',
    requireAdminEmailOtp: data.AUTH_REQUIRE_ADMIN_EMAIL_OTP === 'true',
    seedAdminName: data.SEED_ADMIN_NAME,
    seedAdminEmail: data.SEED_ADMIN_EMAIL || data.DEFAULT_ADMIN_EMAIL,
    seedAdminPassword: data.SEED_ADMIN_PASSWORD || data.DEFAULT_ADMIN_PASSWORD,
    resendApiKey: data.RESEND_API_KEY,
    emailFrom: data.EMAIL_FROM || 'Office Pulse <no-reply@officepulse.local>',
    emailFromName: data.EMAIL_FROM_NAME || data.APP_NAME,
    emailReplyTo: data.EMAIL_REPLY_TO,
    appsScriptEmailUrl: data.APPS_SCRIPT_EMAIL_URL,
    appsScriptEmailSecret: data.APPS_SCRIPT_EMAIL_SECRET,
    geminiApiKey: data.GEMINI_API_KEY,
    geminiModel: data.GEMINI_MODEL || 'gemini-2.5-flash',
  };
}
