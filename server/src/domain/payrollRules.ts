import type { PayrollSettingsInput, SalaryStructureInput } from '@office-pulse/shared';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function formatPayrollMonthLabel(year: number, month: number): string {
  return `${MONTHS[Math.min(Math.max(month - 1, 0), 11)]} ${year}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function roundInr(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes a monthly payslip strictly from configurable statutory settings.
 * Zero hardcoded PF/ESI/PT/TDS rates — defaults to 0 until configured and verified
 * with the accounts team.
 */
export function computePayslipNumbers(params: {
  structure: Pick<
    SalaryStructureInput,
    | 'monthlyBasic'
    | 'hra'
    | 'specialAllowance'
    | 'otherAllowance'
    | 'bonus'
    | 'tdsMonthlyOverride'
  >;
  settings: PayrollSettingsInput;
  year: number;
  month: number;
  lopDays: number;
}) {
  const totalDaysInMonth = getDaysInMonth(params.year, params.month);
  const clampedLop = Math.max(0, Math.min(params.lopDays, totalDaysInMonth));
  const paidDays = Math.max(0, totalDaysInMonth - clampedLop);

  const earnings = {
    basic: roundInr(params.structure.monthlyBasic),
    hra: roundInr(params.structure.hra),
    specialAllowance: roundInr(params.structure.specialAllowance),
    otherAllowance: roundInr(params.structure.otherAllowance),
    bonus: roundInr(params.structure.bonus),
  };

  const grossEarnings = roundInr(
    earnings.basic +
      earnings.hra +
      earnings.specialAllowance +
      earnings.otherAllowance +
      earnings.bonus,
  );

  const lopDeduction =
    clampedLop > 0 && totalDaysInMonth > 0
      ? roundInr((grossEarnings / totalDaysInMonth) * clampedLop)
      : 0;

  const pfBase =
    params.settings.pfWageCap > 0
      ? Math.min(earnings.basic, params.settings.pfWageCap)
      : earnings.basic;
  const pfEmployee = roundInr((pfBase * params.settings.pfEmployeePercent) / 100);

  const esiEligible =
    params.settings.esiGrossThreshold > 0 && grossEarnings <= params.settings.esiGrossThreshold;
  const esiEmployee = esiEligible
    ? roundInr((grossEarnings * params.settings.esiEmployeePercent) / 100)
    : 0;

  const professionalTax = grossEarnings > 0 ? roundInr(params.settings.professionalTaxMonthly) : 0;

  const tds =
    params.structure.tdsMonthlyOverride !== null && params.structure.tdsMonthlyOverride !== undefined
      ? roundInr(params.structure.tdsMonthlyOverride)
      : roundInr((grossEarnings * params.settings.tdsDefaultPercent) / 100);

  const deductions = {
    pfEmployee,
    esiEmployee,
    professionalTax,
    tds,
    lopDeduction,
  };

  const totalDeductions = roundInr(pfEmployee + esiEmployee + professionalTax + tds + lopDeduction);
  const netPay = Math.max(0, roundInr(grossEarnings - totalDeductions));

  return {
    totalDaysInMonth,
    lopDays: clampedLop,
    paidDays,
    earnings,
    deductions,
    grossEarnings,
    totalDeductions,
    netPay,
  };
}
