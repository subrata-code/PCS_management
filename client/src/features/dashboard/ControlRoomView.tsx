import { useState } from 'react';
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
  Activity,
  Building2,
  CheckCircle2,
  History,
  Inbox,
  LayoutGrid,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import {
  ROLE_LABELS,
  formatDateTimeIst,
  formatInr,
  type AuditLogDto,
  type AuthUserDto,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { dashboardApi } from '@/lib/dashboardApi';
import { payrollApi } from '@/lib/payrollApi';
import { cn } from '@/lib/cn';
import {
  Button,
  DataTable,
  ErrorState,
  Skeleton,
  StatusPill,
  useToast,
} from '@/components/ui';
import { AskAssistantWidget } from './AskAssistantWidget';
import { OfficeFloorMap } from './OfficeFloorMap';

type RailView = 'mission' | 'charts' | 'audit';

/**
 * Admin Dashboard — "Mission Control"
 * Mood: Deep Peacock (#0F4C4A) with Marigold (#F2A900) accents on a dark surface.
 * Navigation: Slim icon rail on the left (labels on hover & focus).
 * Hero: Live office floor map (left) + "Needs your decision" approval stack (right).
 */
export function ControlRoomView() {
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const [view, setView] = useState<RailView>('mission');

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
  const payrollRunsQuery = useQuery({
    queryKey: ['payroll', 'runs'],
    queryFn: payrollApi.runs,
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
      <div className="space-y-4 rounded-[10px] border-[1.5px] border-[#265653] bg-[#0B1717] p-5">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Skeleton className="h-72 w-full bg-[#142928] xl:col-span-2" />
          <Skeleton className="h-72 w-full bg-[#142928]" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24 w-full bg-[#142928]" />
          ))}
        </div>
      </div>
    );
  }

  if (crQuery.isError) {
    return <ErrorState message={crQuery.error.message} onRetry={() => void crQuery.refetch()} />;
  }

  const data = crQuery.data;
  const pendingUsers = pendingQuery.data ?? [];
  const runs = payrollRunsQuery.data ?? [];
  const latestRun = runs[0] ?? null;
  const payrollSpark = [...runs]
    .slice(0, 6)
    .reverse()
    .map((r) => ({ label: `${r.month}/${String(r.year).slice(-2)}`, total: r.totalNet }));

  const railItems: Array<{
    id: string;
    label: string;
    icon: typeof LayoutGrid;
    active?: boolean;
    badge?: number;
    onClick?: () => void;
    to?: string;
  }> = [
    {
      id: 'floor',
      label: 'Floor & Decisions',
      icon: LayoutGrid,
      active: view === 'mission',
      onClick: () => setView('mission'),
    },
    {
      id: 'approvals',
      label: 'Approvals',
      icon: Inbox,
      badge: data.kpis.pendingApprovalsTotal || undefined,
      onClick: () => {
        setView('mission');
        setTimeout(() => document.getElementById('mc-approvals')?.scrollIntoView({ behavior: 'smooth' }), 40);
      },
    },
    {
      id: 'charts',
      label: 'Trends & Charts',
      icon: Activity,
      active: view === 'charts',
      onClick: () => setView('charts'),
    },
    {
      id: 'audit',
      label: 'Audit Log',
      icon: History,
      active: view === 'audit',
      onClick: () => setView('audit'),
    },
    {
      id: 'setup',
      label: 'Company Setup',
      icon: Building2,
      to: '/company-setup',
    },
    {
      id: 'directory',
      label: 'Directory',
      icon: Users,
      to: '/employees',
    },
  ];

  const attendanceRatio = Math.min(Math.max(data.kpis.attendanceRatePercent, 0), 100);
  const approvalCap = Math.max(data.kpis.pendingApprovalsTotal, 1);

  return (
    <div className="relative pb-20">
      <section
        aria-label="Admin Mission Control"
        className="flex flex-col overflow-hidden rounded-[10px] border-[1.5px] border-[#2A625E] bg-[#0B1717] text-[#F4F5EF] shadow-paper-md md:flex-row"
      >
        {/* Slim left icon rail (labels shown on hover & keyboard focus) */}
        <nav
          aria-label="Mission Control rail"
          className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b-[1.5px] border-[#1F4A47] bg-[#0F4C4A] p-2 md:w-16 md:flex-col md:items-center md:border-r-[1.5px] md:border-b-0 md:overflow-visible md:py-4"
        >
          {railItems.map((item) => {
            const Icon = item.icon;
            const classes = cn(
              'group relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2A900]',
              item.active
                ? 'border-[#16201F] bg-[#F2A900] text-[#16201F]'
                : 'border-transparent text-[#F4F5EF]/90 hover:border-[#F2A900]/50 hover:bg-white/10',
            );

            const content = (
              <>
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.badge ? (
                  <span className="tabular-mono absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-[#16201F] bg-[#B83A20] px-1 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
                <span className="pointer-events-none absolute left-14 z-30 hidden rounded-[4px] border-[1.5px] border-[#16201F] bg-[#F2A900] px-2.5 py-1 text-xs font-bold whitespace-nowrap text-[#16201F] opacity-0 shadow-paper-xs transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 md:block">
                  {item.label}
                </span>
              </>
            );

            return item.to ? (
              <Link key={item.id} to={item.to} aria-label={item.label} className={classes}>
                {content}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={item.active ? 'page' : undefined}
                onClick={item.onClick}
                className={classes}
              >
                {content}
              </button>
            );
          })}
        </nav>

        {/* Main stage */}
        <div className="flex-1 space-y-6 p-4 sm:p-6">
          {/* Compact header */}
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#1F4A47] pb-4">
            <div>
              <p className="tabular-mono text-xs font-bold tracking-widest text-[#F2A900] uppercase">
                Admin · Mission Control
              </p>
              <h1 className="font-display text-2xl font-bold text-[#F4F5EF] sm:text-3xl">
                {view === 'mission'
                  ? 'Live office & decisions'
                  : view === 'charts'
                    ? 'Workforce & payroll trends'
                    : 'Security & audit trail'}
              </h1>
            </div>
            <Link to="/payroll">
              <Button variant="highlight" size="sm">
                Review payroll
              </Button>
            </Link>
          </div>

          {view === 'mission' ? (
            <>
              {/* Hero: Floor Map (left) + Needs your decision stack (right) */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
                <div className="space-y-3 rounded-[8px] border-[1.5px] border-[#265653] bg-[#0F2221] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[#F4F5EF]">
                      Live office floor map
                    </h2>
                    <span className="tabular-mono text-xs text-[#B9D0CD]">
                      {data.rooms.length} room(s) · {data.kpis.headcount} active
                    </span>
                  </div>
                  <OfficeFloorMap rooms={data.rooms} />
                </div>

                <aside
                  id="mc-approvals"
                  aria-label="Needs your decision"
                  className="flex flex-col gap-3 rounded-[8px] border-[1.5px] border-[#F2A900] bg-[#102625] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[#F4F5EF]">
                      Needs your decision
                    </h2>
                    <span className="tabular-mono rounded-[4px] border border-[#16201F] bg-[#F2A900] px-2 py-0.5 text-xs font-bold text-[#16201F]">
                      {data.kpis.pendingApprovalsTotal}
                    </span>
                  </div>

                  {pendingQuery.isPending ? (
                    <div className="space-y-2">
                      <Skeleton className="h-16 w-full bg-[#193836]" />
                      <Skeleton className="h-16 w-full bg-[#193836]" />
                    </div>
                  ) : pendingQuery.isError ? (
                    <ErrorState
                      message={pendingQuery.error.message}
                      onRetry={() => void pendingQuery.refetch()}
                    />
                  ) : pendingUsers.length === 0 ? (
                    <div className="rounded-[6px] border-[1.5px] border-dashed border-[#2C6B67] bg-[#0B1717] p-4 text-sm text-[#B9D0CD]">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-[#F4F5EF]">
                        <CheckCircle2 className="h-4 w-4 text-[#6BC482]" aria-hidden="true" />
                        No pending account approvals
                      </p>
                      <p className="mt-1 text-xs">HR and employee requests appear here.</p>
                    </div>
                  ) : (
                    <ul className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                      {pendingUsers.map((u: AuthUserDto) => (
                        <li
                          key={u.id}
                          className="space-y-2 rounded-[6px] border-[1.5px] border-[#2C6B67] bg-[#0B1717] p-3 text-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#F4F5EF]">{u.name}</p>
                              <p className="tabular-mono truncate text-xs text-[#B9D0CD]">
                                {u.email}
                              </p>
                            </div>
                            <StatusPill
                              tone={u.role === 'hr' ? 'highlight' : 'primary'}
                              icon={
                                u.role === 'hr' ? (
                                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                ) : undefined
                              }
                              label={ROLE_LABELS[u.role]}
                            />
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="leaf"
                              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() => decideMutation.mutate({ id: u.id, decision: 'approve' })}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              leftIcon={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() => decideMutation.mutate({ id: u.id, decision: 'reject' })}
                            >
                              Reject
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Quick decision queues */}
                  <div className="mt-auto grid grid-cols-1 gap-2 border-t border-[#265653] pt-3">
                    <Link
                      to="/leave"
                      className="flex items-center justify-between rounded-[6px] border border-[#2C6B67] bg-[#0B1717] px-3 py-2 text-sm text-[#F4F5EF] transition-colors hover:border-[#F2A900]"
                    >
                      <span>Leave requests</span>
                      <span className="tabular-mono font-bold text-[#F2A900]">
                        {data.kpis.pendingLeaveRequests}
                      </span>
                    </Link>
                    <Link
                      to="/attendance"
                      className="flex items-center justify-between rounded-[6px] border border-[#2C6B67] bg-[#0B1717] px-3 py-2 text-sm text-[#F4F5EF] transition-colors hover:border-[#F2A900]"
                    >
                      <span>Attendance corrections</span>
                      <span className="tabular-mono font-bold text-[#F2A900]">
                        {data.kpis.pendingCorrections}
                      </span>
                    </Link>
                  </div>
                </aside>
              </div>

              {/* Large KPI strip with honest real trend lines / proportional bars */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <MissionKpiCard
                  label="Headcount"
                  value={String(data.kpis.headcount)}
                  detail="Active employees"
                  accent="peacock"
                >
                  {data.headcountTrend.length >= 2 ? (
                    <div className="h-10 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data.headcountTrend}>
                          <Line
                            type="monotone"
                            dataKey="headcount"
                            stroke="#F2A900"
                            strokeWidth={2}
                            dot={false}
                            isAnimationActive={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : null}
                </MissionKpiCard>

                <MissionKpiCard
                  label="Attendance today"
                  value={`${data.kpis.attendanceRatePercent}%`}
                  detail={`${data.kpis.attendanceTodayCount} marked · P:${data.kpis.presentToday} L:${data.kpis.lateToday} R:${data.kpis.remoteToday}`}
                  accent="leaf"
                >
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C3B39]">
                    <div
                      className="h-full bg-[#6BC482]"
                      style={{ width: `${attendanceRatio}%` }}
                    />
                  </div>
                </MissionKpiCard>

                <MissionKpiCard
                  label="Pending approvals"
                  value={String(data.kpis.pendingApprovalsTotal)}
                  detail={`Acc:${data.kpis.pendingAccountRequests} Lv:${data.kpis.pendingLeaveRequests} Cor:${data.kpis.pendingCorrections}`}
                  accent="marigold"
                >
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#1C3B39]">
                    <div
                      className="bg-[#F2A900]"
                      style={{ width: `${(data.kpis.pendingAccountRequests / approvalCap) * 100}%` }}
                    />
                    <div
                      className="bg-[#5EC2B7]"
                      style={{ width: `${(data.kpis.pendingLeaveRequests / approvalCap) * 100}%` }}
                    />
                    <div
                      className="bg-[#E27B63]"
                      style={{ width: `${(data.kpis.pendingCorrections / approvalCap) * 100}%` }}
                    />
                  </div>
                </MissionKpiCard>

                <MissionKpiCard
                  label="Attrition"
                  value={`${data.kpis.attritionPercent}%`}
                  detail={`${data.kpis.offboardedCount} offboarded`}
                  accent="brick"
                >
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C3B39]">
                    <div
                      className="h-full bg-[#E27B63]"
                      style={{ width: `${Math.min(data.kpis.attritionPercent, 100)}%` }}
                    />
                  </div>
                </MissionKpiCard>

                <MissionKpiCard
                  label="Monthly payroll"
                  value={latestRun ? formatInr(latestRun.totalNet) : '—'}
                  detail={
                    payrollRunsQuery.isPending
                      ? 'Loading…'
                      : latestRun
                        ? `${latestRun.month}/${latestRun.year} · ${latestRun.status}`
                        : 'No payroll runs yet'
                  }
                  accent="marigold"
                >
                  {payrollSpark.length >= 2 ? (
                    <div className="h-10 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={payrollSpark}>
                          <Line
                            type="monotone"
                            dataKey="total"
                            stroke="#F2A900"
                            strokeWidth={2}
                            dot={false}
                            isAnimationActive={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : null}
                </MissionKpiCard>
              </div>
            </>
          ) : null}

          {view === 'mission' || view === 'charts' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <DarkChartCard title="Headcount trend (6 months)">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.headcountTrend}>
                      <CartesianGrid stroke="#1F4A47" strokeDasharray="3 3" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#D5E5E2' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#D5E5E2' }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="headcount"
                        stroke="#F2A900"
                        strokeWidth={2.5}
                        dot={{ fill: '#F2A900', stroke: '#0B1717', strokeWidth: 1.5, r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </DarkChartCard>

              <DarkChartCard title="Payroll run net totals (INR)">
                {payrollRunsQuery.isPending ? (
                  <Skeleton className="h-56 w-full bg-[#193836]" />
                ) : payrollSpark.length === 0 ? (
                  <div className="flex h-56 items-center justify-center text-sm text-[#B9D0CD]">
                    No payroll runs created yet.
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={payrollSpark}>
                        <CartesianGrid stroke="#1F4A47" strokeDasharray="3 3" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#D5E5E2' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#D5E5E2' }} />
                        <Tooltip />
                        <Bar dataKey="total" fill="#F2A900" stroke="#16201F" strokeWidth={1.5} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </DarkChartCard>

              <DarkChartCard title="Department split">
                {data.departmentSplit.length === 0 ? (
                  <div className="flex h-56 items-center justify-center text-sm text-[#B9D0CD]">
                    Assign employees to departments to populate this chart.
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.departmentSplit}>
                        <CartesianGrid stroke="#1F4A47" strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#D5E5E2' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#D5E5E2' }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#2A9D8F" stroke="#0B1717" strokeWidth={1.5} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </DarkChartCard>

              <DarkChartCard title="Leave pattern (days)">
                {data.leavePattern.length === 0 ? (
                  <div className="flex h-56 items-center justify-center text-sm text-[#B9D0CD]">
                    Approved or pending leave requests appear here.
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.leavePattern}>
                        <CartesianGrid stroke="#1F4A47" strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#D5E5E2' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#D5E5E2' }} />
                        <Tooltip />
                        <Bar dataKey="days" fill="#E9C46A" stroke="#0B1717" strokeWidth={1.5} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </DarkChartCard>
            </div>
          ) : null}

          {view === 'audit' ? (
            <div className="rounded-[8px] border-[1.5px] border-[#265653] bg-surface p-4 text-ink">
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
                  {
                    key: 'time',
                    header: 'Time (IST)',
                    mono: true,
                    render: (r) => formatDateTimeIst(r.createdAt),
                  },
                  {
                    key: 'role',
                    header: 'Actor',
                    render: (r) => <StatusPill tone="neutral" label={r.actorRole} />,
                  },
                  { key: 'action', header: 'Action', mono: true, render: (r) => r.action },
                  {
                    key: 'target',
                    header: 'Target',
                    mono: true,
                    render: (r) => `${r.targetType}${r.targetId ? `:${r.targetId.slice(-6)}` : ''}`,
                  },
                ]}
              />
            </div>
          ) : null}
        </div>
      </section>

      <AskAssistantWidget
        role="admin"
        accent="peacock"
        suggestedQuestions={[
          {
            label: 'What needs my approval?',
            localAnswer: () =>
              `You currently have ${data.kpis.pendingApprovalsTotal} pending item(s): ${data.kpis.pendingAccountRequests} account request(s), ${data.kpis.pendingLeaveRequests} leave request(s), and ${data.kpis.pendingCorrections} attendance correction(s).`,
          },
          {
            label: 'Who is absent or late today?',
            localAnswer: () =>
              `Today's attendance: ${data.kpis.attendanceTodayCount} marked (${data.kpis.attendanceRatePercent}%). Present: ${data.kpis.presentToday}, Late: ${data.kpis.lateToday}, Remote: ${data.kpis.remoteToday}, On leave: ${data.kpis.onLeaveToday}.`,
          },
          { label: 'Summarize our leave policy' },
        ]}
      />
    </div>
  );
}

function MissionKpiCard({
  label,
  value,
  detail,
  accent,
  children,
}: {
  label: string;
  value: string;
  detail: string;
  accent: 'peacock' | 'leaf' | 'marigold' | 'brick';
  children?: React.ReactNode;
}) {
  const bar = {
    peacock: 'bg-[#2A9D8F]',
    leaf: 'bg-[#6BC482]',
    marigold: 'bg-[#F2A900]',
    brick: 'bg-[#E27B63]',
  }[accent];

  return (
    <div className="flex flex-col justify-between overflow-hidden rounded-[8px] border-[1.5px] border-[#265653] bg-[#0F2221]">
      <div className={cn('h-1.5 w-full', bar)} />
      <div className="space-y-2 p-3.5">
        <p className="text-xs font-semibold tracking-wider text-[#B9D0CD] uppercase">{label}</p>
        <p className="tabular-mono text-2xl font-bold text-[#F4F5EF]">{value}</p>
        {children}
        <p className="tabular-mono text-xs text-[#9BBAB6]">{detail}</p>
      </div>
    </div>
  );
}

function DarkChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-[8px] border-[1.5px] border-[#265653] bg-[#0F2221] p-4">
      <h3 className="font-display text-xs font-bold tracking-wider text-[#F2A900] uppercase">
        {title}
      </h3>
      {children}
    </div>
  );
}
