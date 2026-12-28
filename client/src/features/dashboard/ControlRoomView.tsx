import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Building2,
  CheckCircle2,
  History,
  Inbox,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import { ROLE_LABELS, formatDateTimeIst, type AuditLogDto, type AuthUserDto } from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { dashboardApi } from '@/lib/dashboardApi';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FolderTabs,
  PaperCard,
  Skeleton,
  StatusPill,
  useToast,
} from '@/components/ui';
import { OfficeFloorMap } from './OfficeFloorMap';

export function ControlRoomView() {
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const crQuery = useQuery({
    queryKey: ['dashboard', 'control-room'],
    queryFn: dashboardApi.controlRoom,
  });
  const pendingQuery = useQuery({
    queryKey: ['users', 'pending'],
    queryFn: dashboardApi.pendingUsers,
  });
  const auditQuery = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => dashboardApi.auditLogs(50),
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      dashboardApi.decideUser(id, decision),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['users', 'pending'] });
      void qc.invalidateQueries({ queryKey: ['dashboard', 'control-room'] });
      void qc.invalidateQueries({ queryKey: ['audit-logs'] });
      pushToast({
        tone: vars.decision === 'approve' ? 'success' : 'info',
        title: vars.decision === 'approve' ? 'Account approved' : 'Account rejected',
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Action failed',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  if (crQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (crQuery.isError) {
    return <ErrorState message={crQuery.error.message} onRetry={() => void crQuery.refetch()} />;
  }

  const data = crQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="tabular-mono text-xs font-bold tracking-wider text-peacock-text uppercase">
            Admin · Control Room
          </p>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Live office pulse &amp; governance
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/company-setup">
            <Button variant="secondary" size="sm" leftIcon={<Building2 className="h-3.5 w-3.5" aria-hidden="true" />}>
              Company Setup
            </Button>
          </Link>
          <Link to="/employees">
            <Button variant="highlight" size="sm" leftIcon={<Users className="h-3.5 w-3.5" aria-hidden="true" />}>
              Directory
            </Button>
          </Link>
        </div>
      </div>

      {/* Real KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label="Headcount" value={String(data.kpis.headcount)} detail="Active employees" accent="peacock" />
        <KpiCard
          label="Attendance today"
          value={`${data.kpis.attendanceTodayCount} (${data.kpis.attendanceRatePercent}%)`}
          detail={`P:${data.kpis.presentToday} L:${data.kpis.lateToday} R:${data.kpis.remoteToday}`}
          accent="leaf"
        />
        <KpiCard
          label="Pending approvals"
          value={String(data.kpis.pendingApprovalsTotal)}
          detail={`Acc:${data.kpis.pendingAccountRequests} Lv:${data.kpis.pendingLeaveRequests} Cor:${data.kpis.pendingCorrections}`}
          accent="marigold"
        />
        <KpiCard
          label="Attrition"
          value={`${data.kpis.attritionPercent}%`}
          detail={`${data.kpis.offboardedCount} offboarded`}
          accent="brick"
        />
        <KpiCard
          label="Monthly payroll"
          value="Phase 7"
          detail="No payroll run locked"
          accent="none"
        />
      </div>

      <FolderTabs
        ariaLabel="Control room panels"
        items={[
          {
            id: 'floor',
            label: 'Office Floor Map',
            badge: data.rooms.length || undefined,
            content: <OfficeFloorMap rooms={data.rooms} />,
          },
          {
            id: 'charts',
            label: 'Trends & Charts',
            content: (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <PaperCard padding="sm" header={<span className="text-xs font-bold uppercase">Headcount trend (6 mo)</span>}>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={data.headcountTrend}>
                        <CartesianGrid stroke="var(--op-border-subtle)" strokeDasharray="3 3" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--op-ink)' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--op-ink)' }} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="headcount"
                          stroke="var(--op-peacock)"
                          strokeWidth={2.5}
                          dot={{ fill: 'var(--op-marigold)', stroke: 'var(--op-ink)', strokeWidth: 1.5, r: 4 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </PaperCard>

                <PaperCard padding="sm" header={<span className="text-xs font-bold uppercase">Department split</span>}>
                  {data.departmentSplit.length === 0 ? (
                    <EmptyState title="No department data" description="Assign employees to departments." className="py-10" />
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.departmentSplit}>
                          <CartesianGrid stroke="var(--op-border-subtle)" strokeDasharray="3 3" />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--op-ink)' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--op-ink)' }} />
                          <Tooltip />
                          <Bar dataKey="count" fill="var(--op-peacock)" stroke="var(--op-ink)" strokeWidth={1.5} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </PaperCard>

                <PaperCard padding="sm" header={<span className="text-xs font-bold uppercase">Leave pattern (days)</span>}>
                  {data.leavePattern.length === 0 ? (
                    <EmptyState title="No leave activity yet" description="Approved or pending leave appears here." className="py-10" />
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.leavePattern}>
                          <CartesianGrid stroke="var(--op-border-subtle)" strokeDasharray="3 3" />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--op-ink)' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--op-ink)' }} />
                          <Tooltip />
                          <Bar dataKey="days" fill="var(--op-marigold)" stroke="var(--op-ink)" strokeWidth={1.5} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </PaperCard>
              </div>
            ),
          },
          {
            id: 'inbox',
            label: 'Approval Inbox',
            icon: <Inbox className="h-3.5 w-3.5" aria-hidden="true" />,
            badge: (pendingQuery.data?.length ?? 0) || undefined,
            content: (
              <div className="space-y-4">
                <DataTable<AuthUserDto>
                  caption="Pending account requests"
                  rows={pendingQuery.data ?? []}
                  rowKey={(r) => r.id}
                  loading={pendingQuery.isPending}
                  error={pendingQuery.isError ? pendingQuery.error.message : null}
                  onRetry={() => void pendingQuery.refetch()}
                  emptyTitle="No pending account requests"
                  emptyDescription="HR and employee signup requests waiting for approval appear here."
                  columns={[
                    { key: 'name', header: 'Name', render: (r) => <span className="font-semibold">{r.name}</span> },
                    { key: 'email', header: 'Email', mono: true, render: (r) => r.email },
                    {
                      key: 'role',
                      header: 'Requested Role',
                      render: (r) => (
                        <StatusPill
                          tone={r.role === 'hr' ? 'highlight' : 'primary'}
                          icon={r.role === 'hr' ? <ShieldAlert className="h-3 w-3" aria-hidden="true" /> : undefined}
                          label={ROLE_LABELS[r.role]}
                        />
                      ),
                    },
                    {
                      key: 'actions',
                      header: 'Decision',
                      align: 'right',
                      render: (r) => (
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="leaf"
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => decideMutation.mutate({ id: r.id, decision: 'approve' })}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            leftIcon={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => decideMutation.mutate({ id: r.id, decision: 'reject' })}
                          >
                            Reject
                          </Button>
                        </div>
                      ),
                    },
                  ]}
                />
                <div className="flex flex-wrap gap-2">
                  <Link to="/leave">
                    <Button variant="secondary" size="sm">Review leave queue ({data.kpis.pendingLeaveRequests})</Button>
                  </Link>
                  <Link to="/attendance">
                    <Button variant="secondary" size="sm">Review attendance corrections ({data.kpis.pendingCorrections})</Button>
                  </Link>
                </div>
              </div>
            ),
          },
          {
            id: 'audit',
            label: 'Audit Log',
            icon: <History className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <DataTable<AuditLogDto>
                caption="Admin audit log"
                rows={auditQuery.data ?? []}
                rowKey={(r) => r.id}
                loading={auditQuery.isPending}
                error={auditQuery.isError ? auditQuery.error.message : null}
                onRetry={() => void auditQuery.refetch()}
                emptyTitle="No audit events yet"
                emptyDescription="Role changes, approvals, logins, and employee edits are logged automatically."
                columns={[
                  { key: 'time', header: 'Time (IST)', mono: true, render: (r) => formatDateTimeIst(r.createdAt) },
                  { key: 'role', header: 'Actor', render: (r) => <StatusPill tone="neutral" label={r.actorRole} /> },
                  { key: 'action', header: 'Action', mono: true, render: (r) => r.action },
                  { key: 'target', header: 'Target', mono: true, render: (r) => `${r.targetType}${r.targetId ? `:${r.targetId.slice(-6)}` : ''}` },
                ]}
              />
            ),
          },
        ]}
      />
    </div>
  );
}

function KpiCard({
  label,
  value,
  detail,
  accent,
}: {
  label: string;
  value: string;
  detail: string;
  accent: 'peacock' | 'leaf' | 'marigold' | 'brick' | 'none';
}) {
  return (
    <PaperCard accent={accent} padding="sm" shadow="xs">
      <p className="text-[11px] font-semibold text-ink-muted uppercase">{label}</p>
      <p className="tabular-mono mt-1 text-xl font-bold text-ink">{value}</p>
      <p className="tabular-mono mt-0.5 text-[11px] text-ink-muted">{detail}</p>
    </PaperCard>
  );
}
