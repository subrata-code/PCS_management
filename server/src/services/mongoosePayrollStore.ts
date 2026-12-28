import mongoose from 'mongoose';
import type { PayrollSettingsInput, SalaryStructureInput } from '@office-pulse/shared';
import {
  DocumentModel,
  PayrollRunModel,
  PayrollSettingsModel,
  PayslipModel,
  SalaryStructureModel,
  type DocumentDoc,
  type PayrollRunDoc,
  type PayslipDoc,
  type SalaryStructureDoc,
} from '../models/PayrollModels.js';
import type {
  DocumentRecord,
  PayrollRunRecord,
  PayrollSettingsRecord,
  PayrollStore,
  PayslipRecord,
  SalaryStructureRecord,
} from './payrollStore.js';

function oid(id: string | null | undefined): mongoose.Types.ObjectId | null {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return new mongoose.Types.ObjectId(id);
}

const DEFAULT_SETTINGS: PayrollSettingsInput = {
  pfEmployeePercent: 0,
  pfEmployerPercent: 0,
  pfWageCap: 0,
  esiEmployeePercent: 0,
  esiGrossThreshold: 0,
  professionalTaxMonthly: 0,
  tdsDefaultPercent: 0,
  verifiedWithAccounts: false,
  notes: '',
};

const toSalary = (d: SalaryStructureDoc): SalaryStructureRecord => ({
  id: d._id.toString(),
  employeeId: d.employeeId.toString(),
  effectiveFrom: d.effectiveFrom,
  monthlyBasic: d.monthlyBasic,
  hra: d.hra,
  specialAllowance: d.specialAllowance,
  otherAllowance: d.otherAllowance,
  bonus: d.bonus,
  tdsMonthlyOverride: d.tdsMonthlyOverride ?? null,
  updatedAt: d.updatedAt,
});

