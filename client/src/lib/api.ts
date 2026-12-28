import {
  healthResponseSchema,
  type ApiResponse,
  type HealthResponse,
} from '@office-pulse/shared';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '/api';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    signal,
  });

  const body = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !body.success) {
    const errorBody = body.success
      ? { code: 'HTTP_ERROR', message: `Request failed with status ${res.status}` }
      : body.error;
    throw new ApiClientError(res.status, errorBody.code, errorBody.message);
  }

  return body.data;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const data = await apiGet<unknown>('/health', signal);
  return healthResponseSchema.parse(data);
}
