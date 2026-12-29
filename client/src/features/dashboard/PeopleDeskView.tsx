import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  Copy,
  Gift,
  GripVertical,
  IdCard,
  KeyRound,
  LayoutGrid,
  Table2,
  Ticket,
  UserX,
  Users,
  XCircle,
} from 'lucide-react';
import {
  CANDIDATE_STAGE_LABELS,
  formatDateIst,
  type AuthUserDto,
  type CandidateDto,
  type CandidateStage,
  type EmployeeDirectoryDto,
  type LeaveRequestDto,
  type PeopleDeskPersonChipDto,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { dashboardApi } from '@/lib/dashboardApi';
import { recruitmentApi } from '@/lib/operationsApi';
import { employeesApi } from '@/lib/orgApi';
import { leaveApi } from '@/lib/workforceApi';
import { cn } from '@/lib/cn';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FolderTabs,
  InlineBanner,
  Input,
  Modal,
  PaperCard,
  RubberStamp,
  Select,
  Skeleton,
  StatusPill,
  useToast,
} from '@/components/ui';
import { AskAssistantWidget } from './AskAssistantWidget';
import { OfficeFloorMap } from './OfficeFloorMap';

const BOARD_STAGES: CandidateStage[] = ['applied', 'screening', 'interview', 'offer', 'joined'];

/**
 * HR Dashboard — "People Studio"
 * Mood: Warm light Chalk (#F7F7F2) with Brick (#B83A20) accents.
 * Navigation: Folder-style Manila tabs across the top.
 * Hero: 4-column "Today" board (Absent, Late, Leave requests with rubber stamp, Celebrations).
 */
