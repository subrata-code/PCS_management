import { describe, expect, it } from 'vitest';
import {
  calculateLeaveDayKeys,
  evaluateAttendanceMetrics,
  hasDateKeyOverlap,
  toIstDateKey,
} from './attendanceLeaveRules.js';

describe('attendance & leave business rules (IST + shift-driven)', () => {
  const generalShift = {
    startTime: '09:30',
    endTime: '18:30',
    graceMinutes: 15,
    halfDayMinutes: 240,
    fullDayMinutes: 480,
    overtimeThresholdMinutes: 540,
    weeklyOffDays: [0, 6],
  };

  it('converts UTC timestamps across midnight accurately to IST date keys', () => {
    // 2026-12-27T20:00:00Z = 2026-12-28 01:30 IST
    expect(toIstDateKey(new Date('2026-12-27T20:00:00.000Z'))).toBe('2026-12-28');
  });

  it('calculates on-time, late, half-day, break subtraction, and overtime from shift settings', () => {
    // 09:40 IST (within 15m grace of 09:30) -> on time; 10h span - 30m break = 570m worked -> 30m OT
    const onTime = evaluateAttendanceMetrics({
      checkInAt: new Date('2026-12-28T04:10:00.000Z'), // 09:40 IST
      checkOutAt: new Date('2026-12-28T14:10:00.000Z'), // 19:40 IST
      breaks: [
        {
          startAt: new Date('2026-12-28T07:30:00.000Z'),
          endAt: new Date('2026-12-28T08:00:00.000Z'),
        },
      ],
      workMode: 'office',
      shift: generalShift,
    });
    expect(onTime.status).toBe('present');
    expect(onTime.lateMinutes).toBe(0);
    expect(onTime.breakMinutes).toBe(30);
    expect(onTime.totalWorkedMinutes).toBe(570);
    expect(onTime.overtimeMinutes).toBe(30);

    // 10:05 IST -> 20m past grace cutoff (09:45) -> late!
    const late = evaluateAttendanceMetrics({
      checkInAt: new Date('2026-12-28T04:35:00.000Z'), // 10:05 IST
      checkOutAt: new Date('2026-12-28T13:05:00.000Z'), // 18:35 IST (8.5h = 510m)
      breaks: [],
      workMode: 'office',
      shift: generalShift,
    });
    expect(late.status).toBe('late');
    expect(late.lateMinutes).toBe(20);

    // Only 3h worked on checkout -> half_day!
    const half = evaluateAttendanceMetrics({
      checkInAt: new Date('2026-12-28T04:00:00.000Z'),
      checkOutAt: new Date('2026-12-28T07:00:00.000Z'),
      breaks: [],
      workMode: 'office',
      shift: generalShift,
    });
    expect(half.status).toBe('half_day');
    expect(half.totalWorkedMinutes).toBe(180);
  });

  it('excludes holidays and weekly offs from leave calculation and supports half-day', () => {
    // 2026-01-23 (Fri) .. 2026-01-27 (Tue): Sat 24, Sun 25 off; Mon 26 Republic Day holiday -> 2 days!
    const res = calculateLeaveDayKeys({
      startDateKey: '2026-01-23',
      endDateKey: '2026-01-27',
      halfDay: false,
      weeklyOffDays: [0, 6],
      holidayDateKeys: new Set(['2026-01-26']),
    });
    expect(res.dayKeys).toEqual(['2026-01-23', '2026-01-27']);
    expect(res.daysCount).toBe(2);

    const half = calculateLeaveDayKeys({
      startDateKey: '2026-01-27',
      endDateKey: '2026-01-27',
      halfDay: true,
      weeklyOffDays: [0, 6],
      holidayDateKeys: new Set(),
    });
    expect(half.daysCount).toBe(0.5);

    expect(() =>
      calculateLeaveDayKeys({
        startDateKey: '2026-01-27',
        endDateKey: '2026-01-28',
        halfDay: true,
        weeklyOffDays: [0, 6],
        holidayDateKeys: new Set(),
      }),
    ).toThrow();
  });

  it('detects overlapping leave date keys', () => {
    expect(hasDateKeyOverlap(['2026-03-01', '2026-03-02'], ['2026-03-02', '2026-03-03'])).toBe(true);
    expect(hasDateKeyOverlap(['2026-03-01'], ['2026-03-05'])).toBe(false);
  });
});
