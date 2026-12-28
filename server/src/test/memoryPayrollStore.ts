import { randomUUID } from 'node:crypto';
import type { PayrollSettingsInput, SalaryStructureInput } from '@office-pulse/shared';
import type {
  DocumentRecord,
  PayrollRunRecord,
  PayrollSettingsRecord,
  PayrollStore,
  PayslipRecord,
  SalaryStructureRecord,
} from '../services/payrollStore.js';

export class MemoryPayrollStore implements PayrollStore {
  public settings: PayrollSettingsRecord = {
    pfEmployeePercent: 0,
    pfEmployerPercent: 0,
    pfWageCap: 0,
    esiEmployeePercent: 0,
    esiGrossThreshold: 0,
    professionalTaxMonthly: 0,
    tdsDefaultPercent: 0,
    verifiedWithAccounts: false,
    notes: '',
    updatedAt: null,
  };
  public readonly salaries = new Map<string, SalaryStructureRecord>();
  public readonly runs = new Map<string, PayrollRunRecord>();
  public readonly payslips = new Map<string, PayslipRecord>();
  public readonly documents = new Map<string, DocumentRecord>();

  async getSettings() {
    return { ...this.settings };
  }
  async saveSettings(input: PayrollSettingsInput) {
    this.settings = { ...input, updatedAt: new Date() };
    return { ...this.settings };
  }

  async listSalaries() {
    return Array.from(this.salaries.values());
  }
  async findSalaryByEmployeeId(employeeId: string) {
    return this.salaries.get(employeeId) ?? null;
  }
  async upsertSalary(input: SalaryStructureInput) {
    const existing = this.salaries.get(input.employeeId);
    const rec: SalaryStructureRecord = {
      ...input,
      id: existing?.id ?? randomUUID(),
      updatedAt: new Date(),
    };
    this.salaries.set(input.employeeId, rec);
    return rec;
  }

  async listPayrollRuns() {
    return Array.from(this.runs.values()).sort((a, b) => b.year - a.year || b.month - a.month);
  }
  async findPayrollRunById(id: string) {
    return this.runs.get(id) ?? null;
  }
  async findPayrollRunByPeriod(year: number, month: number) {
    for (const r of this.runs.values()) {
      if (r.year === year && r.month === month) return r;
    }
    return null;
  }
  async upsertPayrollRun(
    year: number,
    month: number,
    data: Omit<PayrollRunRecord, 'id' | 'year' | 'month' | 'createdAt' | 'updatedAt'>,
  ) {
    const existing = await this.findPayrollRunByPeriod(year, month);
    const now = new Date();
    const rec: PayrollRunRecord = {
      ...data,
      id: existing?.id ?? randomUUID(),
      year,
      month,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.runs.set(rec.id, rec);
    return rec;
  }
  async updatePayrollRun(id: string, patch: Partial<PayrollRunRecord>) {
    const cur = this.runs.get(id);
    if (!cur) return null;
    const next = { ...cur, ...patch, id: cur.id, updatedAt: new Date() };
    this.runs.set(id, next);
    return next;
  }

  async replacePayslipsForRun(
    payrollRunId: string,
    slips: Array<Omit<PayslipRecord, 'id' | 'createdAt'>>,
  ) {
    for (const [k, v] of this.payslips.entries()) {
      if (v.payrollRunId === payrollRunId) this.payslips.delete(k);
    }
    const created: PayslipRecord[] = [];
    for (const s of slips) {
      const rec: PayslipRecord = { ...s, id: randomUUID(), createdAt: new Date() };
      this.payslips.set(rec.id, rec);
      created.push(rec);
    }
    return created;
  }
  async listPayslips(filter: { payrollRunId?: string; employeeId?: string }) {
    return Array.from(this.payslips.values()).filter((p) => {
      if (filter.payrollRunId && p.payrollRunId !== filter.payrollRunId) return false;
      if (filter.employeeId && p.employeeId !== filter.employeeId) return false;
      return true;
    });
  }
  async findPayslipById(id: string) {
    return this.payslips.get(id) ?? null;
  }

  async createDocument(input: Omit<DocumentRecord, 'id' | 'createdAt'>) {
    const rec: DocumentRecord = { ...input, id: randomUUID(), createdAt: new Date() };
    this.documents.set(rec.id, rec);
    return rec;
  }
  async findDocumentById(id: string) {
    return this.documents.get(id) ?? null;
  }
  async listDocuments(filter: {
    employeeId?: string;
    includeAllConfidential?: boolean;
    actorUserId?: string;
  }) {
    return Array.from(this.documents.values()).filter((d) => {
      if (filter.includeAllConfidential) {
        return filter.employeeId ? d.employeeId === filter.employeeId : true;
      }
      if (d.category === 'policy' && !d.isConfidential) return true;
      return Boolean(filter.actorUserId && d.userId === filter.actorUserId);
    });
  }
  async softDeleteDocument(id: string) {
    return this.documents.delete(id);
  }
}
