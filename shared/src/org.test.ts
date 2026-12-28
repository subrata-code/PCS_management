import { describe, expect, it } from 'vitest';
import {
  csvEmployeeRowSchema,
  employeeCreateSchema,
  shiftSchema,
} from './index.js';

describe('org and employee shared schemas', () => {
  it('validates employee codes, PAN, Aadhaar, and IFSC formats', () => {
    const valid = employeeCreateSchema.safeParse({
      employeeCode: 'op-1001',
      fullName: 'Ananya Nair',
      workEmail: 'ANANYA@company.in',
      joinedOn: '2026-01-15',
      panNumber: 'abcde1234f',
      aadhaarNumber: '1234 5678 9012',
      bankAccountNumber: '123456789012',
      bankIfsc: 'hdfc0001234',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.employeeCode).toBe('OP-1001');
      expect(valid.data.workEmail).toBe('ananya@company.in');
      expect(valid.data.panNumber).toBe('ABCDE1234F');
    }

    expect(
      employeeCreateSchema.safeParse({
        employeeCode: 'BAD',
        fullName: 'Test',
        workEmail: 'test@company.in',
        joinedOn: '2026-01-15',
      }).success,
    ).toBe(false);
  });

  it('validates shift HH:mm times and CSV import rows', () => {
    expect(
      shiftSchema.safeParse({
        name: 'General IST',
        code: 'GEN',
        startTime: '09:30',
        endTime: '18:30',
      }).success,
    ).toBe(true);

    expect(
      shiftSchema.safeParse({
        name: 'Bad',
        code: 'BAD',
        startTime: '25:00',
        endTime: '18:30',
      }).success,
    ).toBe(false);

    expect(
      csvEmployeeRowSchema.safeParse({
        employeeCode: 'OP-1042',
        fullName: 'Rohan Rao',
        workEmail: 'rohan@company.in',
        joinedOn: '2026-02-01',
      }).success,
    ).toBe(true);
  });
});
