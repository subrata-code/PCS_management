import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Briefcase,
  CalendarCheck2,
  FileText,
  IndianRupee,
  Laptop,
  Ticket,
  User,
  UserX,
} from 'lucide-react';
import {
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  formatDateIst,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { employeesApi } from '@/lib/orgApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  FolderTabs,
  InlineBanner,
  Input,
  Modal,
  PaperCard,
  RubberStamp,
  Skeleton,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

export function EmployeeProfilePage() {
  return (
    <AppShell>
      <RequireAuth permission="employees:read_directory">
        <EmployeeProfileInner />
      </RequireAuth>
    </AppShell>
  );
}

function EmployeeProfileInner() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const canManage = can('employees:manage');

  const [offboardOpen, setOffboardOpen] = useState(false);
  const [offboardDate, setOffboardDate] = useState('2026-12-28');
  const [offboardReason, setOffboardReason] = useState('');
  const [offboardError, setOffboardError] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ['employee', id],
    queryFn: () => employeesApi.get(id),
    enabled: Boolean(id),
  });

  const offboardMutation = useMutation({
    mutationFn: () =>
      employeesApi.offboard(id, { offboardedAt: offboardDate, reason: offboardReason }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['employee', id] });
      void qc.invalidateQueries({ queryKey: ['employees'] });
      setOffboardOpen(false);
      pushToast({ tone: 'info', title: 'Employee marked offboarded' });
    },
    onError: (err) =>
      setOffboardError(err instanceof ApiClientError ? err.message : 'Offboarding failed.'),
  });

  if (profileQuery.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (profileQuery.isError) {
    return (
      <ErrorState
        message={profileQuery.error.message}
        onRetry={() => void profileQuery.refetch()}
      />
    );
  }

  const emp = profileQuery.data;

  return (
    <div className="space-y-5">
      <Link
        to="/employees"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-peacock-text hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to directory</span>
      </Link>

      {/* Folder Cover Header */}
      <PaperCard
        accent="marigold"
        header={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="tabular-mono text-xs font-bold uppercase">
              Employee Folder · {emp.employeeCode}
            </span>
            {emp.status === 'offboarded' ? (
              <RubberStamp label="Offboarded" tone="brick" angle={-4} />
            ) : (
              <StatusPill
                tone={emp.status === 'active' ? 'success' : emp.status === 'notice' ? 'highlight' : 'primary'}
                label={EMPLOYEE_STATUS_LABELS[emp.status]}
              />
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-[8px] border-[1.5px] border-border-strong bg-surface-sunk shadow-paper-xs">
              <User className="h-7 w-7 text-ink-muted" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-ink">{emp.fullName}</h1>
              <p className="text-sm text-ink-muted">
                {emp.designationName || 'Designation unset'} ·{' '}
                {emp.departmentName || 'Department unset'}
              </p>
              <p className="tabular-mono mt-0.5 text-xs text-ink-muted">{emp.workEmail}</p>
            </div>
          </div>

          {canManage && emp.status !== 'offboarded' ? (
            <Button
              variant="danger"
              size="sm"
              leftIcon={<UserX className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setOffboardError(null);
                setOffboardOpen(true);
              }}
            >
              Offboard employee
            </Button>
          ) : null}
        </div>
      </PaperCard>

      {emp.isWorkDetailsOnly ? (
        <InlineBanner tone="info">
          Showing work details only. Personal contact info, masked statutory IDs, bank details,
          and salary remain private to Admin, HR, and the employee.
        </InlineBanner>
      ) : null}

      {/* 8 Folder Tabs per Section 7 */}
      <FolderTabs
        ariaLabel="Employee folder sections"
        items={[
          {
            id: 'personal',
            label: 'Personal',
            icon: <User className="h-3.5 w-3.5" aria-hidden="true" />,
            content: emp.isWorkDetailsOnly ? (
              <EmptyState
                title="Private section"
                description="Personal contact and statutory fields are visible only to Admin, HR, or the employee."
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <dl className="space-y-2.5 text-sm">
                  <Row label="Phone" value={emp.phone || 'Not provided'} mono />
                  <Row label="Personal email" value={emp.personalEmail || 'Not provided'} mono />
                  <Row
                    label="Date of birth"
                    value={emp.dateOfBirth ? formatDateIst(`${emp.dateOfBirth}T06:00:00Z`) : 'Not provided'}
                    mono
                  />
                  <Row label="Address" value={emp.address || 'Not provided'} />
                  <Row
                    label="Emergency contact"
                    value={
                      emp.emergencyContactName
                        ? `${emp.emergencyContactName} (${emp.emergencyContactPhone || '—'})`
                        : 'Not provided'
                    }
                  />
                </dl>

                <div className="space-y-2.5 rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk p-4 text-sm">
                  <p className="text-xs font-bold tracking-wider uppercase text-ink-muted">
                    Encrypted Statutory &amp; Bank (Masked)
                  </p>
                  <Row label="PAN" value={emp.panMasked || 'Not set'} mono />
                  <Row label="Aadhaar" value={emp.aadhaarMasked || 'Not set'} mono />
                  <Row label="Bank Account" value={emp.bankAccountMasked || 'Not set'} mono />
                  <Row label="IFSC" value={emp.bankIfsc || 'Not set'} mono />
                  <Row label="Bank Name" value={emp.bankName || 'Not set'} />
                </div>
              </div>
            ),
          },
          {
            id: 'job',
            label: 'Job',
            icon: <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <Row label="Employee code" value={emp.employeeCode} mono />
                <Row label="Employment type" value={EMPLOYMENT_TYPE_LABELS[emp.employmentType]} />
                <Row label="Department" value={emp.departmentName || 'Unassigned'} />
                <Row label="Designation" value={emp.designationName || 'Unassigned'} />
                <Row label="Location" value={emp.locationName || 'Unassigned'} />
                <Row label="Shift" value={emp.shiftName || 'Unassigned'} />
                <Row label="Reporting manager" value={emp.reportingManagerName || 'None'} />
                <Row
                  label="Joined (IST)"
                  value={formatDateIst(`${emp.joinedOn}T06:00:00Z`)}
                  mono
                />
                {!emp.isWorkDetailsOnly && emp.probationEndsOn ? (
                  <Row
                    label="Probation ends"
                    value={formatDateIst(`${emp.probationEndsOn}T06:00:00Z`)}
                    mono
                  />
                ) : null}
                {!emp.isWorkDetailsOnly && emp.offboardedAt ? (
                  <Row
                    label="Offboarded on"
                    value={`${formatDateIst(`${emp.offboardedAt}T06:00:00Z`)} (${emp.offboardReason || '—'})`}
                  />
                ) : null}
              </dl>
            ),
          },
          {
            id: 'documents',
            label: 'Documents',
            icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <EmptyState
                title="Documents arrive in Phase 7"
                description="Private object storage with expiring download links for offer letters, tax proofs, and ID copies."
              />
            ),
          },
          {
            id: 'attendance',
            label: 'Attendance',
            icon: <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <EmptyState
                title="Attendance arrives in Phase 5"
                description="Daily IST check-ins, shift-driven late/half-day calculation, heatmap, and correction requests."
              />
            ),
          },
          {
            id: 'leave',
            label: 'Leave',
            icon: <Ticket className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <EmptyState
                title="Leave ledger arrives in Phase 5"
                description="Holiday-aware leave balances as paper tickets and overlap-blocked requests."
              />
            ),
          },
          {
            id: 'salary',
            label: 'Salary',
            icon: <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <EmptyState
                title="Salary & payslips arrive in Phase 7"
                description="Reporting managers never see team salaries; statutory rates will be configurable with accounts team verification."
              />
            ),
          },
          {
            id: 'assets',
            label: 'Assets',
            icon: <Laptop className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <EmptyState
                title="Asset tracking arrives in Phase 8"
                description="Assigned laptops, access cards, and reported issues."
              />
            ),
          },
          {
            id: 'performance',
            label: 'Performance',
            icon: <Award className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <EmptyState
                title="Performance reviews arrive in Phase 8"
                description="Review cycles, goals, and self-evaluations."
              />
            ),
          },
        ]}
      />

      <Modal
        open={offboardOpen}
        onClose={() => setOffboardOpen(false)}
        title={`Offboard ${emp.fullName}`}
        description="Marks the employee record as offboarded and writes an audit entry."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOffboardOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={offboardMutation.isPending}
              onClick={() => offboardMutation.mutate()}
            >
              Confirm offboarding
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          {offboardError ? <InlineBanner tone="error">{offboardError}</InlineBanner> : null}
          <Field label="Last working date (YYYY-MM-DD)" htmlFor="offboard-date" required>
            <Input
              id="offboard-date"
              type="date"
              value={offboardDate}
              onChange={(e) => setOffboardDate(e.target.value)}
            />
          </Field>
          <Field label="Reason" htmlFor="offboard-reason" required>
            <Textarea
              id="offboard-reason"
              placeholder="Resignation completed / contract ended..."
              value={offboardReason}
              onChange={(e) => setOffboardReason(e.target.value)}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="border-b border-border-subtle pb-2">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className={`mt-0.5 font-medium text-ink ${mono ? 'tabular-mono text-xs sm:text-sm' : ''}`}>
        {value}
      </dd>
    </div>
  );
}
