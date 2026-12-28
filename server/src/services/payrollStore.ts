import type {
  DocumentCategory,
  PayrollSettingsInput,
  PayrollStatus,
  SalaryStructureInput,
} from '@office-pulse/shared';

export interface PayrollSettingsRecord extends PayrollSettingsInput {
  updatedAt: Date | null;
}

export interface SalaryStructureRecord extends SalaryStructureInput {
  id: string;
  updatedAt: Date;
}

export interface PayrollRunRecord {
  id: string;
  year: number;
  month: number;
  status: PayrollStatus;
  statutorySnapshot: PayrollSettingsInput;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  employeeCount: number;
  preparedBy: string | null;
  reviewedBy: string | null;
  approvedBy: string | null;
  lockedBy: string | null;
  lockedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PayslipRecord {
  id: string;
  payrollRunId: string;
  employeeId: string;
  userId: string | null;
  year: number;
  month: number;
  earnings: {
    basic: number;
    hra: number;
    specialAllowance: number;
    otherAllowance: number;
    bonus: number;
  };
  deductions: {
    pfEmployee: number;
    esiEmployee: number;
    professionalTax: number;
    tds: number;
    lopDeduction: number;
  };
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  totalDaysInMonth: number;
  lopDays: number;
  paidDays: number;
  disclaimer: string;
  createdAt: Date;
}

export interface DocumentRecord {
  id: string;
  employeeId: string | null;
  userId: string | null;
  category: DocumentCategory;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  isConfidential: boolean;
  uploadedBy: string | null;
  createdAt: Date;
}

export interface PayrollStore {
  getSettings(): Promise<PayrollSettingsRecord>;
  saveSettings(input: PayrollSettingsInput, actorId: string): Promise<PayrollSettingsRecord>;

  listSalaries(): Promise<SalaryStructureRecord[]>;
  findSalaryByEmployeeId(employeeId: string): Promise<SalaryStructureRecord | null>;
  upsertSalary(input: SalaryStructureInput, actorId: string): Promise<SalaryStructureRecord>;

  listPayrollRuns(): Promise<PayrollRunRecord[]>;
  findPayrollRunById(id: string): Promise<PayrollRunRecord | null>;
  findPayrollRunByPeriod(year: number, month: number): Promise<PayrollRunRecord | null>;
  upsertPayrollRun(
    year: number,
    month: number,
    data: Omit<PayrollRunRecord, 'id' | 'year' | 'month' | 'createdAt' | 'updatedAt'>,
  ): Promise<PayrollRunRecord>;
  updatePayrollRun(id: string, patch: Partial<PayrollRunRecord>): Promise<PayrollRunRecord | null>;

  replacePayslipsForRun(
    payrollRunId: string,
    slips: Array<Omit<PayslipRecord, 'id' | 'createdAt'>>,
  ): Promise<PayslipRecord[]>;
  listPayslips(filter: { payrollRunId?: string; employeeId?: string }): Promise<PayslipRecord[]>;
  findPayslipById(id: string): Promise<PayslipRecord | null>;

  createDocument(input: Omit<DocumentRecord, 'id' | 'createdAt'>): Promise<DocumentRecord>;
  findDocumentById(id: string): Promise<DocumentRecord | null>;
  listDocuments(filter: { employeeId?: string; includeAllConfidential?: boolean; actorUserId?: string }): Promise<DocumentRecord[]>;
  softDeleteDocument(id: string): Promise<boolean>;
}
