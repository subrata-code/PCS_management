import type {
  ApiResponse,
  AuthSessionResponse,
  AuthUserDto,
  EmailOtpChallengeResponse,
  HealthResponse,
  LoginInput,
  Permission,
  RegisterEmployeeInput,
  RegisterHrRequestInput,
  TwoFactorChallengeResponse,
  TwoFactorSetupPayload,
} from '@office-pulse/shared';
import { healthResponseSchema } from '@office-pulse/shared';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '/api';

// Access tokens stay in memory ONLY (never localStorage) to minimize XSS exposure.
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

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

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  includeCsrf?: boolean;
  skipAuth?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!options.skipAuth && inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  if (options.includeCsrf) {
    const csrf = readCookie('op_csrf');
    if (csrf) {
      headers['x-csrf-token'] = csrf;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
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

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  return apiRequest<T>(path, { method: 'GET', signal });
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const data = await apiGet<unknown>('/health', signal);
  return healthResponseSchema.parse(data);
}

export type LoginResult =
  | AuthSessionResponse
  | TwoFactorChallengeResponse
  | EmailOtpChallengeResponse;

export const authApi = {
  login(input: LoginInput) {
    return apiRequest<LoginResult>('/auth/login', {
      method: 'POST',
      body: input,
      skipAuth: true,
    });
  },
  resendLoginOtp(email: string, password: string) {
    return apiRequest<Omit<EmailOtpChallengeResponse, 'requiresEmailOtp'>>(
      '/auth/resend-login-otp',
      { method: 'POST', body: { email, password }, skipAuth: true },
    );
  },
  registerEmployee(input: RegisterEmployeeInput) {
    return apiRequest<{ message: string; user: AuthUserDto; approvalRequired: boolean }>(
      '/auth/register/employee',
      { method: 'POST', body: input, skipAuth: true },
    );
  },
  registerHrRequest(input: RegisterHrRequestInput) {
    return apiRequest<{ message: string; user: AuthUserDto; approvalRequired: boolean }>(
      '/auth/register/hr-request',
      { method: 'POST', body: input, skipAuth: true },
    );
  },
  verifyEmail(token: string) {
    return apiRequest<{ message: string; user: AuthUserDto }>('/auth/verify-email', {
      method: 'POST',
      body: { token },
      skipAuth: true,
    });
  },
  resendVerification(email: string) {
    return apiRequest<{ message: string }>('/auth/resend-verification', {
      method: 'POST',
      body: { email },
      skipAuth: true,
    });
  },
  forgotPassword(email: string) {
    return apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      skipAuth: true,
    });
  },
  resetPassword(token: string, newPassword: string) {
    return apiRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: { token, newPassword },
      skipAuth: true,
    });
  },
  refresh() {
    return apiRequest<AuthSessionResponse>('/auth/refresh', {
      method: 'POST',
      includeCsrf: true,
      skipAuth: true,
    });
  },
  logout() {
    return apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      includeCsrf: true,
    });
  },
  me() {
    return apiRequest<{ user: AuthUserDto }>('/auth/me');
  },
  setupTwoFactor() {
    return apiRequest<TwoFactorSetupPayload>('/auth/2fa/setup', { method: 'POST' });
  },
  verifyTwoFactorSetup(code: string) {
    return apiRequest<{ message: string; backupCodes: string[]; user: AuthUserDto }>(
      '/auth/2fa/verify-setup',
      { method: 'POST', body: { code } },
    );
  },
};

export type { Permission };
