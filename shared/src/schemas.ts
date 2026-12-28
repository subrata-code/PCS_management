import { z } from 'zod';
import { ROLES } from './constants.js';

export const roleSchema = z.enum(ROLES);

export const auditMetaSchema = z.object({
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdBy: z.string().nullable(),
  isDeleted: z.boolean().default(false),
  deletedAt: z.string().datetime().nullable().default(null),
});
export type AuditMeta = z.infer<typeof auditMetaSchema>;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface ApiMeta {
  requestId: string;
  timestampUtc: string;
  page?: number;
  limit?: number;
  total?: number;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Array<{ field?: string; message: string }>;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorBody;
  meta: ApiMeta;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorResponse;

export const dbStatusSchema = z.enum(['connected', 'connecting', 'disconnected', 'disconnecting']);
export type DbStatus = z.infer<typeof dbStatusSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  environment: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  serverTimeUtc: z.string().datetime(),
  serverTimeIst: z.string(),
  displayDateIst: z.string(),
  timezone: z.string(),
  currency: z.string(),
  database: z.object({
    status: dbStatusSchema,
    configured: z.boolean(),
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
