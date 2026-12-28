import { describe, expect, it } from 'vitest';
import {
  formatDateIst,
  formatDateTimeIst,
  formatInr,
  formatTimeIst,
  getGreetingIst,
  paginationQuerySchema,
} from './index.js';

describe('shared format helpers (IST & INR)', () => {
  it('converts UTC timestamps to DD MMM YYYY in IST across midnight boundary', () => {
    // 2026-12-27T20:00:00Z is 2026-12-28 01:30:00 IST
    expect(formatDateIst('2026-12-27T20:00:00.000Z')).toBe('28 Dec 2026');
    expect(formatTimeIst('2026-12-27T20:00:00.000Z')).toBe('01:30 IST');
    expect(formatTimeIst('2026-12-27T20:00:15.000Z', true)).toBe('01:30:15 IST');
    expect(formatDateTimeIst('2026-12-27T20:00:00.000Z')).toBe('28 Dec 2026, 01:30 IST');
  });

  it('computes greeting based on IST hour', () => {
    expect(getGreetingIst('2026-12-28T03:00:00.000Z')).toBe('Good morning'); // 08:30 IST
    expect(getGreetingIst('2026-12-28T09:00:00.000Z')).toBe('Good afternoon'); // 14:30 IST
    expect(getGreetingIst('2026-12-28T13:30:00.000Z')).toBe('Good evening'); // 19:00 IST
    expect(getGreetingIst('2026-12-28T17:30:00.000Z')).toBe('Good night'); // 23:00 IST
  });

  it('throws on invalid dates', () => {
    expect(() => formatDateIst('not-a-date')).toThrow(RangeError);
  });

  it('formats INR using Indian numbering separators', () => {
    expect(formatInr(1250000)).toBe('₹12,50,000');
    expect(formatInr(42500.5, true)).toBe('₹42,500.50');
  });

  it('validates pagination query defaults and bounds', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationQuerySchema.parse({ page: '3', limit: '50', search: '  ananya ' })).toEqual({
      page: 3,
      limit: 50,
      search: 'ananya',
    });
    expect(paginationQuerySchema.safeParse({ limit: 500 }).success).toBe(false);
  });
});
