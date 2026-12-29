import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Fingerprint,
  GripVertical,
  IdCard,
  MapPin,
  Search,
  Table2,
  X,
} from 'lucide-react';
import {
  CANDIDATE_STAGE_LABELS,
  formatDateIst,
  formatTimeIst,
  type AuthUserDto,
  type CandidateDto,
  type CandidateStage,
  type EmployeeDirectoryDto,
  type LeaveRequestDto,
  type PeopleDeskPersonChipDto,
  type WorkMode,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { dashboardApi } from '@/lib/dashboardApi';
import { recruitmentApi } from '@/lib/operationsApi';
import { employeesApi } from '@/lib/orgApi';
import { attendanceApi, leaveApi } from '@/lib/workforceApi';
import { formatCoordsLabel, formatCoordsNote, useLiveLocation } from '../attendance/useLiveLocation';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  InlineBanner,
  Modal,
  Skeleton,
  StatusPill,
  useToast,
} from '@/components/ui';
import { AskAssistantWidget } from './AskAssistantWidget';
import { OfficeFloorMap } from './OfficeFloorMap';

type StudioTab = 'today' | 'employees' | 'leave' | 'recruitment' | 'invites' | 'floor';
const BOARD_STAGES: CandidateStage[] = ['applied', 'screening', 'interview', 'offer', 'joined'];

/**
 * HR Dashboard — People Studio (Atrium-inspired)
 * Warm editorial off-white studio, hairline borders, minimal underline tabs,
 * restrained terracotta/brick accents, clean Kanban & ID/Table employee switcher.
 */
