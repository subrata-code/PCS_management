import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowUpRight,
  Building2,
  Check,
  History,
  Inbox,
  LayoutGrid,
  Users,
  X,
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
import { DataTable, ErrorState, Skeleton, StatusPill, useToast } from '@/components/ui';
import { AskAssistantWidget } from './AskAssistantWidget';
import { OfficeFloorMap } from './OfficeFloorMap';

type RailView = 'overview' | 'charts' | 'audit';

/**
 * Admin Dashboard — Executive Control (Atrium-inspired)
 * Sleek dark graphite-peacock surface, hairline borders, calm typography,
 * slim left icon rail, live room presence + 1-click decision stack.
 */
export function ControlRoomView() {
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const [view, setView] = useState<RailView>('overview');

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
      <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0E1212] p-6">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Skeleton className="h-72 w-full rounded-xl bg-white/[0.06] xl:col-span-2" />
          <Skeleton className="h-72 w-full rounded-xl bg-white/[0.06]" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl bg-white/[0.06]" />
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
      id: 'overview',
      label: 'Overview',
      icon: LayoutGrid,
      active: view === 'overview',
      onClick: () => setView('overview'),
    },
    {
      id: 'approvals',
      label: 'Decisions',
      icon: Inbox,
      badge: data.kpis.pendingApprovalsTotal || undefined,
      onClick: () => {
        setView('overview');
        setTimeout(
          () => document.getElementById('exec-decisions')?.scrollIntoView({ behavior: 'smooth' }),
          40,
        );
      },
    },
    {
      id: 'charts',
      label: 'Analytics',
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
    { id: 'setup', label: 'Company Setup', icon: Building2, to: '/company-setup' },
    { id: 'directory', label: 'Directory', icon: Users, to: '/employees' },
  ];

  const attendancePct = Math.min(Math.max(data.kpis.attendanceRatePercent, 0), 100);
  const approvalCap = Math.max(data.kpis.pendingApprovalsTotal, 1);

  return (
    <div className="w-full flex-1 pb-16">
      <section
        aria-label="Admin Executive Control"
        className="flex w-full flex-col text-[#F2F4F3] md:flex-row"
      >
        {/* Slim minimal left rail */}
        <nav
          aria-label="Executive navigation"
          className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-white/[0.07] bg-[#0B0F0F] p-2.5 md:w-[68px] md:flex-col md:items-center md:overflow-visible md:border-r md:border-b-0 md:py-5"
        >
          {railItems.map((item) => {
            const Icon = item.icon;
            const cls = cn(
              'group relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2A9D8F]',
              item.active
                ? 'bg-white/[0.12] text-[#F2F4F3]'
                : 'text-[#8B9A97] hover:bg-white/[0.06] hover:text-[#E8EEEC]',
            );
            const inner = (
              <>
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                {item.badge ? (
                  <span className="tabular-mono absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E5A93B] px-1 text-[9px] font-bold text-[#141717]">
                    {item.badge}
                  </span>
                ) : null}
                <span className="pointer-events-none absolute left-13 z-30 hidden rounded-lg border border-white/10 bg-[#1B2121] px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[#F2F4F3] opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 md:block">
                  {item.label}
                </span>
              </>
            );
            return item.to ? (
              <Link key={item.id} to={item.to} aria-label={item.label} className={cls}>
                {inner}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={item.active ? 'page' : undefined}
                onClick={item.onClick}
                className={cls}
              >
                {inner}
              </button>
            );
          })}
        </nav>

        {/* Main executive canvas */}
        <div className="flex-1 space-y-6 p-5 sm:p-7">
          {/* Calm header */}
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-2 text-xs font-medium text-[#8B9A97]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2A9D8F]" aria-hidden="true" />
                Executive Control · {data.dateKey}
              </p>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F5F7F6] sm:text-3xl">
                {view === 'overview'
                  ? 'Overview'
                  : view === 'charts'
                    ? 'Analytics'
                    : 'Audit trail'}
              </h1>
            </div>
            <Link
              to="/payroll"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2F4F3] px-4 py-2 text-sm font-medium text-[#111515] transition-colors hover:bg-white"
            >
              <span>Review payroll</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </header>

          {view === 'overview' ? (
            <>
              {/* Hero bento: Floor Map + Decision Stack */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.75fr)_minmax(310px,1fr)]">
                <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#131717] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold text-[#F2F4F3]">
                      Live department presence
                    </h2>
                    <span className="tabular-mono text-xs text-[#8B9A97]">
                      {data.rooms.length} departments · {data.kpis.headcount} active
                    </span>
                  </div>
                  <OfficeFloorMap rooms={data.rooms} theme="dark" />
                </div>

                <aside
                  id="exec-decisions"
                  aria-label="Needs your decision"
                  className="flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-[#131717] p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold text-[#F2F4F3]">
                      Needs your decision
                    </h2>
                    <span className="tabular-mono rounded-full bg-[#E5A93B]/15 px-2.5 py-0.5 text-xs font-semibold text-[#E5A93B]">
                      {data.kpis.pendingApprovalsTotal}
                    </span>
                  </div>

                  {pendingQuery.isPending ? (
                    <div className="space-y-2.5">
                      <Skeleton className="h-16 w-full rounded-xl bg-white/[0.06]" />
                      <Skeleton className="h-16 w-full rounded-xl bg-white/[0.06]" />
                    </div>
                  ) : pendingQuery.isError ? (
                    <ErrorState
                      message={pendingQuery.error.message}
                      onRetry={() => void pendingQuery.refetch()}
                    />
                  ) : pendingUsers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 bg-[#0E1212] p-4 text-sm text-[#8B9A97]">
                      <p className="font-medium text-[#E8EEEC]">All caught up</p>
                      <p className="mt-1 text-xs">
                        Pending HR and employee signup requests will appear here.
                      </p>
                    </div>
                  ) : (
                    <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {pendingUsers.map((u: AuthUserDto) => (
                        <li
                          key={u.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#171C1C] p-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#F2F4F3]">{u.name}</p>
                            <p className="tabular-mono truncate text-xs text-[#8B9A97]">
                              {ROLE_LABELS[u.role]} · {u.email}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Approve ${u.name}`}
                              onClick={() => decideMutation.mutate({ id: u.id, decision: 'approve' })}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#2A9D8F]/20 text-[#5EC2B7] transition-colors hover:bg-[#2A9D8F] hover:text-[#0B1413]"
                            >
                              <Check className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Reject ${u.name}`}
                              onClick={() => decideMutation.mutate({ id: u.id, decision: 'reject' })}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400 transition-colors hover:bg-rose-500 hover:text-white"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-auto space-y-2 border-t border-white/[0.07] pt-3">
                    <Link
                      to="/leave"
                      className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#171C1C] px-3.5 py-2.5 text-sm text-[#D4DFDD] transition-colors hover:border-white/20 hover:text-white"
                    >
                      <span>Pending leave requests</span>
                      <span className="tabular-mono text-xs font-semibold text-[#E5A93B]">
                        {data.kpis.pendingLeaveRequests}
                      </span>
                    </Link>
                    <Link
                      to="/attendance"
                      className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#171C1C] px-3.5 py-2.5 text-sm text-[#D4DFDD] transition-colors hover:border-white/20 hover:text-white"
                    >
                      <span>Attendance corrections</span>
                      <span className="tabular-mono text-xs font-semibold text-[#E5A93B]">
                        {data.kpis.pendingCorrections}
                      </span>
                    </Link>
                  </div>
                </aside>
              </div>

              {/* Refined KPI strip */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <ExecKpi
                  label="Headcount"
                  value={String(data.kpis.headcount)}
                  sub="Active employees"
                >
                  {data.headcountTrend.length >= 2 ? (
                    <div className="h-9 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data.headcountTrend}>
                          <Area
                            type="monotone"
                            dataKey="headcount"
                            stroke="#2A9D8F"
                            strokeWidth={1.75}
                            fill="#2A9D8F"
                            fillOpacity={0.14}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : null}
                </ExecKpi>

                <ExecKpi
                  label="Attendance today"
                  value={`${data.kpis.attendanceRatePercent}%`}
                  sub={`${data.kpis.presentToday} in · ${data.kpis.lateToday} late · ${data.kpis.remoteToday} remote`}
                >
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-emerald-400"
                      style={{ width: `${attendancePct}%` }}
                    />
                  </div>
                </ExecKpi>

                <ExecKpi
                  label="Pending queue"
                  value={String(data.kpis.pendingApprovalsTotal)}
                  sub={`${data.kpis.pendingAccountRequests} acc · ${data.kpis.pendingLeaveRequests} lv · ${data.kpis.pendingCorrections} cor`}
                >
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="bg-[#E5A93B]"
                      style={{ width: `${(data.kpis.pendingAccountRequests / approvalCap) * 100}%` }}
                    />
                    <div
                      className="bg-[#2A9D8F]"
                      style={{ width: `${(data.kpis.pendingLeaveRequests / approvalCap) * 100}%` }}
                    />
                    <div
                      className="bg-rose-400"
                      style={{ width: `${(data.kpis.pendingCorrections / approvalCap) * 100}%` }}
                    />
                  </div>
                </ExecKpi>

                <ExecKpi
                  label="Attrition"
                  value={`${data.kpis.attritionPercent}%`}
                  sub={`${data.kpis.offboardedCount} offboarded`}
                >
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-rose-400"
                      style={{ width: `${Math.min(data.kpis.attritionPercent, 100)}%` }}
                    />
                  </div>
                </ExecKpi>

                <ExecKpi
                  label="Latest payroll"
                  value={latestRun ? formatInr(latestRun.totalNet) : '—'}
                  sub={
                    payrollRunsQuery.isPending
                      ? 'Loading…'
                      : latestRun
                        ? `${latestRun.month}/${latestRun.year} · ${latestRun.status}`
                        : 'No runs yet'
                  }
                >
                  {payrollSpark.length >= 2 ? (
                    <div className="h-9 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={payrollSpark}>
                          <Area
                            type="monotone"
                            dataKey="total"
                            stroke="#E5A93B"
                            strokeWidth={1.75}
                            fill="#E5A93B"
                            fillOpacity={0.14}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : null}
                </ExecKpi>
              </div>
            </>
          ) : null}

          {view === 'overview' || view === 'charts' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <ChartPanel title="Headcount trend" subtitle="Last 6 months">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.headcountTrend}>
                      <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: '#8B9A97' }}
                      />
                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: '#8B9A97' }}
                      />
                      <Tooltip
                        contentStyle={{
                          background: '#171C1C',
                          border: '1px solid rgba(255,255,255,0.12)',
                          borderRadius: 10,
                          color: '#F2F4F3',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="headcount"
                        stroke="#2A9D8F"
                        strokeWidth={2}
                        fill="#2A9D8F"
                        fillOpacity={0.16}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </ChartPanel>

              <ChartPanel title="Payroll net totals" subtitle="Per run (INR)">
                {payrollRunsQuery.isPending ? (
                  <Skeleton className="h-52 w-full rounded-xl bg-white/[0.06]" />
                ) : payrollSpark.length === 0 ? (
                  <div className="flex h-52 items-center justify-center text-sm text-[#8B9A97]">
                    No payroll runs created yet.
                  </div>
                ) : (
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={payrollSpark}>
                        <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#8B9A97' }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#8B9A97' }}
                        />
                        <Tooltip
                          contentStyle={{
                            background: '#171C1C',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: 10,
                            color: '#F2F4F3',
                          }}
                        />
                        <Bar dataKey="total" fill="#E5A93B" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </ChartPanel>

              <ChartPanel title="Department split" subtitle="Active headcount">
                {data.departmentSplit.length === 0 ? (
                  <div className="flex h-52 items-center justify-center text-sm text-[#8B9A97]">
                    Assign employees to departments to populate this chart.
                  </div>
                ) : (
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.departmentSplit}>
                        <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                        <XAxis
                          dataKey="name"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#8B9A97' }}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#8B9A97' }}
                        />
                        <Tooltip
                          contentStyle={{
                            background: '#171C1C',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: 10,
                            color: '#F2F4F3',
                          }}
                        />
                        <Bar dataKey="count" fill="#2A9D8F" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </ChartPanel>

              <ChartPanel title="Leave pattern" subtitle="Approved & pending days">
                {data.leavePattern.length === 0 ? (
                  <div className="flex h-52 items-center justify-center text-sm text-[#8B9A97]">
                    Leave activity will appear here once submitted.
                  </div>
                ) : (
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.leavePattern}>
                        <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                        <XAxis
                          dataKey="name"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#8B9A97' }}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#8B9A97' }}
                        />
                        <Tooltip
                          contentStyle={{
                            background: '#171C1C',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: 10,
                            color: '#F2F4F3',
                          }}
                        />
                        <Bar dataKey="days" fill="#5EC2B7" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </ChartPanel>
            </div>
          ) : null}

          {view === 'audit' ? (
            <div className="rounded-2xl border border-white/[0.08] bg-white p-4 text-[#171717] dark:bg-[#131717] dark:text-[#F2F4F3]">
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
              `You have ${data.kpis.pendingApprovalsTotal} pending item(s): ${data.kpis.pendingAccountRequests} account request(s), ${data.kpis.pendingLeaveRequests} leave request(s), and ${data.kpis.pendingCorrections} attendance correction(s).`,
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

function ExecKpi({
  label,
  value,
  sub,
  children,
}: {
  label: string;
  value: string;
  sub: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-[#131717] p-4">
      <p className="text-xs font-medium text-[#8B9A97]">{label}</p>
      <p className="tabular-mono text-2xl font-semibold tracking-tight text-[#F5F7F6]">{value}</p>
      {children}
      <p className="tabular-mono text-[11px] text-[#7D8C89]">{sub}</p>
    </div>
  );
}

function ChartPanel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#131717] p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-[#F2F4F3]">{title}</h3>
        <span className="text-xs text-[#7D8C89]">{subtitle}</span>
      </div>
      {children}
    </div>
  );
}
