import {
  APP_TIMEZONE,
  type AttendanceStatus,
  type ShiftDto,
  type WorkMode,
} from '@office-pulse/shared';

export interface BreakSpan {
  startAt: Date;
  endAt: Date | null;
}

const DEFAULT_SHIFT = {
  startTime: '09:30',
  endTime: '18:30',
  graceMinutes: 15,
  halfDayMinutes: 240,
  fullDayMinutes: 480,
  overtimeThresholdMinutes: 540,
  weeklyOffDays: [0, 6],
};

export type ShiftRuleInput = Pick<
  ShiftDto,
  | 'startTime'
  | 'endTime'
  | 'graceMinutes'
  | 'halfDayMinutes'
  | 'fullDayMinutes'
  | 'overtimeThresholdMinutes'
  | 'weeklyOffDays'
>;

export function getEffectiveShift(shift: ShiftRuleInput | null | undefined): ShiftRuleInput {
  return shift ?? DEFAULT_SHIFT;
}

/**
 * Returns YYYY-MM-DD in IST for any UTC Date.
 */
export function toIstDateKey(utcDate: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(utcDate);
  const read = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '';
  return `${read('year')}-${read('month')}-${read('day')}`;
}

/**
 * Returns minutes since IST midnight (0..1439) for any UTC Date.
 */
export function getIstMinutesOfDay(utcDate: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(utcDate);
  const hRaw = Number.parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10);
  const h = hRaw === 24 ? 0 : hRaw;
  const m = Number.parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10);
  return h * 60 + m;
}

/**
 * Day of week (0=Sun..6=Sat) for an IST YYYY-MM-DD key.
 */
export function getDayOfWeekFromDateKey(dateKey: string): number {
  // Parse at UTC noon to avoid DST/timezone edge shifts.
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  return date.getUTCDay();
}

export function parseHhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr ?? '0', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  return h * 60 + m;
}

export function computeBreakMinutes(breaks: BreakSpan[], now: Date = new Date()): number {
  let totalMs = 0;
  for (const span of breaks) {
    const end = span.endAt ?? now;
    if (end.getTime() > span.startAt.getTime()) {
      totalMs += end.getTime() - span.startAt.getTime();
    }
  }
  return Math.floor(totalMs / 60_000);
}

export function evaluateAttendanceMetrics(params: {
  checkInAt: Date;
  checkOutAt: Date | null;
  breaks: BreakSpan[];
  workMode: WorkMode;
  shift: ShiftRuleInput | null | undefined;
  now?: Date;
}): {
  breakMinutes: number;
  totalWorkedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
} {
  const rule = getEffectiveShift(params.shift);
  const refEnd = params.checkOutAt ?? params.now ?? new Date();
  const breakMinutes = computeBreakMinutes(params.breaks, refEnd);
  const rawElapsedMinutes = Math.max(
    0,
    Math.floor((refEnd.getTime() - params.checkInAt.getTime()) / 60_000),
  );
  const totalWorkedMinutes = Math.max(0, rawElapsedMinutes - breakMinutes);

  const checkInMinutesIst = getIstMinutesOfDay(params.checkInAt);
  const shiftStartMinutes = parseHhmmToMinutes(rule.startTime);
  const lateMinutes = Math.max(0, checkInMinutesIst - (shiftStartMinutes + rule.graceMinutes));
  const overtimeMinutes = Math.max(0, totalWorkedMinutes - rule.overtimeThresholdMinutes);

  let status: AttendanceStatus;
  if (params.checkOutAt && totalWorkedMinutes < rule.halfDayMinutes) {
    status = 'half_day';
  } else if (lateMinutes > 0) {
    status = 'late';
  } else {
    status = params.workMode === 'remote' ? 'remote' : 'present';
  }

  return { breakMinutes, totalWorkedMinutes, lateMinutes, overtimeMinutes, status };
}

/**
 * Enumerates YYYY-MM-DD keys between start and end inclusive (max 90 days guard).
 */
export function expandDateKeyRange(startDateKey: string, endDateKey: string): string[] {
  const start = new Date(`${startDateKey}T12:00:00.000Z`);
  const end = new Date(`${endDateKey}T12:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error('Invalid date range');
  }
  if (end.getTime() < start.getTime()) {
    throw new Error('End date cannot be before start date');
  }
  const keys: string[] = [];
  const cursor = new Date(start.getTime());
  while (cursor.getTime() <= end.getTime()) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (keys.length > 90) {
      throw new Error('Leave request range cannot exceed 90 calendar days');
    }
  }
  return keys;
}

/**
 * Computes billable leave day keys excluding holidays and shift weekly offs.
 */
export function calculateLeaveDayKeys(params: {
  startDateKey: string;
  endDateKey: string;
  halfDay: boolean;
  weeklyOffDays: number[];
  holidayDateKeys: ReadonlySet<string>;
}): { dayKeys: string[]; daysCount: number } {
  const all = expandDateKeyRange(params.startDateKey, params.endDateKey);
  if (params.halfDay && all.length > 1) {
    throw new Error('Half-day leave must be for a single date');
  }
  const offSet = new Set(params.weeklyOffDays);
  const dayKeys = all.filter((key) => {
    if (params.holidayDateKeys.has(key)) return false;
    if (offSet.has(getDayOfWeekFromDateKey(key))) return false;
    return true;
  });
  const daysCount = params.halfDay ? (dayKeys.length === 1 ? 0.5 : 0) : dayKeys.length;
  return { dayKeys, daysCount };
}

export function hasDateKeyOverlap(a: string[], b: string[]): boolean {
  const setA = new Set(a);
  return b.some((key) => setA.has(key));
}
