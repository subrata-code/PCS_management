import {
  hasPermission,
  type Role,
} from '@office-pulse/shared';

export interface QueryActor {
  id: string;
  role: Role;
}

/**
 * Database-level query scope builders ensuring permissions are enforced
 * inside Mongoose queries (never relying on UI or route checks alone).
 */
export function buildUserReadScope(actor: QueryActor): Record<string, unknown> {
  if (hasPermission(actor.role, 'employees:read_all')) {
    return { isDeleted: false };
  }
  return {
    isDeleted: false,
    $or: [{ _id: actor.id }, { status: 'active' }],
  };
}

export function buildLeaveOrTaskReadScope(actor: QueryActor): Record<string, unknown> {
  if (hasPermission(actor.role, 'leave:read_all')) {
    return { isDeleted: false };
  }
  // Reporting manager sees own records + direct reports' leave/tasks.
  return {
    isDeleted: false,
    $or: [{ userId: actor.id }, { reportingManagerId: actor.id }],
  };
}

export function buildSalaryReadScope(actor: QueryActor): Record<string, unknown> {
  if (hasPermission(actor.role, 'salary:read_all')) {
    return { isDeleted: false };
  }
  // Reporting managers NEVER see direct reports' salary.
  return {
    isDeleted: false,
    userId: actor.id,
  };
}

export function buildAuditReadScope(actor: QueryActor): Record<string, unknown> | null {
  if (!hasPermission(actor.role, 'audit:read')) {
    return null;
  }
  return { isDeleted: false };
}

export function projectUserForDirectory<
  T extends {
    id: string;
    name: string;
    email: string;
    role: Role;
    department: string | null;
    reportingManagerId: string | null;
    status: string;
  },
>(user: T, actor: QueryActor) {
  const base = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    reportingManagerId: user.reportingManagerId,
  };
  if (hasPermission(actor.role, 'employees:read_all') || user.id === actor.id) {
    return { ...base, status: user.status };
  }
  return base;
}
