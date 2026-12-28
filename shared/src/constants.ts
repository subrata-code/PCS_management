export const APP_NAME = 'Office Pulse' as const;
export const APP_CURRENCY = 'INR' as const;
export const APP_TIMEZONE = 'Asia/Kolkata' as const;
export const APP_LOCALE = 'en-IN' as const;

export const ROLES = ['admin', 'hr', 'employee'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  hr: 'HR',
  employee: 'Employee',
};

export const STATUS_TONES = ['neutral', 'primary', 'highlight', 'success', 'danger'] as const;
export type StatusTone = (typeof STATUS_TONES)[number];
