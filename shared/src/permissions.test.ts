import { describe, expect, it } from 'vitest';
import {
  canReadSalary,
  canReadTeamLeaveOrTasks,
  hasPermission,
  isSelfApprovalBlocked,
  passwordSchema,
} from './index.js';

describe('RBAC permission matrix (Section 5)', () => {
  it('restricts company settings, roles, audit log, and HR approvals to Admin only', () => {
    expect(hasPermission('admin', 'settings:manage')).toBe(true);
    expect(hasPermission('admin', 'roles:manage')).toBe(true);
    expect(hasPermission('admin', 'audit:read')).toBe(true);
    expect(hasPermission('admin', 'accounts:approve_hr')).toBe(true);
    expect(hasPermission('admin', 'payroll:approve_lock')).toBe(true);
    expect(hasPermission('admin', 'leave:set_policy')).toBe(true);

    expect(hasPermission('hr', 'settings:manage')).toBe(false);
    expect(hasPermission('hr', 'roles:manage')).toBe(false);
    expect(hasPermission('hr', 'audit:read')).toBe(false);
    expect(hasPermission('hr', 'accounts:approve_hr')).toBe(false);
    expect(hasPermission('hr', 'payroll:approve_lock')).toBe(false);
    expect(hasPermission('hr', 'leave:set_policy')).toBe(false);

    expect(hasPermission('employee', 'settings:manage')).toBe(false);
    expect(hasPermission('employee', 'audit:read')).toBe(false);
    expect(hasPermission('employee', 'accounts:approve_hr')).toBe(false);
    expect(hasPermission('employee', 'accounts:approve_employee')).toBe(false);
  });

  it('grants HR operational powers without Admin powers', () => {
    expect(hasPermission('hr', 'accounts:approve_employee')).toBe(true);
    expect(hasPermission('hr', 'employees:manage')).toBe(true);
    expect(hasPermission('hr', 'leave:approve')).toBe(true);
    expect(hasPermission('hr', 'payroll:prepare')).toBe(true);
    expect(hasPermission('hr', 'salary:edit')).toBe(true);
    expect(hasPermission('hr', 'org:edit')).toBe(true);
    expect(hasPermission('hr', 'org:manage')).toBe(false);
  });

  it('blocks self-approval regardless of role', () => {
    expect(isSelfApprovalBlocked('user-1', 'user-1')).toBe(true);
    expect(isSelfApprovalBlocked('user-1', 'user-2')).toBe(false);
  });

  it('allows reporting manager to view team leave/tasks, never salary', () => {
    expect(
      canReadTeamLeaveOrTasks({
        actorId: 'mgr-1',
        actorRole: 'employee',
        targetUserId: 'emp-2',
        targetReportingManagerId: 'mgr-1',
      }),
    ).toBe(true);

    expect(
      canReadTeamLeaveOrTasks({
        actorId: 'emp-3',
        actorRole: 'employee',
        targetUserId: 'emp-2',
        targetReportingManagerId: 'mgr-1',
      }),
    ).toBe(false);

    expect(
      canReadSalary({
        actorId: 'mgr-1',
        actorRole: 'employee',
        targetUserId: 'emp-2',
      }),
    ).toBe(false);

    expect(
      canReadSalary({
        actorId: 'mgr-1',
        actorRole: 'employee',
        targetUserId: 'mgr-1',
      }),
    ).toBe(true);
  });

  it('enforces strong password rules', () => {
    expect(passwordSchema.safeParse('short1A').success).toBe(false);
    expect(passwordSchema.safeParse('lowercaseonly123').success).toBe(false);
    expect(passwordSchema.safeParse('UPPERCASEONLY123').success).toBe(false);
    expect(passwordSchema.safeParse('NoDigitsHereAtAll').success).toBe(false);
    expect(passwordSchema.safeParse('PulseSecure2026').success).toBe(true);
  });
});
