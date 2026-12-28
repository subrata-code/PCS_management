import type { Role } from './constants.js';

/**
 * Canonical permission keys derived directly from Section 5 of PROJECT_PROMPT.md.
 * "Reporting manager" is a relation between employees, NOT a fourth role.
 */
export const PERMISSIONS = [
  // Company settings, roles, audit log (Admin full; HR/Employee none)
  'settings:manage',
  'roles:manage',
  'audit:read',

  // Accounts & invites
  'accounts:approve_hr',
  'accounts:approve_employee',
  'invites:manage',

  // Employees
  'employees:read_all',
  'employees:read_directory',
  'employees:manage',

  // Departments & designations
  'org:read',
  'org:edit',
  'org:manage',

  // Attendance
  'attendance:read_all',
  'attendance:read_own',
  'attendance:correct',
  'attendance:request_correction',

  // Leave
  'leave:read_all',
  'leave:read_own',
  'leave:apply',
  'leave:cancel_own',
  'leave:approve',
  'leave:set_policy',

  // Payroll & salary structure (managers NEVER see team salary)
  'payroll:approve_lock',
  'payroll:prepare',
  'payroll:read_own',
  'salary:manage',
  'salary:edit',
  'salary:read_all',
  'salary:read_own',

  // Recruitment
  'recruitment:manage',
  'referrals:create',

  // Performance reviews
  'reviews:read_all',
  'reviews:manage_cycles',
  'reviews:self',

  // Assets
  'assets:manage',
  'assets:assign',
  'assets:read_own',
  'assets:report_issue',

  // Helpdesk
  'helpdesk:read_all',
  'helpdesk:handle',
  'helpdesk:own',

  // Announcements
  'announcements:create',
  'announcements:read',
  'announcements:acknowledge',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, ReadonlyArray<Permission>> = {
  admin: [
    'settings:manage',
    'roles:manage',
    'audit:read',
    'accounts:approve_hr',
    'accounts:approve_employee',
    'invites:manage',
    'employees:read_all',
    'employees:read_directory',
    'employees:manage',
    'org:read',
    'org:edit',
    'org:manage',
    'attendance:read_all',
    'attendance:read_own',
    'attendance:correct',
    'attendance:request_correction',
    'leave:read_all',
    'leave:read_own',
    'leave:apply',
    'leave:cancel_own',
    'leave:approve',
    'leave:set_policy',
    'payroll:approve_lock',
    'payroll:read_own',
    'salary:manage',
    'salary:read_all',
    'salary:read_own',
    'recruitment:manage',
    'referrals:create',
    'reviews:read_all',
    'reviews:manage_cycles',
    'reviews:self',
    'assets:manage',
    'assets:assign',
    'assets:read_own',
    'assets:report_issue',
    'helpdesk:read_all',
    'helpdesk:handle',
    'helpdesk:own',
    'announcements:create',
    'announcements:read',
    'announcements:acknowledge',
  ],
  hr: [
    'accounts:approve_employee',
    'invites:manage',
    'employees:read_all',
    'employees:read_directory',
    'employees:manage',
    'org:read',
    'org:edit',
    'attendance:read_all',
    'attendance:read_own',
    'attendance:correct',
    'attendance:request_correction',
    'leave:read_all',
    'leave:read_own',
    'leave:apply',
    'leave:cancel_own',
    'leave:approve',
    'payroll:prepare',
    'payroll:read_own',
    'salary:edit',
    'salary:read_all',
    'salary:read_own',
    'recruitment:manage',
    'referrals:create',
    'reviews:manage_cycles',
    'reviews:self',
    'assets:assign',
    'assets:read_own',
    'assets:report_issue',
    'helpdesk:handle',
    'helpdesk:own',
    'announcements:create',
    'announcements:read',
    'announcements:acknowledge',
  ],
  employee: [
    'employees:read_directory',
    'org:read',
    'attendance:read_own',
    'attendance:request_correction',
    'leave:read_own',
    'leave:apply',
    'leave:cancel_own',
    'payroll:read_own',
    'salary:read_own',
    'referrals:create',
    'reviews:self',
    'assets:read_own',
    'assets:report_issue',
    'helpdesk:own',
    'announcements:read',
    'announcements:acknowledge',
  ],
};

const ROLE_PERMISSION_SETS: Record<Role, ReadonlySet<Permission>> = {
  admin: new Set(ROLE_PERMISSIONS.admin),
  hr: new Set(ROLE_PERMISSIONS.hr),
  employee: new Set(ROLE_PERMISSIONS.employee),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSION_SETS[role].has(permission);
}

export function hasAllPermissions(role: Role, permissions: ReadonlyArray<Permission>): boolean {
  return permissions.every((permission) => hasPermission(role, permission));
}

export function hasAnyPermission(role: Role, permissions: ReadonlyArray<Permission>): boolean {
  return permissions.some((permission) => hasPermission(role, permission));
}

export type SelfApprovalProtectedAction =
  | 'leave_approval'
  | 'salary_change'
  | 'attendance_correction'
  | 'account_approval';

/**
 * Enforces Section 5 rule: Nobody approves their own leave, salary change,
 * attendance correction, or account request.
 */
export function isSelfApprovalBlocked(actorId: string, targetUserId: string): boolean {
  return actorId === targetUserId;
}

/**
 * Determines whether an actor may read a target user's salary record.
 * Reporting managers NEVER gain access to direct reports' salary.
 */
export function canReadSalary(params: {
  actorId: string;
  actorRole: Role;
  targetUserId: string;
}): boolean {
  if (params.actorId === params.targetUserId) {
    return hasPermission(params.actorRole, 'salary:read_own');
  }
  return hasPermission(params.actorRole, 'salary:read_all');
}

/**
 * Determines whether an actor may read a target user's leave or tasks.
 * Reporting managers may view their direct reports' leave and tasks.
 */
export function canReadTeamLeaveOrTasks(params: {
  actorId: string;
  actorRole: Role;
  targetUserId: string;
  targetReportingManagerId: string | null;
}): boolean {
  if (params.actorId === params.targetUserId) return true;
  if (hasPermission(params.actorRole, 'leave:read_all')) return true;
  return params.targetReportingManagerId === params.actorId;
}
