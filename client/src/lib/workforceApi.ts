import type {
  AttendanceCorrectionDto,
  AttendanceDto,
  LeaveBalanceDto,
  LeaveRequestDto,
  WorkMode,
} from '@office-pulse/shared';
import { apiRequest } from './api';

export interface TodayAttendanceResponse {
  dateKey: string;
  serverTimeUtc: string;
  hasProfile: boolean;
  record: AttendanceDto | null;
}

export const attendanceApi = {
  today() {
    return apiRequest<TodayAttendanceResponse>('/attendance/today');
  },
  checkIn(workMode: WorkMode, notes = '') {
    return apiRequest<{ record: AttendanceDto }>('/attendance/check-in', {
      method: 'POST',
      body: { workMode, notes },
    }).then((r) => r.record);
  },
  startBreak() {
    return apiRequest<{ record: AttendanceDto }>('/attendance/break/start', {
      method: 'POST',
    }).then((r) => r.record);
  },
  endBreak() {
    return apiRequest<{ record: AttendanceDto }>('/attendance/break/end', {
      method: 'POST',
    }).then((r) => r.record);
  },
  checkOut(notes = '') {
    return apiRequest<{ record: AttendanceDto }>('/attendance/check-out', {
      method: 'POST',
      body: { notes },
    }).then((r) => r.record);
  },
  history(employeeId?: string) {
    const qs = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : '';
    return apiRequest<{ items: AttendanceDto[] }>(`/attendance/history${qs}`).then((r) => r.items);
  },
  listCorrections(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<{ items: AttendanceCorrectionDto[] }>(
      `/attendance/corrections${qs}`,
    ).then((r) => r.items);
  },
  requestCorrection(input: {
    dateKey: string;
    requestedCheckInIso?: string | null;
    requestedCheckOutIso?: string | null;
    requestedWorkMode: WorkMode;
    reason: string;
  }) {
    return apiRequest<{ correction: AttendanceCorrectionDto }>('/attendance/corrections', {
      method: 'POST',
      body: input,
    }).then((r) => r.correction);
  },
  decideCorrection(id: string, decision: 'approve' | 'reject', reviewNote = '') {
    return apiRequest<{ correction: AttendanceCorrectionDto }>(
      `/attendance/corrections/${id}/decision`,
      { method: 'POST', body: { decision, reviewNote } },
    ).then((r) => r.correction);
  },
};

export const leaveApi = {
  balances(employeeId?: string) {
    const qs = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : '';
    return apiRequest<{ year: number; items: LeaveBalanceDto[]; hasProfile: boolean }>(
      `/leave/balances${qs}`,
    );
  },
  listRequests(params: { status?: string; employeeId?: string } = {}) {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    if (params.employeeId) q.set('employeeId', params.employeeId);
    const qs = q.toString();
    return apiRequest<{ items: LeaveRequestDto[] }>(`/leave/requests${qs ? `?${qs}` : ''}`).then(
      (r) => r.items,
    );
  },
  apply(input: {
    leaveTypeId: string;
    startDateKey: string;
    endDateKey: string;
    halfDay: boolean;
    reason: string;
  }) {
    return apiRequest<{ request: LeaveRequestDto }>('/leave/requests', {
      method: 'POST',
      body: input,
    }).then((r) => r.request);
  },
  cancel(id: string) {
    return apiRequest<{ request: LeaveRequestDto }>(`/leave/requests/${id}/cancel`, {
      method: 'POST',
    }).then((r) => r.request);
  },
  decide(id: string, decision: 'approve' | 'reject', reviewNote = '') {
    return apiRequest<{ request: LeaveRequestDto }>(`/leave/requests/${id}/decision`, {
      method: 'POST',
      body: { decision, reviewNote },
    }).then((r) => r.request);
  },
};
