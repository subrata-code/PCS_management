import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  IndianRupee,
  Lock,
  Printer,
  Settings2,
} from 'lucide-react';
import {
  PAYROLL_STATUS_LABELS,
  STATUTORY_WARNING,
  formatInr,
  type PayrollRunDto,
  type PayslipDto,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { employeesApi } from '@/lib/orgApi';
import { payrollApi } from '@/lib/payrollApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  Checkbox,
  DataTable,
  Field,
  FolderTabs,
  InlineBanner,
  Input,
  Modal,
  PaperCard,
  RubberStamp,
  Select,
  StatusPill,
  useToast,
} from '@/components/ui';

export function PayrollPage() {
  return (
    <AppShell>
      <RequireAuth permission="payroll:read_own">
        <PayrollInner />
      </RequireAuth>
    </AppShell>
  );
}

function PayrollInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const canPrepare = can('payroll:prepare');
  const canApproveLock = can('payroll:approve_lock');
  const canEditSalary = can('salary:manage') || can('salary:edit');
  const canManageSettings = can('settings:manage');

  const now = new Date();
  const [prepYear, setPrepYear] = useState(now.getUTCFullYear());
  const [prepMonth, setPrepMonth] = useState(now.getUTCMonth() + 1);
  const [selectedSlip, setSelectedSlip] = useState<PayslipDto | null>(null);

  const [salEmpId, setSalEmpId] = useState('');
  const [salBasic, setSalBasic] = useState('50000');
  const [salHra, setSalHra] = useState('20000');
  const [salSpecial, setSalSpecial] = useState('10000');
  const [salBonus, setSalBonus] = useState('0');
  const [salTds, setSalTds] = useState('');

  const payslipsQuery = useQuery({
    queryKey: ['payroll', 'payslips'],
    queryFn: () => payrollApi.payslips(),
  });
  const runsQuery = useQuery({
    queryKey: ['payroll', 'runs'],
    queryFn: payrollApi.runs,
    enabled: canPrepare || canApproveLock,
  });
  const settingsQuery = useQuery({
    queryKey: ['payroll', 'settings'],
    queryFn: payrollApi.settings,
    enabled: canPrepare || canApproveLock,
  });
  const salariesQuery = useQuery({
    queryKey: ['payroll', 'salaries'],
    queryFn: payrollApi.salaries,
    enabled: canEditSalary,
  });
  const employeesQuery = useQuery({
    queryKey: ['employees', 'all'],
    queryFn: () => employeesApi.list(),
    enabled: canEditSalary,
  });

  const [rateDraft, setRateDraft] = useState<{
    pfEmployeePercent: number;
    pfEmployerPercent: number;
    pfWageCap: number;
    esiEmployeePercent: number;
    esiGrossThreshold: number;
    professionalTaxMonthly: number;
    tdsDefaultPercent: number;
    verifiedWithAccounts: boolean;
    notes: string;
  } | null>(null);

  const activeRates = rateDraft ?? {
    pfEmployeePercent: settingsQuery.data?.pfEmployeePercent ?? 0,
    pfEmployerPercent: settingsQuery.data?.pfEmployerPercent ?? 0,
    pfWageCap: settingsQuery.data?.pfWageCap ?? 0,
    esiEmployeePercent: settingsQuery.data?.esiEmployeePercent ?? 0,
    esiGrossThreshold: settingsQuery.data?.esiGrossThreshold ?? 0,
    professionalTaxMonthly: settingsQuery.data?.professionalTaxMonthly ?? 0,
    tdsDefaultPercent: settingsQuery.data?.tdsDefaultPercent ?? 0,
    verifiedWithAccounts: settingsQuery.data?.verifiedWithAccounts ?? false,
    notes: settingsQuery.data?.notes ?? '',
  };

  const prepareMut = useMutation({
    mutationFn: () => payrollApi.prepareRun(prepYear, prepMonth),
    onSuccess: (run) => {
      void qc.invalidateQueries({ queryKey: ['payroll'] });
      pushToast({
        tone: 'success',
        title: `Draft prepared: ${run.label}`,
        description: `${run.employeeCount} payslip(s) generated.`,
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Cannot prepare payroll',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const runAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'review' | 'approve' | 'lock' }) =>
      action === 'review'
        ? payrollApi.reviewRun(id)
        : action === 'approve'
          ? payrollApi.approveRun(id)
          : payrollApi.lockRun(id),
    onSuccess: (run) => {
      void qc.invalidateQueries({ queryKey: ['payroll'] });
      pushToast({
        tone: 'success',
        title: `${run.label}: ${PAYROLL_STATUS_LABELS[run.status]}`,
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Transition blocked',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const saveSalaryMut = useMutation({
    mutationFn: () =>
      payrollApi.saveSalary({
        employeeId: salEmpId,
        effectiveFrom: new Date().toISOString().slice(0, 10),
        monthlyBasic: Number(salBasic) || 0,
        hra: Number(salHra) || 0,
        specialAllowance: Number(salSpecial) || 0,
        otherAllowance: 0,
        bonus: Number(salBonus) || 0,
        tdsMonthlyOverride: salTds.trim() ? Number(salTds) : null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payroll', 'salaries'] });
      pushToast({ tone: 'success', title: 'Salary structure saved' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Salary save blocked',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const saveSettingsMut = useMutation({
    mutationFn: () => payrollApi.saveSettings(activeRates),
    onSuccess: () => {
      setRateDraft(null);
      void qc.invalidateQueries({ queryKey: ['payroll', 'settings'] });
      pushToast({ tone: 'success', title: 'Statutory rates saved' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Save failed',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const empName = new Map((employeesQuery.data ?? []).map((e) => [e.id, `${e.fullName} (${e.employeeCode})`]));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
          Payroll &amp; Payslips
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Lifecycle: Draft → Reviewed → Approved → Locked. Locked months are immutable.
        </p>
      </div>

      <InlineBanner tone="warning" title="Configurable statutory deductions">
        PF, ESI, professional tax, and TDS are never hardcoded. {STATUTORY_WARNING}
      </InlineBanner>

      <FolderTabs
        ariaLabel="Payroll modules"
        items={[
          {
            id: 'payslips',
            label: 'Payslips',
            icon: <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <DataTable<PayslipDto>
                caption="Payslips"
                rows={payslipsQuery.data ?? []}
                rowKey={(r) => r.id}
                loading={payslipsQuery.isPending}
                error={payslipsQuery.isError ? payslipsQuery.error.message : null}
                onRetry={() => void payslipsQuery.refetch()}
                emptyTitle="No payslips generated yet"
                emptyDescription="HR prepares monthly runs and Admin approves & locks them."
                columns={[
                  { key: 'label', header: 'Month', mono: true, render: (r) => r.label },
                  { key: 'emp', header: 'Employee', render: (r) => `${r.employeeName} (${r.employeeCode})` },
                  { key: 'gross', header: 'Gross', mono: true, align: 'right', render: (r) => formatInr(r.grossEarnings) },
                  { key: 'ded', header: 'Deductions', mono: true, align: 'right', render: (r) => formatInr(r.totalDeductions) },
                  { key: 'net', header: 'Net Pay', mono: true, align: 'right', render: (r) => <span className="font-bold">{formatInr(r.netPay)}</span> },
                  {
                    key: 'status',
                    header: 'Run Status',
                    render: (r) => (
                      <StatusPill
                        tone={r.payrollStatus === 'locked' ? 'success' : r.payrollStatus === 'approved' ? 'primary' : 'highlight'}
                        label={PAYROLL_STATUS_LABELS[r.payrollStatus]}
                      />
                    ),
                  },
                  {
                    key: 'pdf',
                    header: '',
                    align: 'right',
                    render: (r) => (
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Printer className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setSelectedSlip(r)}
                      >
                        PDF / Print
                      </Button>
                    ),
                  },
                ]}
              />
            ),
          },
          ...(canPrepare || canApproveLock
            ? [
                {
                  id: 'runs',
                  label: 'Payroll Runs',
                  content: (
                    <div className="space-y-4">
                      {canPrepare ? (
                        <PaperCard padding="sm" accent="peacock" header={<span className="text-xs font-bold uppercase">Prepare Monthly Draft (HR)</span>}>
                          <div className="flex flex-wrap items-end gap-3">
                            <Field label="Year" htmlFor="pr-year">
                              <Input
                                id="pr-year"
                                type="number"
                                className="tabular-mono w-28"
                                value={prepYear}
                                onChange={(e) => setPrepYear(Number(e.target.value))}
                              />
                            </Field>
                            <Field label="Month (1–12)" htmlFor="pr-month">
                              <Input
                                id="pr-month"
                                type="number"
                                min={1}
                                max={12}
                                className="tabular-mono w-24"
                                value={prepMonth}
                                onChange={(e) => setPrepMonth(Number(e.target.value))}
                              />
                            </Field>
                            <Button variant="primary" loading={prepareMut.isPending} onClick={() => prepareMut.mutate()}>
                              Prepare draft run
                            </Button>
                          </div>
                        </PaperCard>
                      ) : null}

                      <DataTable<PayrollRunDto>
                        caption="Payroll runs"
                        rows={runsQuery.data ?? []}
                        rowKey={(r) => r.id}
                        loading={runsQuery.isPending}
                        emptyTitle="No payroll runs yet"
                        emptyDescription="Configure salary structures and prepare a monthly draft."
                        columns={[
                          { key: 'label', header: 'Period', mono: true, render: (r) => r.label },
                          { key: 'cnt', header: 'Employees', mono: true, render: (r) => String(r.employeeCount) },
                          { key: 'net', header: 'Total Net', mono: true, align: 'right', render: (r) => formatInr(r.totalNet) },
                          {
                            key: 'status',
                            header: 'Status',
                            render: (r) =>
                              r.status === 'locked' ? (
                                <RubberStamp label="Locked" tone="marigold" angle={-2} icon={<Lock className="h-3 w-3" aria-hidden="true" />} />
                              ) : (
                                <StatusPill tone={r.status === 'approved' ? 'primary' : 'highlight'} label={PAYROLL_STATUS_LABELS[r.status]} />
                              ),
                          },
                          {
                            key: 'actions',
                            header: 'Step',
                            align: 'right',
                            render: (r) => (
                              <div className="flex justify-end gap-1.5">
                                {canPrepare && r.status === 'draft' ? (
                                  <Button size="sm" variant="secondary" onClick={() => runAction.mutate({ id: r.id, action: 'review' })}>
                                    Mark reviewed
                                  </Button>
                                ) : null}
                                {canApproveLock && r.status === 'reviewed' ? (
                                  <Button size="sm" variant="leaf" leftIcon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => runAction.mutate({ id: r.id, action: 'approve' })}>
                                    Approve
                                  </Button>
                                ) : null}
                                {canApproveLock && r.status === 'approved' ? (
                                  <Button size="sm" variant="highlight" leftIcon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => runAction.mutate({ id: r.id, action: 'lock' })}>
                                    Lock month
                                  </Button>
                                ) : null}
                              </div>
                            ),
                          },
                        ]}
                      />
                    </div>
                  ),
                },
              ]
            : []),
          ...(canEditSalary
            ? [
                {
                  id: 'salaries',
                  label: 'Salary Structures',
                  content: (
                    <div className="space-y-4">
                      <PaperCard padding="sm" accent="marigold" header={<span className="text-xs font-bold uppercase">Assign / Update Employee Salary (INR Monthly)</span>}>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <Field label="Employee" htmlFor="sal-emp" className="sm:col-span-3">
                            <Select id="sal-emp" value={salEmpId} onChange={(e) => setSalEmpId(e.target.value)}>
                              <option value="">Select employee…</option>
                              {(employeesQuery.data ?? []).map((e) => (
                                <option key={e.id} value={e.id}>
                                  {e.fullName} ({e.employeeCode})
                                </option>
                              ))}
                            </Select>
                          </Field>
                          <Field label="Basic" htmlFor="sal-basic">
                            <Input id="sal-basic" type="number" className="tabular-mono" value={salBasic} onChange={(e) => setSalBasic(e.target.value)} />
                          </Field>
                          <Field label="HRA" htmlFor="sal-hra">
                            <Input id="sal-hra" type="number" className="tabular-mono" value={salHra} onChange={(e) => setSalHra(e.target.value)} />
                          </Field>
                          <Field label="Special Allowance" htmlFor="sal-spec">
                            <Input id="sal-spec" type="number" className="tabular-mono" value={salSpecial} onChange={(e) => setSalSpecial(e.target.value)} />
                          </Field>
                          <Field label="Bonus" htmlFor="sal-bonus">
                            <Input id="sal-bonus" type="number" className="tabular-mono" value={salBonus} onChange={(e) => setSalBonus(e.target.value)} />
                          </Field>
                          <Field label="Monthly TDS override (opt.)" htmlFor="sal-tds">
                            <Input id="sal-tds" type="number" className="tabular-mono" value={salTds} onChange={(e) => setSalTds(e.target.value)} placeholder="Use default %" />
                          </Field>
                          <div className="flex items-end">
                            <Button variant="primary" disabled={!salEmpId} loading={saveSalaryMut.isPending} onClick={() => saveSalaryMut.mutate()}>
                              Save structure
                            </Button>
                          </div>
                        </div>
                      </PaperCard>

                      <DataTable
                        caption="Configured salaries"
                        rows={salariesQuery.data ?? []}
                        rowKey={(r) => r.id}
                        emptyTitle="No salary structures saved yet"
                        emptyDescription="Select an employee above to configure INR monthly earnings."
                        columns={[
                          { key: 'emp', header: 'Employee', render: (r) => empName.get(r.employeeId) ?? r.employeeId },
                          { key: 'basic', header: 'Basic', mono: true, align: 'right', render: (r) => formatInr(r.monthlyBasic) },
                          { key: 'gross', header: 'Monthly Gross', mono: true, align: 'right', render: (r) => <span className="font-bold">{formatInr(r.monthlyGross)}</span> },
                          { key: 'ctc', header: 'Annual Est.', mono: true, align: 'right', render: (r) => formatInr(r.annualCtcEstimate) },
                        ]}
                      />
                    </div>
                  ),
                },
              ]
            : []),
          ...(canManageSettings
            ? [
                {
                  id: 'settings',
                  label: 'Statutory Rates',
                  icon: <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />,
                  content: (
                    <div className="space-y-4">
                      <InlineBanner tone="warning" title="Verify with accounts team">
                        All rates default to 0 until your accounts team provides confirmed statutory
                        values.
                      </InlineBanner>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <Field label="PF Employee %" htmlFor="st-pf-emp">
                          <Input id="st-pf-emp" type="number" step="0.01" className="tabular-mono" value={activeRates.pfEmployeePercent} onChange={(e) => setRateDraft({ ...activeRates, pfEmployeePercent: Number(e.target.value) })} />
                        </Field>
                        <Field label="PF Wage Cap (INR)" htmlFor="st-pf-cap">
                          <Input id="st-pf-cap" type="number" className="tabular-mono" value={activeRates.pfWageCap} onChange={(e) => setRateDraft({ ...activeRates, pfWageCap: Number(e.target.value) })} />
                        </Field>
                        <Field label="ESI Employee %" htmlFor="st-esi-emp">
                          <Input id="st-esi-emp" type="number" step="0.01" className="tabular-mono" value={activeRates.esiEmployeePercent} onChange={(e) => setRateDraft({ ...activeRates, esiEmployeePercent: Number(e.target.value) })} />
                        </Field>
                        <Field label="ESI Gross Threshold" htmlFor="st-esi-cap">
                          <Input id="st-esi-cap" type="number" className="tabular-mono" value={activeRates.esiGrossThreshold} onChange={(e) => setRateDraft({ ...activeRates, esiGrossThreshold: Number(e.target.value) })} />
                        </Field>
                        <Field label="Professional Tax / mo" htmlFor="st-pt">
                          <Input id="st-pt" type="number" className="tabular-mono" value={activeRates.professionalTaxMonthly} onChange={(e) => setRateDraft({ ...activeRates, professionalTaxMonthly: Number(e.target.value) })} />
                        </Field>
                        <Field label="Default TDS %" htmlFor="st-tds">
                          <Input id="st-tds" type="number" step="0.1" className="tabular-mono" value={activeRates.tdsDefaultPercent} onChange={(e) => setRateDraft({ ...activeRates, tdsDefaultPercent: Number(e.target.value) })} />
                        </Field>
                      </div>
                      <Checkbox
                        label="Confirmed with accounts team"
                        checked={activeRates.verifiedWithAccounts}
                        onChange={(e) => setRateDraft({ ...activeRates, verifiedWithAccounts: e.target.checked })}
                      />
                      <Button variant="primary" loading={saveSettingsMut.isPending} onClick={() => saveSettingsMut.mutate()}>
                        Save statutory settings
                      </Button>
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />

      {/* Print-ready PDF Payslip Modal */}
      <Modal
        open={Boolean(selectedSlip)}
        onClose={() => setSelectedSlip(null)}
        title={selectedSlip ? `Payslip — ${selectedSlip.label}` : 'Payslip'}
        description="Use your browser Print dialog and select 'Save as PDF'."
        className="max-w-xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedSlip(null)}>
              Close
            </Button>
            <Button variant="primary" leftIcon={<Printer className="h-4 w-4" aria-hidden="true" />} onClick={() => window.print()}>
              Print / Save PDF
            </Button>
          </>
        }
      >
        {selectedSlip ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b-[1.5px] border-border-strong pb-3">
              <div>
                <p className="font-display text-lg font-bold">Office Pulse</p>
                <p className="text-xs text-ink-muted">
                  {selectedSlip.employeeName} ({selectedSlip.employeeCode})
                </p>
                <p className="text-xs text-ink-muted">
                  {selectedSlip.designationName || 'Member'} · {selectedSlip.departmentName || 'General'}
                </p>
              </div>
              <div className="text-right">
                <p className="tabular-mono font-bold">{selectedSlip.label}</p>
                <p className="tabular-mono text-xs text-ink-muted">
                  Paid: {selectedSlip.paidDays}/{selectedSlip.totalDaysInMonth} days
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase text-ink-muted">Earnings</p>
                <SlipRow label="Basic" amount={selectedSlip.earnings.basic} />
                <SlipRow label="HRA" amount={selectedSlip.earnings.hra} />
                <SlipRow label="Special Allowance" amount={selectedSlip.earnings.specialAllowance} />
                <SlipRow label="Bonus" amount={selectedSlip.earnings.bonus} />
                <SlipRow label="Gross Earnings" amount={selectedSlip.grossEarnings} bold />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase text-ink-muted">Deductions</p>
                <SlipRow label="PF (Employee)" amount={selectedSlip.deductions.pfEmployee} />
                <SlipRow label="ESI (Employee)" amount={selectedSlip.deductions.esiEmployee} />
                <SlipRow label="Professional Tax" amount={selectedSlip.deductions.professionalTax} />
                <SlipRow label="TDS" amount={selectedSlip.deductions.tds} />
                <SlipRow label={`LOP (${selectedSlip.lopDays}d)`} amount={selectedSlip.deductions.lopDeduction} />
                <SlipRow label="Total Deductions" amount={selectedSlip.totalDeductions} bold />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-[6px] border-[1.5px] border-border-strong bg-marigold px-4 py-3 text-marigold-on">
              <span className="font-display font-bold">Net Pay (INR)</span>
              <span className="tabular-mono text-xl font-bold">{formatInr(selectedSlip.netPay, true)}</span>
            </div>
            <p className="text-[11px] text-ink-muted">{selectedSlip.disclaimer}</p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function SlipRow({ label, amount, bold = false }: { label: string; amount: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 text-xs ${bold ? 'border-t border-border-strong pt-1 font-bold' : ''}`}>
      <span>{label}</span>
      <span className="tabular-mono">{formatInr(amount, true)}</span>
    </div>
  );
}
