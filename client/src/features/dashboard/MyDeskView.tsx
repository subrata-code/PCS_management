import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  GitFork,
  Milestone,
  Ticket,
} from 'lucide-react';
import { formatDateIst, formatTimeIst, type OrgNodeDto } from '@office-pulse/shared';
import { dashboardApi } from '@/lib/dashboardApi';
import {
  Button,
  EmptyState,
  ErrorState,
  FolderTabs,
  InlineBanner,
  PaperCard,
  Skeleton,
  StatusPill,
  TicketCard,
} from '@/components/ui';

export function MyDeskView() {
  const deskQuery = useQuery({
    queryKey: ['dashboard', 'my-desk'],
    queryFn: dashboardApi.myDesk,
  });

  if (deskQuery.isPending) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (deskQuery.isError) {
    return <ErrorState message={deskQuery.error.message} onRetry={() => void deskQuery.refetch()} />;
  }

  const d = deskQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="tabular-mono text-xs font-bold tracking-wider text-peacock-text uppercase">
            My Desk
          </p>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {d.employee ? d.employee.fullName : 'Welcome to your desk'}
          </h1>
          {d.employee ? (
            <p className="mt-0.5 text-sm text-ink-muted">
              {d.employee.designationName || 'Member'} · {d.employee.departmentName || 'General'} ·{' '}
              <span className="tabular-mono">{d.employee.employeeCode}</span>
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/attendance">
            <Button variant="leaf" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}>
              Check in / Attendance
            </Button>
          </Link>
          <Link to="/leave">
            <Button variant="highlight" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}>
              Apply Leave
            </Button>
          </Link>
        </div>
      </div>

      {!d.hasProfile ? (
        <InlineBanner tone="warning" title="Employee folder not linked yet">
          Ask HR or Admin to add your employee record in Directory (matching your work email) to see
          live attendance, leave balance tickets, and your journey timeline.
        </InlineBanner>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <PaperCard
            accent="leaf"
            header={
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                <Clock className="h-3.5 w-3.5 text-peacock-text" aria-hidden="true" />
                Today&apos;s Attendance
              </span>
            }
          >
            {d.todayAttendance?.checkInAt ? (
              <div className="space-y-1.5">
                <StatusPill
                  tone={d.todayAttendance.isOnBreak ? 'highlight' : 'success'}
                  label={
                    d.todayAttendance.checkOutAt
                      ? 'Checked out'
                      : d.todayAttendance.isOnBreak
                        ? 'On break'
                        : String(d.todayAttendance.status)
                  }
                />
                <p className="tabular-mono text-xs text-ink-muted">
                  In: {formatTimeIst(d.todayAttendance.checkInAt)}
                  {d.todayAttendance.checkOutAt
                    ? ` · Out: ${formatTimeIst(d.todayAttendance.checkOutAt)}`
                    : ''}
                </p>
                <p className="tabular-mono text-lg font-bold text-ink">
                  {Math.floor(d.todayAttendance.totalWorkedMinutes / 60)}h{' '}
                  {d.todayAttendance.totalWorkedMinutes % 60}m
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-ink-muted">Not checked in yet today.</p>
                <Link to="/attendance">
                  <Button variant="primary" size="sm">Open hold-to-check-in</Button>
                </Link>
              </div>
            )}
          </PaperCard>

          <PaperCard
            accent="peacock"
            className="md:col-span-2"
            header={
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                <Ticket className="h-3.5 w-3.5 text-peacock-text" aria-hidden="true" />
                Leave Tickets
              </span>
            }
          >
            {d.leaveBalances.length === 0 ? (
              <p className="text-sm text-ink-muted">No leave types configured yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {d.leaveBalances.slice(0, 3).map((b) => (
                  <TicketCard
                    key={b.id}
                    title={b.leaveTypeName}
                    code={b.leaveTypeCode}
                    value={b.paid ? b.available : '∞'}
                    unit={b.paid ? 'days left' : 'unpaid'}
                    accent={b.paid ? 'peacock' : 'marigold'}
                  />
                ))}
              </div>
            )}
          </PaperCard>
        </div>
      )}

      <FolderTabs
        ariaLabel="My desk details"
        items={[
          {
            id: 'journey',
            label: 'My Journey',
            icon: <Milestone className="h-3.5 w-3.5" aria-hidden="true" />,
            content: d.journey.length === 0 ? (
              <EmptyState title="No milestones yet" description="Joining, probation, promotions, and awards appear here." />
            ) : (
              <ol className="space-y-3 border-l-2 border-peacock pl-4">
                {d.journey.map((m) => (
                  <li key={m.id} className="relative">
                    <span className="absolute top-1 -left-[23px] h-3 w-3 rounded-full border-[1.5px] border-border-strong bg-marigold" />
                    <p className="tabular-mono text-xs text-ink-muted">
                      {formatDateIst(`${m.dateKey}T06:00:00Z`)}
                    </p>
                    <p className="font-display text-sm font-bold text-ink">{m.title}</p>
                    <p className="text-xs text-ink-muted">{m.detail}</p>
                  </li>
                ))}
              </ol>
            ),
          },
          {
            id: 'org-tree',
            label: 'Org Tree (Work Details)',
            icon: <GitFork className="h-3.5 w-3.5" aria-hidden="true" />,
            content: <SimpleOrgTree nodes={d.orgTree} />,
          },
          {
            id: 'holidays',
            label: 'Upcoming Holidays',
            icon: <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />,
            content: d.upcomingHolidays.length === 0 ? (
              <EmptyState title="No upcoming holidays" description="Holidays added in Company Setup appear here." />
            ) : (
              <ul className="divide-y divide-border-subtle text-sm">
                {d.upcomingHolidays.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="font-semibold text-ink">{h.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-mono text-xs text-ink-muted">
                        {formatDateIst(`${h.dateKey}T06:00:00Z`)}
                      </span>
                      <StatusPill
                        tone={h.optional ? 'highlight' : 'success'}
                        label={h.optional ? 'Optional' : 'Holiday'}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ),
          },
        ]}
      />
    </div>
  );
}

function SimpleOrgTree({ nodes }: { nodes: OrgNodeDto[] }) {
  if (nodes.length === 0) {
    return (
      <EmptyState
        title="No directory members yet"
        description="Once employees are added, reporting relationships appear here (work details only)."
      />
    );
  }

  const byId = new Set(nodes.map((n) => n.id));
  const childrenByMgr = new Map<string, OrgNodeDto[]>();
  const roots: OrgNodeDto[] = [];

  for (const n of nodes) {
    if (n.reportingManagerId && byId.has(n.reportingManagerId)) {
      const list = childrenByMgr.get(n.reportingManagerId) ?? [];
      list.push(n);
      childrenByMgr.set(n.reportingManagerId, list);
    } else {
      roots.push(n);
    }
  }

  const renderBranch = (node: OrgNodeDto, depth: number) => {
    if (depth > 5) return null;
    const kids = childrenByMgr.get(node.id) ?? [];
    return (
      <li key={node.id} className="space-y-2">
        <Link
          to={`/employees/${node.id}`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[1.5px] border-border-strong bg-surface px-3 py-2 shadow-paper-xs hover:bg-surface-hover"
        >
          <div>
            <p className="font-display text-sm font-bold text-ink">{node.fullName}</p>
            <p className="text-xs text-ink-muted">
              {node.designationName || 'Member'} · {node.departmentName || 'General'}
            </p>
          </div>
          <span className="tabular-mono rounded-[3px] border border-border-subtle bg-surface-sunk px-2 py-0.5 text-[10px] font-semibold">
            {node.employeeCode}
          </span>
        </Link>
        {kids.length > 0 ? (
          <ul className="ml-5 space-y-2 border-l-2 border-border-subtle pl-4">
            {kids.map((k) => renderBranch(k, depth + 1))}
          </ul>
        ) : null}
      </li>
    );
  };

  return <ul className="space-y-3">{roots.map((r) => renderBranch(r, 0))}</ul>;
}
