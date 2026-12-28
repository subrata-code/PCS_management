import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  Plus,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  formatDateIst,
  type CsvImportPreviewResponse,
  type EmployeeDirectoryDto,
  type EmployeeStatus,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { employeesApi, orgApi } from '@/lib/orgApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  DataTable,
  Field,
  InlineBanner,
  Input,
  Modal,
  Select,
  StatusPill,
  useToast,
} from '@/components/ui';

const SAMPLE_CSV = [
  'employeeCode,fullName,workEmail,departmentCode,designationCode,locationCode,shiftCode,employmentType,status,joinedOn,phone',
  'OP-1001,Ananya Nair,ananya@company.in,,,,,full_time,active,2026-01-15,9876543210',
  'OP-1002,Rohan Kulkarni,rohan@company.in,,,,,full_time,probation,2026-02-01,9876543211',
].join('\n');

function statusTone(status: EmployeeStatus) {
  if (status === 'active') return 'success';
  if (status === 'probation') return 'primary';
  if (status === 'notice') return 'highlight';
  return 'danger';
}

export function EmployeesPage() {
  return (
    <AppShell>
      <RequireAuth permission="employees:read_directory">
        <EmployeesInner />
      </RequireAuth>
    </AppShell>
  );
}

function EmployeesInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const canManage = can('employees:manage');

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [newEmp, setNewEmp] = useState({
    employeeCode: 'OP-1001',
    fullName: '',
    workEmail: '',
    departmentId: '',
    designationId: '',
    locationId: '',
    shiftId: '',
    employmentType: 'full_time',
    status: 'probation',
    joinedOn: '2026-12-28',
    phone: '',
    panNumber: '',
    aadhaarNumber: '',
    bankAccountNumber: '',
    bankIfsc: '',
    bankName: '',
  });

  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvError, setCsvError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CsvImportPreviewResponse | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const depts = useQuery({ queryKey: ['org', 'departments'], queryFn: orgApi.departments.list });
  const desigs = useQuery({ queryKey: ['org', 'designations'], queryFn: orgApi.designations.list });
  const locs = useQuery({ queryKey: ['org', 'locations'], queryFn: orgApi.locations.list });
  const shifts = useQuery({ queryKey: ['org', 'shifts'], queryFn: orgApi.shifts.list });

  const empQuery = useQuery({
    queryKey: ['employees', { search, deptFilter, statusFilter }],
    queryFn: () =>
      employeesApi.list({
        search,
        departmentId: deptFilter || undefined,
        status: statusFilter || undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      employeesApi.create({
        ...newEmp,
        departmentId: newEmp.departmentId || null,
        designationId: newEmp.designationId || null,
        locationId: newEmp.locationId || null,
        shiftId: newEmp.shiftId || null,
      }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['employees'] });
      setAddOpen(false);
      setAddError(null);
      pushToast({
        tone: 'success',
        title: 'Employee added',
        description: `${created.fullName} (${created.employeeCode})`,
      });
    },
    onError: (err) => setAddError(err instanceof ApiClientError ? err.message : 'Failed to create.'),
  });

  const previewMutation = useMutation({
    mutationFn: () => employeesApi.previewCsv(csvText),
    onSuccess: (data) => {
      setCsvError(null);
      setPreview(data);
    },
    onError: (err) => {
      setPreview(null);
      setCsvError(err instanceof ApiClientError ? err.message : 'Could not preview CSV.');
    },
  });

  const commitMutation = useMutation({
    mutationFn: () => employeesApi.commitCsv(csvText),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['employees'] });
      setCsvOpen(false);
      setPreview(null);
      setCsvText('');
      pushToast({
        tone: 'success',
        title: `Imported ${data.importedCount} employee(s)`,
        description:
          data.skippedCount > 0 ? `${data.skippedCount} row(s) with errors skipped.` : undefined,
      });
    },
    onError: (err) => setCsvError(err instanceof ApiClientError ? err.message : 'Import failed.'),
  });

  const handleFilePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setCsvError('CSV file must be under 2 MB.');
      return;
    }
    const text = await file.text();
    setCsvText(text);
    setPreview(null);
    setCsvError(null);
  };

  const downloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'office-pulse-employees-sample.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Employee Directory
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {canManage
              ? 'Search, add, import by CSV, or open any employee folder.'
              : 'Work details only. Personal, statutory, and salary data stay private.'}
          </p>
        </div>

        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
              onClick={() => {
                setPreview(null);
                setCsvError(null);
                setCsvOpen(true);
              }}
            >
              Bulk CSV import
            </Button>
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => {
                setAddError(null);
                setAddOpen(true);
              }}
            >
              Add employee
            </Button>
          </div>
        ) : null}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-[6px] border-[1.5px] border-border-strong bg-surface p-3.5 shadow-paper-xs sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <Input
            aria-label="Search employees"
            className="pl-9"
            placeholder="Search name, code (OP-1001), or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
        >
          <option value="">All departments</option>
          {(depts.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="probation">Probation</option>
          <option value="notice">On notice</option>
          {canManage ? <option value="offboarded">Offboarded</option> : null}
        </Select>
      </div>

      <DataTable<EmployeeDirectoryDto>
        caption="Employee directory"
        rows={empQuery.data ?? []}
        rowKey={(r) => r.id}
        loading={empQuery.isPending}
        error={empQuery.isError ? empQuery.error.message : null}
        onRetry={() => void empQuery.refetch()}
        emptyTitle="No employees found"
        emptyDescription={
          canManage
            ? 'Add your first employee or import a CSV batch.'
            : 'Try clearing your search or filters.'
        }
        columns={[
          { key: 'code', header: 'Code', mono: true, render: (r) => r.employeeCode },
          {
            key: 'name',
            header: 'Name',
            render: (r) => (
              <Link
                to={`/employees/${r.id}`}
                className="font-semibold text-peacock-text hover:underline"
              >
                {r.fullName}
              </Link>
            ),
          },
          { key: 'dept', header: 'Department', render: (r) => r.departmentName || '—' },
          { key: 'desig', header: 'Designation', render: (r) => r.designationName || '—' },
          {
            key: 'type',
            header: 'Type',
            render: (r) => EMPLOYMENT_TYPE_LABELS[r.employmentType],
          },
          {
            key: 'joined',
            header: 'Joined (IST)',
            mono: true,
            render: (r) => formatDateIst(`${r.joinedOn}T06:00:00Z`),
          },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <StatusPill tone={statusTone(r.status)} label={EMPLOYEE_STATUS_LABELS[r.status]} />
            ),
          },
        ]}
      />

      {/* Add Employee Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add employee"
        description="PAN, Aadhaar, and bank numbers are encrypted with AES-256-GCM at rest and masked on screen."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Create employee
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          {addError ? <InlineBanner tone="error">{addError}</InlineBanner> : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Employee code" htmlFor="emp-add-code" required hint="Format: OP-1001">
              <Input
                id="emp-add-code"
                className="tabular-mono uppercase"
                value={newEmp.employeeCode}
                onChange={(e) =>
                  setNewEmp((s) => ({ ...s, employeeCode: e.target.value.toUpperCase() }))
                }
              />
            </Field>
            <Field label="Full name" htmlFor="emp-add-name" required>
              <Input
                id="emp-add-name"
                value={newEmp.fullName}
                onChange={(e) => setNewEmp((s) => ({ ...s, fullName: e.target.value }))}
              />
            </Field>
            <Field label="Work email" htmlFor="emp-add-email" required className="sm:col-span-2">
              <Input
                id="emp-add-email"
                type="email"
                value={newEmp.workEmail}
                onChange={(e) => setNewEmp((s) => ({ ...s, workEmail: e.target.value }))}
              />
            </Field>
            <Field label="Department" htmlFor="emp-add-dept">
              <Select
                id="emp-add-dept"
                value={newEmp.departmentId}
                onChange={(e) => setNewEmp((s) => ({ ...s, departmentId: e.target.value }))}
              >
                <option value="">Select…</option>
                {(depts.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Designation" htmlFor="emp-add-desig">
              <Select
                id="emp-add-desig"
                value={newEmp.designationId}
                onChange={(e) => setNewEmp((s) => ({ ...s, designationId: e.target.value }))}
              >
                <option value="">Select…</option>
                {(desigs.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Location" htmlFor="emp-add-loc">
              <Select
                id="emp-add-loc"
                value={newEmp.locationId}
                onChange={(e) => setNewEmp((s) => ({ ...s, locationId: e.target.value }))}
              >
                <option value="">Select…</option>
                {(locs.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Shift" htmlFor="emp-add-shift">
              <Select
                id="emp-add-shift"
                value={newEmp.shiftId}
                onChange={(e) => setNewEmp((s) => ({ ...s, shiftId: e.target.value }))}
              >
                <option value="">Select…</option>
                {(shifts.data ?? []).map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Joined on (YYYY-MM-DD)" htmlFor="emp-add-joined" required>
              <Input
                id="emp-add-joined"
                type="date"
                value={newEmp.joinedOn}
                onChange={(e) => setNewEmp((s) => ({ ...s, joinedOn: e.target.value }))}
              />
            </Field>
            <Field label="Phone" htmlFor="emp-add-phone">
              <Input
                id="emp-add-phone"
                value={newEmp.phone}
                onChange={(e) => setNewEmp((s) => ({ ...s, phone: e.target.value }))}
              />
            </Field>
            <Field label="PAN (encrypted)" htmlFor="emp-add-pan">
              <Input
                id="emp-add-pan"
                className="tabular-mono uppercase"
                placeholder="ABCDE1234F"
                value={newEmp.panNumber}
                onChange={(e) =>
                  setNewEmp((s) => ({ ...s, panNumber: e.target.value.toUpperCase() }))
                }
              />
            </Field>
            <Field label="Aadhaar (encrypted)" htmlFor="emp-add-aadhaar">
              <Input
                id="emp-add-aadhaar"
                className="tabular-mono"
                placeholder="12 digits"
                value={newEmp.aadhaarNumber}
                onChange={(e) => setNewEmp((s) => ({ ...s, aadhaarNumber: e.target.value }))}
              />
            </Field>
            <Field label="Bank account (encrypted)" htmlFor="emp-add-bank">
              <Input
                id="emp-add-bank"
                className="tabular-mono"
                value={newEmp.bankAccountNumber}
                onChange={(e) => setNewEmp((s) => ({ ...s, bankAccountNumber: e.target.value }))}
              />
            </Field>
            <Field label="IFSC" htmlFor="emp-add-ifsc">
              <Input
                id="emp-add-ifsc"
                className="tabular-mono uppercase"
                placeholder="HDFC0001234"
                value={newEmp.bankIfsc}
                onChange={(e) =>
                  setNewEmp((s) => ({ ...s, bankIfsc: e.target.value.toUpperCase() }))
                }
              />
            </Field>
          </div>
        </div>
      </Modal>

      {/* Bulk CSV Import Modal (Preview + Row Errors before Commit) */}
      <Modal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Bulk CSV Import"
        description="Preview validates every row, duplicate codes/emails, and org codes before committing anything."
        className="max-w-2xl"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={downloadSample}
            >
              Sample CSV
            </Button>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                loading={previewMutation.isPending}
                onClick={() => previewMutation.mutate()}
              >
                Preview rows
              </Button>
              <Button
                variant="leaf"
                disabled={!preview || preview.validCount === 0}
                loading={commitMutation.isPending}
                onClick={() => commitMutation.mutate()}
              >
                Import {preview?.validCount ?? 0} valid row(s)
              </Button>
            </div>
          </>
        }
      >
        <div className="space-y-4">
          {csvError ? <InlineBanner tone="error">{csvError}</InlineBanner> : null}

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => void handleFilePick(e)}
            />
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => fileRef.current?.click()}
            >
              Choose .csv file
            </Button>
            <span className="text-xs text-ink-muted">or paste CSV rows below (max 500 rows)</span>
          </div>

          <textarea
            aria-label="CSV content"
            rows={5}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setPreview(null);
            }}
            placeholder={SAMPLE_CSV}
            className="tabular-mono w-full rounded-[4px] border-[1.5px] border-border-strong bg-surface p-2.5 text-xs text-ink"
          />

          {preview ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-2">
                <StatusPill tone="neutral" label={`${preview.totalRows} total`} />
                <StatusPill
                  tone="success"
                  icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  label={`${preview.validCount} valid`}
                />
                {preview.errorCount > 0 ? (
                  <StatusPill
                    tone="danger"
                    icon={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                    label={`${preview.errorCount} with errors`}
                  />
                ) : null}
              </div>

              <div className="max-h-56 overflow-auto rounded-[6px] border-[1.5px] border-border-strong">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-surface-sunk">
                    <tr className="border-b-[1.5px] border-border-strong">
                      <th className="px-2.5 py-2">Row</th>
                      <th className="px-2.5 py-2">Code</th>
                      <th className="px-2.5 py-2">Name</th>
                      <th className="px-2.5 py-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {preview.rows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="tabular-mono px-2.5 py-1.5">{row.rowNumber}</td>
                        <td className="tabular-mono px-2.5 py-1.5">{row.data.employeeCode || '—'}</td>
                        <td className="px-2.5 py-1.5">{row.data.fullName || '—'}</td>
                        <td className="px-2.5 py-1.5">
                          {row.valid ? (
                            <StatusPill tone="success" label="Ready" />
                          ) : (
                            <span className="font-medium text-brick-text">
                              {row.errors.join('; ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
