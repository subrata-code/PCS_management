import type { Request, Response } from 'express';
import type { ApiSuccess } from '@office-pulse/shared';

export function sendSuccess<T>(
  req: Request,
  res: Response,
  data: T,
  statusCode = 200,
  extraMeta?: { page?: number; limit?: number; total?: number },
): void {
  const payload: ApiSuccess<T> = {
    success: true,
    data,
    meta: {
      requestId: req.requestId ?? 'unknown',
      timestampUtc: new Date().toISOString(),
      ...extraMeta,
    },
  };
  res.status(statusCode).json(payload);
}