const toRun = (d: PayrollRunDoc): PayrollRunRecord => ({
  id: d._id.toString(),
  year: d.year,
  month: d.month,
  status: d.status,
  statutorySnapshot: d.statutorySnapshot,
  totalGross: d.totalGross,
  totalDeductions: d.totalDeductions,
  totalNet: d.totalNet,
  employeeCount: d.employeeCount,
  preparedBy: d.preparedBy ? d.preparedBy.toString() : null,
  reviewedBy: d.reviewedBy ? d.reviewedBy.toString() : null,
  approvedBy: d.approvedBy ? d.approvedBy.toString() : null,
  lockedBy: d.lockedBy ? d.lockedBy.toString() : null,
  lockedAt: d.lockedAt ?? null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toPayslip = (d: PayslipDoc): PayslipRecord => ({
  id: d._id.toString(),
  payrollRunId: d.payrollRunId.toString(),
  employeeId: d.employeeId.toString(),
  userId: d.userId ? d.userId.toString() : null,
  year: d.year,
  month: d.month,
  earnings: d.earnings,
  deductions: d.deductions,
  grossEarnings: d.grossEarnings,
  totalDeductions: d.totalDeductions,
  netPay: d.netPay,
  totalDaysInMonth: d.totalDaysInMonth,
  lopDays: d.lopDays,
  paidDays: d.paidDays,
  disclaimer: d.disclaimer,
  createdAt: d.createdAt,
});

const toDoc = (d: DocumentDoc): DocumentRecord => ({
  id: d._id.toString(),
  employeeId: d.employeeId ? d.employeeId.toString() : null,
  userId: d.userId ? d.userId.toString() : null,
  category: d.category,
  title: d.title,
  fileName: d.fileName,
  mimeType: d.mimeType,
  sizeBytes: d.sizeBytes,
  storageKey: d.storageKey,
  isConfidential: Boolean(d.isConfidential),
  uploadedBy: d.uploadedBy ? d.uploadedBy.toString() : null,
  createdAt: d.createdAt,
});

export class MongoosePayrollStore implements PayrollStore {
  async getSettings(): Promise<PayrollSettingsRecord> {
    const doc = await PayrollSettingsModel.findOne({ key: 'default', isDeleted: false });
    if (!doc) return { ...DEFAULT_SETTINGS, updatedAt: null };
    return {
      pfEmployeePercent: doc.pfEmployeePercent,
      pfEmployerPercent: doc.pfEmployerPercent,
      pfWageCap: doc.pfWageCap,
      esiEmployeePercent: doc.esiEmployeePercent,
      esiGrossThreshold: doc.esiGrossThreshold,
      professionalTaxMonthly: doc.professionalTaxMonthly,
      tdsDefaultPercent: doc.tdsDefaultPercent,
      verifiedWithAccounts: Boolean(doc.verifiedWithAccounts),
      notes: doc.notes ?? '',
      updatedAt: doc.updatedAt,
    };
  }

  async saveSettings(input: PayrollSettingsInput, actorId: string): Promise<PayrollSettingsRecord> {
    const doc = await PayrollSettingsModel.findOneAndUpdate(
      { key: 'default' },
      { $set: { ...input, key: 'default', isDeleted: false, createdBy: oid(actorId) } },
      { upsert: true, new: true },
    );
    return { ...input, updatedAt: doc.updatedAt };
  }

  async listSalaries() {
    const docs = await SalaryStructureModel.find({ isDeleted: false });
    return docs.map(toSalary);
  }

  async findSalaryByEmployeeId(employeeId: string) {
    if (!mongoose.isValidObjectId(employeeId)) return null;
    const doc = await SalaryStructureModel.findOne({ employeeId, isDeleted: false });
    return doc ? toSalary(doc) : null;
  }

  async upsertSalary(input: SalaryStructureInput, actorId: string) {
    const doc = await SalaryStructureModel.findOneAndUpdate(
      { employeeId: oid(input.employeeId) },
      {
        $set: {
          effectiveFrom: input.effectiveFrom,
          monthlyBasic: input.monthlyBasic,
          hra: input.hra,
          specialAllowance: input.specialAllowance,
          otherAllowance: input.otherAllowance,
          bonus: input.bonus,
          tdsMonthlyOverride: input.tdsMonthlyOverride ?? null,
          isDeleted: false,
        },
        $setOnInsert: { employeeId: oid(input.employeeId), createdBy: oid(actorId) },
      },
      { upsert: true, new: true },
    );
    return toSalary(doc);
  }

  async listPayrollRuns() {
    const docs = await PayrollRunModel.find({ isDeleted: false }).sort({ year: -1, month: -1 });
    return docs.map(toRun);
  }

  async findPayrollRunById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await PayrollRunModel.findOne({ _id: id, isDeleted: false });
    return doc ? toRun(doc) : null;
  }

  async findPayrollRunByPeriod(year: number, month: number) {
    const doc = await PayrollRunModel.findOne({ year, month, isDeleted: false });
    return doc ? toRun(doc) : null;
  }

  async upsertPayrollRun(
    year: number,
    month: number,
    data: Omit<PayrollRunRecord, 'id' | 'year' | 'month' | 'createdAt' | 'updatedAt'>,
  ) {
    const doc = await PayrollRunModel.findOneAndUpdate(
      { year, month },
      {
        $set: {
          ...data,
          preparedBy: oid(data.preparedBy),
          reviewedBy: oid(data.reviewedBy),
          approvedBy: oid(data.approvedBy),
          lockedBy: oid(data.lockedBy),
          isDeleted: false,
        },
        $setOnInsert: { year, month },
      },
      { upsert: true, new: true },
    );
    return toRun(doc);
  }

  async updatePayrollRun(id: string, patch: Partial<PayrollRunRecord>) {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, preparedBy, reviewedBy, approvedBy, lockedBy, ...rest } = patch;
    const update: Record<string, unknown> = { ...rest };
    if (preparedBy !== undefined) update.preparedBy = oid(preparedBy);
    if (reviewedBy !== undefined) update.reviewedBy = oid(reviewedBy);
    if (approvedBy !== undefined) update.approvedBy = oid(approvedBy);
    if (lockedBy !== undefined) update.lockedBy = oid(lockedBy);
    const doc = await PayrollRunModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: update },
      { new: true },
    );
    return doc ? toRun(doc) : null;
  }

  async replacePayslipsForRun(
    payrollRunId: string,
    slips: Array<Omit<PayslipRecord, 'id' | 'createdAt'>>,
  ) {
    await PayslipModel.deleteMany({ payrollRunId: oid(payrollRunId) });
    if (slips.length === 0) return [];
    const created = await PayslipModel.insertMany(
      slips.map((s) => ({
        ...s,
        payrollRunId: new mongoose.Types.ObjectId(s.payrollRunId),
        employeeId: new mongoose.Types.ObjectId(s.employeeId),
        userId: oid(s.userId),
      })),
    );
    return created.map((doc) => toPayslip(doc as unknown as PayslipDoc));
  }

  async listPayslips(filter: { payrollRunId?: string; employeeId?: string }) {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter.payrollRunId && mongoose.isValidObjectId(filter.payrollRunId)) {
      query.payrollRunId = new mongoose.Types.ObjectId(filter.payrollRunId);
    }
    if (filter.employeeId && mongoose.isValidObjectId(filter.employeeId)) {
      query.employeeId = new mongoose.Types.ObjectId(filter.employeeId);
    }
    const docs = await PayslipModel.find(query).sort({ year: -1, month: -1 });
    return docs.map(toPayslip);
  }

  async findPayslipById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await PayslipModel.findOne({ _id: id, isDeleted: false });
    return doc ? toPayslip(doc) : null;
  }

  async createDocument(input: Omit<DocumentRecord, 'id' | 'createdAt'>) {
    const doc = await DocumentModel.create({
      ...input,
      employeeId: oid(input.employeeId),
      userId: oid(input.userId),
      uploadedBy: oid(input.uploadedBy),
    });
    return toDoc(doc);
  }

  async findDocumentById(id: string) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await DocumentModel.findOne({ _id: id, isDeleted: false });
    return doc ? toDoc(doc) : null;
  }

  async listDocuments(filter: {
    employeeId?: string;
    includeAllConfidential?: boolean;
    actorUserId?: string;
  }) {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter.includeAllConfidential) {
      if (filter.employeeId && mongoose.isValidObjectId(filter.employeeId)) {
        query.employeeId = new mongoose.Types.ObjectId(filter.employeeId);
      }
    } else {
      const orClauses: Array<Record<string, unknown>> = [{ category: 'policy', isConfidential: false }];
      if (filter.actorUserId && mongoose.isValidObjectId(filter.actorUserId)) {
        orClauses.push({ userId: new mongoose.Types.ObjectId(filter.actorUserId) });
      }
      query.$or = orClauses;
    }
    const docs = await DocumentModel.find(query).sort({ createdAt: -1 }).limit(200);
    return docs.map(toDoc);
  }

  async softDeleteDocument(id: string) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await DocumentModel.updateOne(
      { _id: id, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }
}
