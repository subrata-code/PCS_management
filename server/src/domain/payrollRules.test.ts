import { describe, expect, it } from 'vitest';
import { computePayslipNumbers } from './payrollRules.js';

describe('payroll calculation rules (configurable statutory rates)', () => {
  it('defaults all statutory deductions to zero when rates are unconfigured', () => {
    const res = computePayslipNumbers({
      structure: {
        monthlyBasic: 50_000,
        hra: 20_000,
        specialAllowance: 10_000,
        otherAllowance: 0,
        bonus: 0,
        tdsMonthlyOverride: null,
      },
      settings: {
        pfEmployeePercent: 0,
        pfEmployerPercent: 0,
        pfWageCap: 0,
        esiEmployeePercent: 0,
        esiGrossThreshold: 0,
        professionalTaxMonthly: 0,
        tdsDefaultPercent: 0,
        verifiedWithAccounts: false,
        notes: '',
      },
      year: 2026,
      month: 2,
      lopDays: 0,
    });
    expect(res.totalDaysInMonth).toBe(28);
    expect(res.grossEarnings).toBe(80_000);
    expect(res.totalDeductions).toBe(0);
    expect(res.netPay).toBe(80_000);
  });

  it('applies configured PF cap, ESI threshold, PT, TDS override, and LOP proration accurately', () => {
    const res = computePayslipNumbers({
      structure: {
        monthlyBasic: 20_000,
        hra: 6_000,
        specialAllowance: 4_000,
        otherAllowance: 0,
        bonus: 0,
        tdsMonthlyOverride: 1_000,
      },
      settings: {
        pfEmployeePercent: 12,
        pfEmployerPercent: 12,
        pfWageCap: 15_000,
        esiEmployeePercent: 0.75,
        esiGrossThreshold: 21_000, // 30,000 gross > 21,000 -> ESI not applied
        professionalTaxMonthly: 200,
        tdsDefaultPercent: 10,
        verifiedWithAccounts: true,
        notes: 'Accounts verified',
      },
      year: 2026,
      month: 1, // 31 days
      lopDays: 1,
    });
    expect(res.grossEarnings).toBe(30_000);
    expect(res.deductions.pfEmployee).toBe(1_800); // 12% of capped 15,000
    expect(res.deductions.esiEmployee).toBe(0);
    expect(res.deductions.professionalTax).toBe(200);
    expect(res.deductions.tds).toBe(1_000); // override wins over 10%
    expect(res.deductions.lopDeduction).toBeCloseTo(30_000 / 31, 2);
    expect(res.paidDays).toBe(30);
    expect(res.netPay).toBeCloseTo(30_000 - (1_800 + 200 + 1_000 + 30_000 / 31), 2);
  });
});
