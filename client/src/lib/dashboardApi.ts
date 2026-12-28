import type {
  AuditLogDto,
  AuthUserDto,
  ControlRoomDashboardDto,
  InviteSummaryDto,
  MyDeskDashboardDto,
  PeopleDeskDashboardDto,
} from '@office-pulse/shared';
import { apiRequest } from './api';

export const dashboardApi = {
  controlRoom() {
    return apiRequest<ControlRoomDashboardDto>('/dashboard/control-room');
  },
  peopleDesk() {
    return apiRequest<PeopleDeskDashboardDto>('/dashboard/people-desk');
  },
  myDesk() {
    return apiRequest<MyDeskDashboardDto>('/dashboard/my-desk');
  },
  pendingUsers() {
    return apiRequest<{ users: AuthUserDto[] }>('/users/pending').then((r) => r.users);
  },
  decideUser(id: string, decision: 'approve' | 'reject', note = '') {
    return apiRequest<{ user: AuthUserDto }>(`/users/${id}/decision`, {
      method: 'POST',
      body: { decision, note },
    }).then((r) => r.user);
  },
  invites() {
    return apiRequest<{ invites: InviteSummaryDto[] }>('/invites').then((r) => r.invites);
  },
  createInvite(input: { email?: string; department?: string; maxUses: number; expiresInDays: number }) {
    return apiRequest<{ code: string; invite: InviteSummaryDto }>('/invites', {
      method: 'POST',
      body: input,
    });
  },
  auditLogs(limit = 50) {
    return apiRequest<{ logs: AuditLogDto[] }>(`/audit-logs?limit=${limit}`).then((r) => r.logs);
  },
};
