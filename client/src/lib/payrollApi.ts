import type {
  DocumentCategory,
  DocumentDto,
  PayrollRunDto,
  PayrollSettingsDto,
  PayrollSettingsInput,
  PayslipDto,
  SalaryStructureDto,
  SalaryStructureInput,
} from '@office-pulse/shared';
import { apiRequest } from './api';

export const payrollApi = {
  settings() {
    return apiRequest<PayrollSettingsDto>('/payroll/settings');
  },
  saveSettings(input: PayrollSettingsInput) {
    return apiRequest<PayrollSettingsDto>('/payroll/settings', { method: 'PUT', body: input });
  },
  salaries() {
    return apiRequest<{ items: SalaryStructureDto[] }>('/payroll/salaries').then((r) => r.items);
  },
  salaryForEmployee(employeeId: string) {
    return apiRequest<{ salary: SalaryStructureDto | null }>(`/payroll/salaries/${employeeId}`).then(
      (r) => r.salary,
    );
  },
  saveSalary(input: SalaryStructureInput) {
    return apiRequest<{ salary: SalaryStructureDto }>('/payroll/salaries', {
      method: 'PUT',
      body: input,
    }).then((r) => r.salary);
  },
  runs() {
    return apiRequest<{ items: PayrollRunDto[] }>('/payroll/runs').then((r) => r.items);
  },
  prepareRun(year: number, month: number) {
    return apiRequest<{ run: PayrollRunDto }>('/payroll/runs/prepare', {
      method: 'POST',
      body: { year, month },
    }).then((r) => r.run);
  },
  reviewRun(id: string) {
    return apiRequest<{ run: PayrollRunDto }>(`/payroll/runs/${id}/review`, { method: 'POST' }).then(
      (r) => r.run,
    );
  },
  approveRun(id: string) {
    return apiRequest<{ run: PayrollRunDto }>(`/payroll/runs/${id}/approve`, {
      method: 'POST',
    }).then((r) => r.run);
  },
  lockRun(id: string) {
    return apiRequest<{ run: PayrollRunDto }>(`/payroll/runs/${id}/lock`, { method: 'POST' }).then(
      (r) => r.run,
    );
  },
  payslips(params: { payrollRunId?: string; employeeId?: string } = {}) {
    const q = new URLSearchParams();
    if (params.payrollRunId) q.set('payrollRunId', params.payrollRunId);
    if (params.employeeId) q.set('employeeId', params.employeeId);
    const qs = q.toString();
    return apiRequest<{ items: PayslipDto[] }>(`/payroll/payslips${qs ? `?${qs}` : ''}`).then(
      (r) => r.items,
    );
  },
};

export const documentsApi = {
  list(employeeId?: string) {
    const qs = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : '';
    return apiRequest<{ items: DocumentDto[] }>(`/documents${qs}`).then((r) => r.items);
  },
  upload(input: {
    employeeId: string | null;
    category: DocumentCategory;
    title: string;
    fileName: string;
    mimeType: string;
    contentBase64: string;
    isConfidential: boolean;
  }) {
    return apiRequest<{ document: DocumentDto }>('/documents/upload', {
      method: 'POST',
      body: input,
    }).then((r) => r.document);
  },
  generateLetter(input: {
    employeeId: string;
    kind: 'offer_letter' | 'experience_letter';
    extraNote?: string;
  }) {
    return apiRequest<{ document: DocumentDto }>('/documents/letters', {
      method: 'POST',
      body: input,
    }).then((r) => r.document);
  },
  getSignedUrl(id: string) {
    return apiRequest<{ downloadUrl: string; expiresAt: string; ttlSeconds: number }>(
      `/documents/${id}/signed-url`,
      { method: 'POST' },
    );
  },
};