export function PeopleDeskView() {
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteDept, setInviteDept] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);

  const [empView, setEmpView] = useState<'cards' | 'table'>('cards');
  const [empSearch, setEmpSearch] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);

  const [stampedLeave, setStampedLeave] = useState<Record<string, 'approved' | 'rejected'>>({});
  const [dragCandId, setDragCandId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CandidateStage | null>(null);

  const deskQuery = useQuery({
    queryKey: ['dashboard', 'people-desk'],
    queryFn: dashboardApi.peopleDesk,
  });
  const pendingUsersQuery = useQuery({
    queryKey: ['users', 'pending'],
    queryFn: dashboardApi.pendingUsers,
  });
  const pendingLeavesQuery = useQuery({
    queryKey: ['leave', 'requests', 'pending'],
    queryFn: () => leaveApi.listRequests({ status: 'pending' }),
  });
  const employeesQuery = useQuery({
    queryKey: ['employees', empSearch],
    queryFn: () => employeesApi.list({ search: empSearch || undefined }),
  });
  const empProfileQuery = useQuery({
    queryKey: ['employee', selectedEmpId],
    queryFn: () => employeesApi.get(selectedEmpId!),
    enabled: Boolean(selectedEmpId),
  });
  const candidatesQuery = useQuery({
    queryKey: ['recruitment', 'candidates'],
    queryFn: recruitmentApi.candidates,
  });

  const decideUserMutation = useMutation({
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

  const decideLeaveMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      leaveApi.decide(id, decision),
    onSuccess: (_res, vars) => {
      setStampedLeave((prev) => ({
        ...prev,
        [vars.id]: vars.decision === 'approve' ? 'approved' : 'rejected',
      }));
      setTimeout(() => {
        void qc.invalidateQueries({ queryKey: ['leave', 'requests', 'pending'] });
        void qc.invalidateQueries({ queryKey: ['dashboard', 'people-desk'] });
      }, 360);
      pushToast({
        tone: vars.decision === 'approve' ? 'success' : 'info',
        title: vars.decision === 'approve' ? 'Leave approved' : 'Leave rejected',
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not update leave',
        description: err instanceof ApiClientError ? err.message : 'Self-approval is blocked.',
      }),
  });

  const moveCandidateMutation = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: CandidateStage }) =>
      recruitmentApi.updateCandidate(id, { stage }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recruitment', 'candidates'] });
      pushToast({ tone: 'info', title: 'Candidate moved' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Move failed',
        description: err instanceof ApiClientError ? err.message : 'Could not update stage.',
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
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-64 w-full" />
          ))}
        </div>
      </div>
    );
  }
  if (deskQuery.isError) {
    return <ErrorState message={deskQuery.error.message} onRetry={() => void deskQuery.refetch()} />;
  }

  const d = deskQuery.data;
  const pendingLeaves = pendingLeavesQuery.data ?? [];
  const employees = employeesQuery.data ?? [];
  const candidates = candidatesQuery.data?.candidates ?? [];
  const celebrations = [...d.birthdays, ...d.anniversaries, ...d.probationEnding];

  return (
    <div className="pb-20">
      <section
        aria-label="HR People Studio"
        className="space-y-5 rounded-[10px] border-[1.5px] border-border-strong bg-[#F7F7F2] p-4 text-[#16201F] shadow-paper-md sm:p-6 dark:bg-surface dark:text-ink"
      >
        {/* Warm studio header */}
        <div className="flex flex-wrap items-end justify-between gap-3 border-b-[1.5px] border-brick/40 pb-4">
          <div>
            <p className="tabular-mono text-xs font-bold tracking-widest text-brick-text uppercase">
              HR · People Studio
            </p>
            <h1 className="font-display text-2xl font-bold text-[#16201F] sm:text-3xl dark:text-ink">
              People operations board
            </h1>
          </div>
          <Link to="/leave">
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Ticket className="h-4 w-4" aria-hidden="true" />}
            >
              Open leave queue
            </Button>
          </Link>
        </div>

        {/* Folder-style top tabs */}
        <FolderTabs
          ariaLabel="People Studio sections"
          defaultTabId="today"
          items={[
            {
              id: 'today',
              label: 'Today',
              icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />,
              badge: d.todayStrip.pendingRequestsCount || undefined,
              content: (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {/* Column 1: Absent */}
                  <TodayColumn
                    title="Absent"
                    count={d.todayStrip.absenteesCount}
                    accent="brick"
                    icon={<UserX className="h-4 w-4" aria-hidden="true" />}
                  >
                    <PersonChips
                      items={d.absentees}
                      empty="Everyone active is accounted for."
                      onOpen={(id) => setSelectedEmpId(id)}
                    />
                  </TodayColumn>

                  {/* Column 2: Late */}
                  <TodayColumn
                    title="Late"
                    count={d.todayStrip.lateArrivalsCount}
                    accent="marigold"
                    icon={<CalendarClock className="h-4 w-4" aria-hidden="true" />}
                  >
                    <PersonChips
                      items={d.lateArrivals}
                      empty="No late arrivals today."
                      onOpen={(id) => setSelectedEmpId(id)}
                    />
                  </TodayColumn>

                  {/* Column 3: Leave requests with rubber-stamp animation */}
                  <TodayColumn
                    title="Leave requests"
                    count={pendingLeaves.length}
                    accent="brick"
                    icon={<Ticket className="h-4 w-4" aria-hidden="true" />}
                  >
                    {pendingLeavesQuery.isPending ? (
                      <Skeleton className="h-24 w-full" />
                    ) : pendingLeavesQuery.isError ? (
                      <ErrorState
                        message={pendingLeavesQuery.error.message}
                        onRetry={() => void pendingLeavesQuery.refetch()}
                      />
                    ) : pendingLeaves.length === 0 ? (
                      <p className="text-sm text-ink-muted">No pending leave requests.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {pendingLeaves.slice(0, 6).map((lv: LeaveRequestDto) => {
                          const stamped = stampedLeave[lv.id];
                          return (
                            <li
                              key={lv.id}
                              className="relative overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface p-3"
                            >
                              {stamped ? (
                                <motion.div
                                  initial={{ scale: 1.5, opacity: 0, rotate: -14 }}
                                  animate={{ scale: 1, opacity: 1, rotate: -8 }}
                                  transition={{ duration: 0.28 }}
                                  className="pointer-events-none absolute top-2 right-2 z-10"
                                >
                                  <RubberStamp
                                    label={stamped === 'approved' ? 'Approved' : 'Rejected'}
                                    tone={stamped === 'approved' ? 'leaf' : 'brick'}
                                    angle={-8}
                                  />
                                </motion.div>
                              ) : null}
                              <p className="text-sm font-bold text-ink">{lv.employeeName}</p>
                              <p className="tabular-mono text-xs text-ink-muted">
                                {lv.leaveTypeCode} · {formatDateIst(`${lv.startDateKey}T06:00:00Z`)} ({lv.daysCount}d)
                              </p>
                              <div className="mt-2 flex gap-1.5">
                                <Button
                                  size="sm"
                                  variant="leaf"
                                  disabled={Boolean(stamped) || decideLeaveMutation.isPending}
                                  onClick={() => decideLeaveMutation.mutate({ id: lv.id, decision: 'approve' })}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={Boolean(stamped) || decideLeaveMutation.isPending}
                                  onClick={() => decideLeaveMutation.mutate({ id: lv.id, decision: 'reject' })}
                                >
                                  Reject
                                </Button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </TodayColumn>

                  {/* Column 4: Celebrations & probation */}
                  <TodayColumn
                    title="Celebrations"
                    count={celebrations.length}
                    accent="leaf"
                    icon={<Gift className="h-4 w-4" aria-hidden="true" />}
                  >
                    <PersonChips
                      items={celebrations}
                      empty="No birthdays, anniversaries, or upcoming probation milestones."
                      onOpen={(id) => setSelectedEmpId(id)}
                    />
                  </TodayColumn>
                </div>
              ),
            },
            {
              id: 'employees',
              label: 'Employees',
              icon: <IdCard className="h-3.5 w-3.5" aria-hidden="true" />,
              badge: employees.length || undefined,
              content: (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Input
                      aria-label="Search employees"
                      className="max-w-xs"
                      placeholder="Search name, code, or email…"
                      value={empSearch}
                      onChange={(e) => setEmpSearch(e.target.value)}
                    />
                    <div className="flex items-center gap-1.5" role="group" aria-label="Switch employee view">
                      <Button
                        size="sm"
                        variant={empView === 'cards' ? 'primary' : 'secondary'}
                        leftIcon={<IdCard className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setEmpView('cards')}
                      >
                        ID Cards
                      </Button>
                      <Button
                        size="sm"
                        variant={empView === 'table' ? 'primary' : 'secondary'}
                        leftIcon={<Table2 className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setEmpView('table')}
                      >
                        Table
                      </Button>
                    </div>
                  </div>

                  {employeesQuery.isPending ? (
                    <Skeleton className="h-48 w-full" />
                  ) : employeesQuery.isError ? (
                    <ErrorState
                      message={employeesQuery.error.message}
                      onRetry={() => void employeesQuery.refetch()}
                    />
                  ) : employees.length === 0 ? (
                    <EmptyState
                      title="No employees found"
                      description="Try clearing the search filter or add employees in Directory."
                    />
                  ) : empView === 'cards' ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {employees.map((e: EmployeeDirectoryDto) => (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => setSelectedEmpId(e.id)}
                          className="flex flex-col overflow-hidden rounded-[8px] border-[1.5px] border-border-strong bg-surface text-left shadow-paper-xs transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-paper-sm"
                        >
                          <div className="flex items-center justify-between bg-brick px-3 py-1.5 text-brick-on">
                            <span className="tabular-mono text-[11px] font-bold">{e.employeeCode}</span>
                            <span className="text-[10px] font-semibold uppercase">{e.status}</span>
                          </div>
                          <div className="space-y-1 p-3.5">
                            <p className="font-display text-sm font-bold text-ink">{e.fullName}</p>
                            <p className="text-xs text-ink-muted">
                              {e.designationName || 'Member'} · {e.departmentName || 'General'}
                            </p>
                            <p className="tabular-mono truncate text-xs text-ink-muted">{e.workEmail}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <DataTable<EmployeeDirectoryDto>
                      caption="Employees table"
                      rows={employees}
                      rowKey={(r) => r.id}
                      columns={[
                        { key: 'code', header: 'Code', mono: true, render: (r) => r.employeeCode },
                        {
                          key: 'name',
                          header: 'Name',
                          render: (r) => (
                            <button
                              type="button"
                              onClick={() => setSelectedEmpId(r.id)}
                              className="font-semibold text-peacock-text hover:underline"
                            >
                              {r.fullName}
                            </button>
                          ),
                        },
                        { key: 'dept', header: 'Department', render: (r) => r.departmentName ?? '—' },
                        {
                          key: 'status',
                          header: 'Status',
                          render: (r) => (
                            <StatusPill
                              tone={r.status === 'active' ? 'success' : 'neutral'}
                              label={r.status}
                            />
                          ),
                        },
                      ]}
                    />
                  )}
                </div>
              ),
            },
            {
              id: 'leave',
              label: 'Leave (30d)',
              icon: <Ticket className="h-3.5 w-3.5" aria-hidden="true" />,
              badge: d.upcomingLeaves.length || undefined,
              content:
                d.upcomingLeaves.length === 0 ? (
                  <EmptyState
                    title="No upcoming team leave"
                    description="Pending and approved requests in the next 30 days appear here."
                  />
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
                        <StatusPill
                          tone={lv.status === 'approved' ? 'success' : 'highlight'}
                          label={lv.status}
                        />
                      </div>
                    ))}
                  </div>
                ),
            },
            {
              id: 'recruitment',
              label: 'Recruitment',
              icon: <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />,
              badge: candidates.length || undefined,
              content: candidatesQuery.isPending ? (
                <Skeleton className="h-48 w-full" />
              ) : candidatesQuery.isError ? (
                <ErrorState
                  message={candidatesQuery.error.message}
                  onRetry={() => void candidatesQuery.refetch()}
                />
              ) : candidates.length === 0 ? (
                <EmptyState
                  title="No candidates in pipeline"
                  description="Open roles and add candidates from the Recruitment page."
                  action={
                    <Link to="/recruitment">
                      <Button variant="primary" size="sm">Open Recruitment</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-ink-muted">
                    Drag a candidate card between stages, or use the keyboard dropdown inside each card.
                  </p>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
                    {BOARD_STAGES.map((stage) => {
                      const items = candidates.filter((c: CandidateDto) => c.stage === stage);
                      return (
                        <div
                          key={stage}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOverStage(stage);
                          }}
                          onDragLeave={() => setDragOverStage(null)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverStage(null);
                            if (dragCandId) {
                              moveCandidateMutation.mutate({ id: dragCandId, stage });
                              setDragCandId(null);
                            }
                          }}
                          className={cn(
                            'flex min-h-[180px] flex-col gap-2 rounded-[8px] border-[1.5px] p-2.5 transition-colors duration-150',
                            dragOverStage === stage
                              ? 'border-brick bg-brick-soft'
                              : 'border-border-strong bg-surface-sunk',
                          )}
                        >
                          <div className="flex items-center justify-between border-b border-border-subtle pb-1.5">
                            <span className="font-display text-xs font-bold uppercase">
                              {CANDIDATE_STAGE_LABELS[stage]}
                            </span>
                            <span className="tabular-mono text-xs font-semibold text-ink-muted">
                              {items.length}
                            </span>
                          </div>
                          {items.length === 0 ? (
                            <p className="text-xs text-ink-muted">Drop here</p>
                          ) : (
                            items.map((c) => (
                              <div
                                key={c.id}
                                draggable
                                onDragStart={() => setDragCandId(c.id)}
                                className="space-y-1.5 rounded-[6px] border-[1.5px] border-border-strong bg-surface p-2.5 text-xs shadow-paper-xs"
                              >
                                <div className="flex items-start gap-1.5">
                                  <GripVertical
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted"
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate font-bold text-ink">{c.name}</p>
                                    <p className="truncate text-ink-muted">{c.jobTitle ?? 'Role'}</p>
                                  </div>
                                </div>
                                <Select
                                  aria-label={`Move ${c.name} stage`}
                                  value={c.stage}
                                  onChange={(e) =>
                                    moveCandidateMutation.mutate({
                                      id: c.id,
                                      stage: e.target.value as CandidateStage,
                                    })
                                  }
                                >
                                  {BOARD_STAGES.map((s) => (
                                    <option key={s} value={s}>
                                      {CANDIDATE_STAGE_LABELS[s]}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            ))
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ),
            },
            {
              id: 'invites',
              label: 'Invites & Requests',
              icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />,
              badge: (pendingUsersQuery.data?.length ?? 0) || undefined,
              content: (
                <div className="space-y-5">
                  <PaperCard
                    padding="sm"
                    accent="brick"
                    header={
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        Issue Employee Invite Code
                      </span>
                    }
                  >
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
                            <code className="tabular-mono text-sm font-bold text-ink">
                              {generatedCode}
                            </code>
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
                    rows={pendingUsersQuery.data ?? []}
                    rowKey={(r) => r.id}
                    loading={pendingUsersQuery.isPending}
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
                              onClick={() => decideUserMutation.mutate({ id: r.id, decision: 'approve' })}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              leftIcon={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() => decideUserMutation.mutate({ id: r.id, decision: 'reject' })}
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
              icon: <Building2 className="h-3.5 w-3.5" aria-hidden="true" />,
              content: <OfficeFloorMap rooms={d.rooms} />,
            },
          ]}
        />
      </section>

      {/* Side folder drawer for quick employee profile */}
      <Modal
        open={Boolean(selectedEmpId)}
        onClose={() => setSelectedEmpId(null)}
        variant="drawer"
        title={empProfileQuery.data?.fullName ?? 'Employee Folder'}
        description={empProfileQuery.data?.employeeCode}
      >
        {empProfileQuery.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : empProfileQuery.isError ? (
          <ErrorState
            message={empProfileQuery.error.message}
            onRetry={() => void empProfileQuery.refetch()}
          />
        ) : empProfileQuery.data ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill
                tone={empProfileQuery.data.status === 'active' ? 'success' : 'neutral'}
                label={empProfileQuery.data.status}
              />
              <StatusPill tone="primary" label={empProfileQuery.data.employmentType} />
            </div>
            <dl className="grid grid-cols-2 gap-3 rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk p-3 text-xs">
              <div>
                <dt className="font-semibold text-ink-muted uppercase">Department</dt>
                <dd className="font-bold text-ink">{empProfileQuery.data.departmentName ?? '—'}</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-muted uppercase">Designation</dt>
                <dd className="font-bold text-ink">{empProfileQuery.data.designationName ?? '—'}</dd>
              </div>
              <div className="col-span-2">
                <dt className="font-semibold text-ink-muted uppercase">Work email</dt>
                <dd className="tabular-mono font-bold text-ink">{empProfileQuery.data.workEmail}</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-muted uppercase">Joined</dt>
                <dd className="tabular-mono font-bold text-ink">
                  {formatDateIst(`${empProfileQuery.data.joinedOn}T06:00:00Z`)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-muted uppercase">Phone</dt>
                <dd className="tabular-mono font-bold text-ink">{empProfileQuery.data.phone || '—'}</dd>
              </div>
            </dl>
            <Link to={`/employees/${empProfileQuery.data.id}`}>
              <Button variant="primary" className="w-full">
                Open full 8-tab employee folder
              </Button>
            </Link>
          </div>
        ) : null}
      </Modal>

      <AskAssistantWidget
        role="hr"
        accent="brick"
        suggestedQuestions={[
          {
            label: 'Who is absent today?',
            localAnswer: () =>
              d.absentees.length === 0
                ? 'Everyone active is accounted for today — zero absentees.'
                : `${d.absentees.length} absent today: ${d.absentees.map((a) => a.fullName).join(', ')}.`,
          },
          {
            label: 'How many leave requests are pending?',
            localAnswer: () =>
              `There are ${pendingLeaves.length} pending leave request(s) waiting for review in the Today board.`,
          },
          { label: 'What is our attendance policy?' },
        ]}
      />
    </div>
  );
}

function TodayColumn({
  title,
  count,
  accent,
  icon,
  children,
}: {
  title: string;
  count: number;
  accent: 'brick' | 'marigold' | 'leaf';
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const headerTone = {
    brick: 'bg-brick text-brick-on',
    marigold: 'bg-marigold text-marigold-on',
    leaf: 'bg-leaf text-leaf-on',
  }[accent];

  return (
    <div className="flex flex-col overflow-hidden rounded-[8px] border-[1.5px] border-border-strong bg-surface shadow-paper-xs">
      <div className={cn('flex items-center justify-between gap-2 px-3 py-2', headerTone)}>
        <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase">
          {icon}
          {title}
        </span>
        <span className="tabular-mono rounded-[3px] border border-current/30 bg-black/10 px-1.5 py-0.5 text-xs font-bold">
          {count}
        </span>
      </div>
      <div className="flex-1 p-3">{children}</div>
    </div>
  );
}

function PersonChips({
  items,
  empty,
  onOpen,
}: {
  items: PeopleDeskPersonChipDto[];
  empty: string;
  onOpen: (id: string) => void;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-ink-muted">{empty}</p>;
  }
  return (
    <ul className="space-y-1.5 text-sm">
      {items.slice(0, 8).map((p) => (
        <li
          key={`${p.id}-${p.detail}`}
          className="flex items-center justify-between gap-2 rounded-[4px] border border-border-subtle bg-surface-sunk px-2.5 py-1.5"
        >
          <button
            type="button"
            onClick={() => onOpen(p.id)}
            className="truncate font-semibold text-peacock-text hover:underline"
          >
            {p.fullName}
          </button>
          <span className="tabular-mono shrink-0 text-xs text-ink-muted">{p.detail}</span>
        </li>
      ))}
    </ul>
  );
}
