import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Ticket,
  Users,
  XCircle,
} from 'lucide-react';
import {
  formatDateIst,
  type AuthUserDto,
  type PeopleDeskPersonChipDto,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { dashboardApi } from '@/lib/dashboardApi';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FolderTabs,
  InlineBanner,
  Input,
  PaperCard,
  Skeleton,
  StatusPill,
  useToast,
} from '@/components/ui';
import { OfficeFloorMap } from './OfficeFloorMap';

export function PeopleDeskView() {
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteDept, setInviteDept] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);

  const deskQuery = useQuery({
    queryKey: ['dashboard', 'people-desk'],
    queryFn: dashboardApi.peopleDesk,
  });
  const pendingQuery = useQuery({
    queryKey: ['users', 'pending'],
    queryFn: dashboardApi.pendingUsers,
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      dashboardApi.decideUser(id, decision),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['users', 'pending'] });
      void qc.invalidateQueries({ queryKey: ['dashboard', 'people-desk'] });
      pushToast({
        tone: vars.decision === 'approve' ? 'success' : 'info',
        title: vars.decision === 'approve' ? 'Employee pass approved' : 'Request rejected',
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Action failed',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      dashboardApi.createInvite({
        email: inviteEmail.trim() || undefined,
        department: inviteDept.trim() || undefined,
        maxUses: 1,
        expiresInDays: 7,
      }),
    onSuccess: (res) => {
      setGeneratedCode(res.code);
      setInviteEmail('');
      setInviteDept('');
      pushToast({ tone: 'success', title: 'Employee invite generated' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Invite failed',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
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
            HR · People Desk
          </p>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Today&apos;s people pulse
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/leave">
            <Button variant="highlight" size="sm" leftIcon={<Ticket className="h-3.5 w-3.5" aria-hidden="true" />}>
              Leave Queue
            </Button>
          </Link>
          <Link to="/employees">
            <Button variant="secondary" size="sm" leftIcon={<Users className="h-3.5 w-3.5" aria-hidden="true" />}>
              Directory &amp; CSV
            </Button>
          </Link>
        </div>
      </div>

      {/* Today Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StripStat label="Absentees" count={d.todayStrip.absenteesCount} tone="brick" />
        <StripStat label="Late arrivals" count={d.todayStrip.lateArrivalsCount} tone="marigold" />
        <StripStat label="Pending reqs" count={d.todayStrip.pendingRequestsCount} tone="peacock" />
        <StripStat label="Birthdays" count={d.todayStrip.birthdaysCount} tone="leaf" />
        <StripStat label="Anniversaries" count={d.todayStrip.anniversariesCount} tone="leaf" />
        <StripStat label="Probation ≤30d" count={d.todayStrip.probationEndingCount} tone="marigold" />
      </div>

      <FolderTabs
        ariaLabel="People desk sections"
        items={[
          {
            id: 'today',
            label: 'Today Details',
            content: (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                <ChipList title="Not checked in / Absent" items={d.absentees} empty="Everyone active is accounted for." />
                <ChipList title="Late arrivals" items={d.lateArrivals} empty="No late arrivals today." />
                <ChipList title="Probation ending (30d)" items={d.probationEnding} empty="No probations ending soon." />
                <ChipList title="Birthdays today" items={d.birthdays} empty="No birthdays today." />
                <ChipList title="Work anniversaries" items={d.anniversaries} empty="No anniversaries today." />
              </div>
            ),
          },
          {
            id: 'calendar',
            label: 'Team Leave (30d)',
            badge: d.upcomingLeaves.length || undefined,
            content: d.upcomingLeaves.length === 0 ? (
              <EmptyState title="No upcoming team leave" description="Pending and approved requests in the next 30 days appear here." />
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {d.upcomingLeaves.map((lv) => (
                  <div
                    key={lv.id}
                    className="flex items-center justify-between gap-2 rounded-[6px] border-[1.5px] border-border-strong bg-surface p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{lv.employeeName}</p>
                      <p className="tabular-mono text-xs text-ink-muted">
                        {lv.leaveTypeCode} · {formatDateIst(`${lv.startDateKey}T06:00:00Z`)} →{' '}
                        {formatDateIst(`${lv.endDateKey}T06:00:00Z`)} ({lv.daysCount}d)
                      </p>
                    </div>
                    <StatusPill tone={lv.status === 'approved' ? 'success' : 'highlight'} label={lv.status} />
                  </div>
                ))}
              </div>
            ),
          },
          {
            id: 'join-requests',
            label: 'Employee Requests & Invites',
            badge: (pendingQuery.data?.length ?? 0) || undefined,
            content: (
              <div className="space-y-5">
                <PaperCard padding="sm" accent="peacock" header={<span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase"><KeyRound className="h-3.5 w-3.5" aria-hidden="true" />Issue Employee Invite Code</span>}>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Input
                      placeholder="Lock to email (optional)"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                    />
                    <Input
                      placeholder="Department (optional)"
                      value={inviteDept}
                      onChange={(e) => setInviteDept(e.target.value)}
                    />
                    <Button
                      variant="primary"
                      loading={inviteMutation.isPending}
                      onClick={() => inviteMutation.mutate()}
                    >
                      Generate invite
                    </Button>
                  </div>
                  {generatedCode ? (
                    <div className="mt-3">
                      <InlineBanner tone="success" title="Share this one-time employee invite code">
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <code className="tabular-mono text-sm font-bold text-ink">{generatedCode}</code>
                          <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => {
                              void navigator.clipboard?.writeText(generatedCode);
                              pushToast({ tone: 'info', title: 'Invite code copied' });
                            }}
                          >
                            Copy
                          </Button>
                        </div>
                      </InlineBanner>
                    </div>
                  ) : null}
                </PaperCard>

                <DataTable<AuthUserDto>
                  caption="Pending employee join requests"
                  rows={pendingQuery.data ?? []}
                  rowKey={(r) => r.id}
                  loading={pendingQuery.isPending}
                  emptyTitle="No pending employee requests"
                  emptyDescription="HR account requests are visible only to Admin."
                  columns={[
                    { key: 'name', header: 'Name', render: (r) => r.name },
                    { key: 'email', header: 'Email', mono: true, render: (r) => r.email },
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
              </div>
            ),
          },
          {
            id: 'floor',
            label: 'Floor Map',
            content: <OfficeFloorMap rooms={d.rooms} />,
          },
        ]}
      />
    </div>
  );
}

function StripStat({
  label,
  count,
  tone,
}: {
  label: string;
  count: number;
  tone: 'brick' | 'marigold' | 'peacock' | 'leaf';
}) {
  return (
    <PaperCard accent={tone} padding="sm" shadow="xs">
      <p className="text-[11px] font-semibold text-ink-muted uppercase">{label}</p>
      <p className="tabular-mono mt-1 text-2xl font-bold text-ink">{count}</p>
    </PaperCard>
  );
}

function ChipList({
  title,
  items,
  empty,
}: {
  title: string;
  items: PeopleDeskPersonChipDto[];
  empty: string;
}) {
  return (
    <PaperCard padding="sm" shadow="none" header={<span className="text-xs font-bold uppercase">{title}</span>}>
      {items.length === 0 ? (
        <p className="text-xs text-ink-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-border-subtle text-xs">
          {items.slice(0, 8).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
              <Link to={`/employees/${p.id}`} className="truncate font-semibold text-peacock-text hover:underline">
                {p.fullName}
              </Link>
              <span className="tabular-mono shrink-0 text-ink-muted">{p.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </PaperCard>
  );
}