export function PeopleDeskView() {
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const [tab, setTab] = useState<StudioTab>('today');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteDept, setInviteDept] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);

  const [empView, setEmpView] = useState<'cards' | 'table'>('cards');
  const [empSearch, setEmpSearch] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);

  const [stampedLeave, setStampedLeave] = useState<Record<string, 'approved' | 'rejected'>>({});
  const [dragCandId, setDragCandId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CandidateStage | null>(null);
  const [markModalOpen, setMarkModalOpen] = useState(false);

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
      }, 320);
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
      pushToast({ tone: 'success', title: 'Invite code generated' });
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
        <Skeleton className="h-14 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-64 w-full rounded-xl" />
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

  const tabs: Array<{ id: StudioTab; label: string; count?: number }> = [
    { id: 'today', label: 'Today', count: d.todayStrip.pendingRequestsCount || undefined },
    { id: 'employees', label: 'Employees', count: employees.length || undefined },
    { id: 'leave', label: 'Leave (30d)', count: d.upcomingLeaves.length || undefined },
    { id: 'recruitment', label: 'Recruitment', count: candidates.length || undefined },
    { id: 'invites', label: 'Invites', count: pendingUsersQuery.data?.length || undefined },
    { id: 'floor', label: 'Floor Map' },
  ];

  return (
    <div className="w-full flex-1 pb-16">
      <section
        aria-label="HR People Studio"
        className="w-full space-y-6 text-[#18181B] dark:text-[#F4F4F5]"
      >
        {/* Editorial header */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#A1A1AA]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#B83A20]" aria-hidden="true" />
              People Studio · {d.dateKey}
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#111111] sm:text-3xl dark:text-white">
              People operations
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMarkModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B83A20] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>Mark your attendance</span>
            </button>
            <Link
              to="/leave"
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.1] bg-white px-4 py-2 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F3F3F1] dark:border-white/10 dark:bg-white/10 dark:text-white"
            >
              <span>Open leave queue</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </header>

        {/* Minimal underline tabs */}
        <div
          role="tablist"
          aria-label="People Studio views"
          className="flex gap-5 overflow-x-auto border-b border-black/[0.07] dark:border-white/10"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'relative inline-flex shrink-0 items-center gap-1.5 pb-3 text-sm font-medium transition-colors',
                tab === t.id
                  ? 'text-[#18181B] dark:text-white'
                  : 'text-[#71717A] hover:text-[#18181B] dark:text-[#A1A1AA] dark:hover:text-white',
              )}
            >
              <span>{t.label}</span>
              {t.count ? (
                <span className="tabular-mono rounded-full bg-black/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-[#3F3F46] dark:bg-white/10 dark:text-[#E4E4E7]">
                  {t.count}
                </span>
              ) : null}
              {tab === t.id ? (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#B83A20]" />
              ) : null}
            </button>
          ))}
        </div>

        {/* TODAY TAB — 4-column refined board */}
        {tab === 'today' ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <BoardColumn title="Absent" count={d.todayStrip.absenteesCount} dot="bg-rose-500">
              <PeopleList
                items={d.absentees}
                empty="Everyone active is accounted for."
                onOpen={(id) => setSelectedEmpId(id)}
              />
            </BoardColumn>

            <BoardColumn title="Late" count={d.todayStrip.lateArrivalsCount} dot="bg-amber-500">
              <PeopleList
                items={d.lateArrivals}
                empty="No late arrivals today."
                onOpen={(id) => setSelectedEmpId(id)}
              />
            </BoardColumn>

            <BoardColumn title="Leave requests" count={pendingLeaves.length} dot="bg-[#B83A20]">
              {pendingLeavesQuery.isPending ? (
                <Skeleton className="h-24 w-full rounded-lg" />
              ) : pendingLeavesQuery.isError ? (
                <ErrorState
                  message={pendingLeavesQuery.error.message}
                  onRetry={() => void pendingLeavesQuery.refetch()}
                />
              ) : pendingLeaves.length === 0 ? (
                <p className="text-sm text-[#71717A] dark:text-[#A1A1AA]">
                  All leave requests cleared.
                </p>
              ) : (
                <ul className="space-y-2">
                  {pendingLeaves.slice(0, 6).map((lv: LeaveRequestDto) => {
                    const stamped = stampedLeave[lv.id];
                    return (
                      <motion.li
                        key={lv.id}
                        animate={stamped ? { opacity: 0.6, scale: 0.98 } : { opacity: 1, scale: 1 }}
                        transition={{ duration: 0.2 }}
                        className="rounded-xl border border-black/[0.07] bg-[#FAFAFA] p-3 dark:border-white/10 dark:bg-white/[0.04]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#18181B] dark:text-white">
                              {lv.employeeName}
                            </p>
                            <p className="tabular-mono text-xs text-[#71717A] dark:text-[#A1A1AA]">
                              {lv.leaveTypeCode} · {formatDateIst(`${lv.startDateKey}T06:00:00Z`)} ({lv.daysCount}d)
                            </p>
                          </div>
                          {stamped ? (
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[11px] font-medium capitalize',
                                stamped === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700',
                              )}
                            >
                              {stamped}
                            </span>
                          ) : (
                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                aria-label={`Approve ${lv.employeeName}`}
                                disabled={decideLeaveMutation.isPending}
                                onClick={() => decideLeaveMutation.mutate({ id: lv.id, decision: 'approve' })}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-600 hover:text-white"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Reject ${lv.employeeName}`}
                                disabled={decideLeaveMutation.isPending}
                                onClick={() => decideLeaveMutation.mutate({ id: lv.id, decision: 'reject' })}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-700 transition-colors hover:bg-rose-600 hover:text-white"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      </motion.li>
                    );
                  })}
                </ul>
              )}
            </BoardColumn>

            <BoardColumn title="Celebrations" count={celebrations.length} dot="bg-emerald-500">
              <PeopleList
                items={celebrations}
                empty="No milestones today."
                onOpen={(id) => setSelectedEmpId(id)}
              />
            </BoardColumn>
          </div>
        ) : null}

        {/* EMPLOYEES TAB — ID cards / table toggle */}
        {tab === 'employees' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Search employees"
                  placeholder="Search name, code, or email…"
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.08] bg-white py-2 pr-3 pl-9 text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-black/25 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
                />
              </div>
              <div
                className="inline-flex rounded-xl border border-black/[0.08] bg-white p-1 dark:border-white/10 dark:bg-white/5"
                role="group"
                aria-label="Switch employee view"
              >
                <button
                  type="button"
                  onClick={() => setEmpView('cards')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    empView === 'cards'
                      ? 'bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]'
                      : 'text-[#71717A] hover:text-[#18181B] dark:text-[#A1A1AA]',
                  )}
                >
                  <IdCard className="h-3.5 w-3.5" aria-hidden="true" />
                  Cards
                </button>
                <button
                  type="button"
                  onClick={() => setEmpView('table')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    empView === 'table'
                      ? 'bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]'
                      : 'text-[#71717A] hover:text-[#18181B] dark:text-[#A1A1AA]',
                  )}
                >
                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Table
                </button>
              </div>
            </div>

            {employeesQuery.isPending ? (
              <Skeleton className="h-48 w-full rounded-xl" />
            ) : employeesQuery.isError ? (
              <ErrorState
                message={employeesQuery.error.message}
                onRetry={() => void employeesQuery.refetch()}
              />
            ) : employees.length === 0 ? (
              <EmptyState
                title="No employees found"
                description="Clear the search filter or add employees in Directory."
              />
            ) : empView === 'cards' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {employees.map((e: EmployeeDirectoryDto) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setSelectedEmpId(e.id)}
                    className="flex flex-col gap-2 rounded-xl border border-black/[0.07] bg-white p-4 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all hover:border-black/20 dark:border-white/10 dark:bg-white/[0.04]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="tabular-mono text-xs text-[#71717A] dark:text-[#A1A1AA]">
                        {e.employeeCode}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[11px] font-medium capitalize',
                          e.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-neutral-100 text-neutral-600',
                        )}
                      >
                        {e.status}
                      </span>
                    </div>
                    <p className="font-display text-sm font-semibold text-[#18181B] dark:text-white">
                      {e.fullName}
                    </p>
                    <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
                      {e.designationName || 'Member'} · {e.departmentName || 'General'}
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-black/[0.07] bg-white dark:border-white/10 dark:bg-transparent">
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
                          className="font-medium text-ink hover:underline"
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
              </div>
            )}
          </div>
        ) : null}

        {/* LEAVE (30d) */}
        {tab === 'leave' ? (
          d.upcomingLeaves.length === 0 ? (
            <EmptyState
              title="No upcoming team leave"
              description="Pending and approved requests in the next 30 days appear here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {d.upcomingLeaves.map((lv) => (
                <div
                  key={lv.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.07] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-white/10 dark:bg-white/[0.04]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#18181B] dark:text-white">
                      {lv.employeeName}
                    </p>
                    <p className="tabular-mono text-xs text-[#71717A] dark:text-[#A1A1AA]">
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
          )
        ) : null}

        {/* RECRUITMENT KANBAN */}
        {tab === 'recruitment' ? (
          candidatesQuery.isPending ? (
            <Skeleton className="h-48 w-full rounded-xl" />
          ) : candidatesQuery.isError ? (
            <ErrorState
              message={candidatesQuery.error.message}
              onRetry={() => void candidatesQuery.refetch()}
            />
          ) : candidates.length === 0 ? (
            <EmptyState
              title="No candidates yet"
              description="Add roles and candidates from the Recruitment page."
              action={
                <Link to="/recruitment">
                  <Button variant="primary" size="sm">Open Recruitment</Button>
                </Link>
              }
            />
          ) : (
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
                      'flex min-h-[200px] flex-col gap-2 rounded-xl border p-3 transition-colors',
                      dragOverStage === stage
                        ? 'border-[#B83A20] bg-[#B83A20]/[0.04]'
                        : 'border-black/[0.07] bg-[#F3F3F1] dark:border-white/10 dark:bg-white/[0.03]',
                    )}
                  >
                    <div className="flex items-center justify-between pb-1">
                      <span className="text-xs font-semibold text-[#3F3F46] dark:text-[#D4D4D8]">
                        {CANDIDATE_STAGE_LABELS[stage]}
                      </span>
                      <span className="tabular-mono text-xs text-[#71717A]">{items.length}</span>
                    </div>
                    {items.length === 0 ? (
                      <p className="text-xs text-[#9CA3AF]">Drop candidate</p>
                    ) : (
                      items.map((c) => (
                        <div
                          key={c.id}
                          draggable
                          onDragStart={() => setDragCandId(c.id)}
                          className="space-y-2 rounded-lg border border-black/[0.07] bg-white p-2.5 text-xs shadow-[0_1px_2px_rgba(16,24,40,0.04)] dark:border-white/10 dark:bg-[#1C1D1D]"
                        >
                          <div className="flex items-start gap-1.5">
                            <GripVertical
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9CA3AF]"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#18181B] dark:text-white">
                                {c.name}
                              </p>
                              <p className="truncate text-[#71717A]">{c.jobTitle ?? 'Role'}</p>
                            </div>
                          </div>
                          <select
                            aria-label={`Move ${c.name} stage`}
                            value={c.stage}
                            onChange={(e) =>
                              moveCandidateMutation.mutate({
                                id: c.id,
                                stage: e.target.value as CandidateStage,
                              })
                            }
                            className="w-full rounded-md border border-black/[0.1] bg-[#FAFAFA] px-2 py-1 text-xs text-[#3F3F46] dark:border-white/10 dark:bg-white/5 dark:text-[#E4E4E7]"
                          >
                            {BOARD_STAGES.map((s) => (
                              <option key={s} value={s}>
                                {CANDIDATE_STAGE_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : null}

        {/* INVITES & REQUESTS */}
        {tab === 'invites' ? (
          <div className="space-y-5">
            <div className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-4 dark:border-white/10 dark:bg-white/[0.04]">
              <h2 className="font-display text-sm font-semibold">Issue employee invite code</h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  placeholder="Lock to email (optional)"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="rounded-xl border border-black/[0.1] bg-[#FAFAFA] px-3 py-2 text-sm text-[#18181B] focus:border-black/25 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
                />
                <input
                  placeholder="Department (optional)"
                  value={inviteDept}
                  onChange={(e) => setInviteDept(e.target.value)}
                  className="rounded-xl border border-black/[0.1] bg-[#FAFAFA] px-3 py-2 text-sm text-[#18181B] focus:border-black/25 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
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
                <InlineBanner tone="success" title="One-time employee invite code">
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <code className="tabular-mono text-sm font-semibold">{generatedCode}</code>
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
              ) : null}
            </div>

            <DataTable<AuthUserDto>
              caption="Pending employee requests"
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
                        onClick={() => decideUserMutation.mutate({ id: r.id, decision: 'approve' })}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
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
        ) : null}

        {/* FLOOR MAP */}
        {tab === 'floor' ? <OfficeFloorMap rooms={d.rooms} /> : null}
      </section>

      {/* Side folder drawer */}
      <Modal
        open={Boolean(selectedEmpId)}
        onClose={() => setSelectedEmpId(null)}
        variant="drawer"
        title={empProfileQuery.data?.fullName ?? 'Employee Profile'}
        description={empProfileQuery.data?.employeeCode}
      >
        {empProfileQuery.isPending ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : empProfileQuery.isError ? (
          <ErrorState
            message={empProfileQuery.error.message}
            onRetry={() => void empProfileQuery.refetch()}
          />
        ) : empProfileQuery.data ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <StatusPill
                tone={empProfileQuery.data.status === 'active' ? 'success' : 'neutral'}
                label={empProfileQuery.data.status}
              />
              <StatusPill tone="primary" label={empProfileQuery.data.employmentType} />
            </div>
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-black/[0.07] bg-[#FAFAFA] p-4 text-xs dark:border-white/10 dark:bg-white/5">
              <div>
                <dt className="text-[#71717A]">Department</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {empProfileQuery.data.departmentName ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[#71717A]">Designation</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {empProfileQuery.data.designationName ?? '—'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[#71717A]">Work email</dt>
                <dd className="tabular-mono mt-0.5 font-medium text-ink">
                  {empProfileQuery.data.workEmail}
                </dd>
              </div>
              <div>
                <dt className="text-[#71717A]">Joined</dt>
                <dd className="tabular-mono mt-0.5 font-medium text-ink">
                  {formatDateIst(`${empProfileQuery.data.joinedOn}T06:00:00Z`)}
                </dd>
              </div>
              <div>
                <dt className="text-[#71717A]">Phone</dt>
                <dd className="tabular-mono mt-0.5 font-medium text-ink">
                  {empProfileQuery.data.phone || '—'}
                </dd>
              </div>
            </dl>
            <Link to={`/employees/${empProfileQuery.data.id}`}>
              <Button variant="primary" className="w-full">
                Open full employee folder
              </Button>
            </Link>
          </div>
        ) : null}
      </Modal>

      <HrMarkAttendanceModal open={markModalOpen} onClose={() => setMarkModalOpen(false)} />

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
              `There are ${pendingLeaves.length} pending leave request(s) ready for review.`,
          },
          { label: 'What is our attendance policy?' },
        ]}
      />
    </div>
  );
}

function HrMarkAttendanceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const location = useLiveLocation();
  const [workMode, setWorkMode] = useState<WorkMode>('office');
  const [holdPct, setHoldPct] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const todayQ = useQuery({
    queryKey: ['attendance', 'today'],
    queryFn: attendanceApi.today,
    enabled: open,
  });

  const checkInMutation = useMutation({
    mutationFn: (notes: string) => attendanceApi.checkIn(workMode, notes),
    onSuccess: (rec) => {
      void qc.invalidateQueries({ queryKey: ['attendance'] });
      void qc.invalidateQueries({ queryKey: ['dashboard', 'people-desk'] });
      pushToast({
        tone: 'success',
        title: 'Attendance marked',
        description: rec.notes || 'Location and IST time saved.',
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not mark attendance',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      }),
  });

  const cancelHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldPct(0);
  };

  const startHold = () => {
    if (checkInMutation.isPending || todayQ.data?.record?.checkInAt) return;
    if (location.status !== 'granted' || !location.coords) {
      void location.requestLocation();
      return;
    }
    const captured = location.coords;
    cancelHold();
    holdStartRef.current = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - holdStartRef.current) / 5000) * 100);
      setHoldPct(pct);
      if (pct >= 100) {
        cancelHold();
        checkInMutation.mutate(formatCoordsNote(captured, formatTimeIst(new Date(), true)));
      }
    }, 30);
  };

  const secondsLeft = holdPct > 0 ? Math.max(1, Math.ceil(((100 - holdPct) / 100) * 5)) : 5;
  const rec = todayQ.data?.record ?? null;

  return (
    <Modal open={open} onClose={() => { cancelHold(); onClose(); }} title="Mark your attendance">
      <div className="space-y-4">
        {todayQ.isPending ? (
          <Skeleton className="h-28 w-full rounded-xl" />
        ) : todayQ.data && !todayQ.data.hasProfile ? (
          <InlineBanner tone="warning" title="Employee record needed">
            Create an employee record in Directory matching your HR work email to mark attendance.
          </InlineBanner>
        ) : rec?.checkInAt ? (
          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            <p className="font-semibold">
              Already checked in at {formatTimeIst(rec.checkInAt, true)}
            </p>
            {rec.notes ? <p className="tabular-mono text-xs">{rec.notes}</p> : null}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2" role="group" aria-label="Work mode">
              {(['office', 'remote'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setWorkMode(m)}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs font-medium capitalize',
                    workMode === m
                      ? 'border-[#18181B] bg-[#18181B] text-white'
                      : 'border-black/[0.1] bg-white text-[#3F3F46]',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-black/[0.08] bg-[#FAFAFA] p-3 text-xs dark:border-white/10 dark:bg-white/5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <MapPin className="h-3.5 w-3.5 text-[#B83A20]" aria-hidden="true" />
                  {location.status === 'granted' && location.coords
                    ? 'Live GPS locked'
                    : location.status === 'requesting'
                      ? 'Getting GPS…'
                      : 'Location access required'}
                </span>
                <Button
                  size="sm"
                  variant={location.status === 'granted' ? 'secondary' : 'primary'}
                  loading={location.status === 'requesting'}
                  onClick={() => void location.requestLocation()}
                >
                  {location.status === 'granted' ? 'Refresh GPS' : 'Allow location'}
                </Button>
              </div>
              <p className="tabular-mono mt-1.5 text-ink-muted">
                {location.coords
                  ? `${formatCoordsLabel(location.coords)} · ${formatTimeIst(nowTick, true)}`
                  : `Live IST: ${formatTimeIst(nowTick, true)}${location.error ? ` — ${location.error}` : ''}`}
              </p>
            </div>

            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onKeyDown={(e) => {
                if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                  e.preventDefault();
                  startHold();
                }
              }}
              onKeyUp={cancelHold}
              disabled={checkInMutation.isPending}
              className="relative flex h-14 w-full items-center justify-center overflow-hidden rounded-xl bg-[#B83A20] text-sm font-semibold text-white select-none disabled:opacity-60"
            >
              <span
                aria-hidden="true"
                style={{ width: `${holdPct}%` }}
                className="absolute inset-y-0 left-0 bg-[#2E6B3F] transition-[width] duration-75"
              />
              <span className="relative z-10 inline-flex items-center gap-2">
                <Fingerprint className="h-4 w-4" aria-hidden="true" />
                {checkInMutation.isPending
                  ? 'Marking…'
                  : location.status !== 'granted'
                    ? 'Allow location first'
                    : holdPct > 0
                      ? `Keep holding… ${secondsLeft}s`
                      : 'Hold 5s to mark attendance'}
              </span>
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

function BoardColumn({
  title,
  count,
  dot,
  children,
}: {
  title: string;
  count: number;
  dot: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-white/10 dark:bg-white/[0.04]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#18181B] dark:text-white">
          <span className={cn('h-2 w-2 rounded-full', dot)} aria-hidden="true" />
          {title}
        </span>
        <span className="tabular-mono rounded-full bg-black/[0.05] px-2 py-0.5 text-xs font-medium text-[#52525B] dark:bg-white/10 dark:text-[#D4D4D8]">
          {count}
        </span>
      </div>
      {children}
    </div>
  );
}

function PeopleList({
  items,
  empty,
  onOpen,
}: {
  items: PeopleDeskPersonChipDto[];
  empty: string;
  onOpen: (id: string) => void;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-[#71717A] dark:text-[#A1A1AA]">{empty}</p>;
  }
  return (
    <ul className="space-y-1.5 text-sm">
      {items.slice(0, 8).map((p) => (
        <li
          key={`${p.id}-${p.detail}`}
          className="flex items-center justify-between gap-2 rounded-lg border border-black/[0.05] bg-[#FAFAFA] px-3 py-2 dark:border-white/[0.06] dark:bg-white/[0.03]"
        >
          <button
            type="button"
            onClick={() => onOpen(p.id)}
            className="truncate font-medium text-[#18181B] hover:underline dark:text-white"
          >
            {p.fullName}
          </button>
          <span className="tabular-mono shrink-0 text-xs text-[#71717A] dark:text-[#A1A1AA]">
            {p.detail}
          </span>
        </li>
      ))}
    </ul>
  );
}
