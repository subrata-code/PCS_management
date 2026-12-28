import type { Role } from './constants.js';
import type { AttendanceStatus, LeaveBalanceDto, LeaveRequestStatus } from './attendance.js';

export interface FloorPersonDto {
  id: string;
  employeeCode: string;
  fullName: string;
  designationName: string | null;
  attendanceStatus: 'present' | 'late' | 'remote' | 'leave' | 'half_day' | 'absent' | 'unmarked';
}

export interface FloorRoomDto {
  id: string;
  name: string;
  code: string;
  headcount: number;
  presentCount: number;
  lateCount: number;
  remoteCount: number;
  leaveCount: number;
  members: FloorPersonDto[];
}

export interface ControlRoomDashboardDto {
  dateKey: string;
  kpis: {
    headcount: number;
    attendanceTodayCount: number;
    attendanceRatePercent: number;
    presentToday: number;
    lateToday: number;
    remoteToday: number;
    onLeaveToday: number;
    pendingAccountRequests: number;
    pendingLeaveRequests: number;
    pendingCorrections: number;
    pendingApprovalsTotal: number;
    offboardedCount: number;
    attritionPercent: number;
  };
  rooms: FloorRoomDto[];
  headcountTrend: Array<{ month: string; headcount: number }>;
  departmentSplit: Array<{ name: string; count: number }>;
  leavePattern: Array<{ name: string; days: number; count: number }>;
}

export interface PeopleDeskPersonChipDto {
  id: string;
  employeeCode: string;
  fullName: string;
  departmentName: string | null;
  detail: string;
}

export interface PeopleDeskDashboardDto {
  dateKey: string;
  todayStrip: {
    absenteesCount: number;
    lateArrivalsCount: number;
    pendingRequestsCount: number;
    birthdaysCount: number;
    anniversariesCount: number;
    probationEndingCount: number;
  };
  absentees: PeopleDeskPersonChipDto[];
  lateArrivals: PeopleDeskPersonChipDto[];
  birthdays: PeopleDeskPersonChipDto[];
  anniversaries: PeopleDeskPersonChipDto[];
  probationEnding: PeopleDeskPersonChipDto[];
  upcomingLeaves: Array<{
    id: string;
    employeeName: string;
    departmentName: string | null;
    leaveTypeCode: string;
    startDateKey: string;
    endDateKey: string;
    daysCount: number;
    status: LeaveRequestStatus | string;
  }>;
  rooms: FloorRoomDto[];
}

export interface OrgNodeDto {
  id: string;
  employeeCode: string;
  fullName: string;
  departmentName: string | null;
  designationName: string | null;
  reportingManagerId: string | null;
}

export interface MyDeskDashboardDto {
  dateKey: string;
  hasProfile: boolean;
  role: Role;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    departmentName: string | null;
    designationName: string | null;
    locationName: string | null;
    reportingManagerName: string | null;
    joinedOn: string;
    probationEndsOn: string | null;
    status: string;
  } | null;
  todayAttendance: {
    status: AttendanceStatus | string;
    checkInAt: string | null;
    checkOutAt: string | null;
    totalWorkedMinutes: number;
    isOnBreak: boolean;
  } | null;
  leaveBalances: LeaveBalanceDto[];
  journey: Array<{
    id: string;
    dateKey: string;
    title: string;
    detail: string;
  }>;
  upcomingHolidays: Array<{
    id: string;
    name: string;
    dateKey: string;
    optional: boolean;
  }>;
  orgTree: OrgNodeDto[];
}
