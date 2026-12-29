import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  Coffee,
  Eye,
  EyeOff,
  GitFork,
  IndianRupee,
  Milestone,
  Sun,
  Ticket,
} from 'lucide-react';
import {
  formatDateIst,
  formatInr,
  formatTimeIst,
  getGreetingIst,
  type AttendanceDto,
  type OrgNodeDto,
  type TaskStatus,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { dashboardApi } from '@/lib/dashboardApi';
import { performanceApi } from '@/lib/operationsApi';
import { payrollApi } from '@/lib/payrollApi';
import { attendanceApi } from '@/lib/workforceApi';
import { cn } from '@/lib/cn';
import {
  Button,
  EmptyState,
  ErrorState,
  InlineBanner,
  PaperCard,
  Select,
  Skeleton,
  StatusPill,
  TicketCard,
  useToast,
} from '@/components/ui';
import { AskAssistantWidget } from './AskAssistantWidget';

type DockView = 'today' | 'attendance' | 'leave' | 'pay' | 'journey';

const HOLD_MS = 850;
const RING_RADIUS = 72;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Employee Dashboard — "My Day"
 * Mood: Fresh & friendly White (#FFFFFF) with Leaf (#2E6B3F) and Marigold (#F2A900).
 * Navigation: Floating dock at bottom center (with safe padding so nothing is covered).
 * Hero: Greeting + large hold-to-check-in ring showing today's worked hours.
 */
export function MyDeskView() {
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const [dock, setDock] = useState<DockView>('today');
  const [revealPay, setRevealPay] = useState(false);
  const [holdPct, setHoldPct] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const deskQuery = useQuery({
    queryKey: ['dashboard', 'my-desk'],
    queryFn: dashboardApi.myDesk,
  });
  const historyQuery = useQuery({
    queryKey: ['attendance', 'history', 'me'],
    queryFn: () => attendanceApi.history(),
    enabled: Boolean(deskQuery.data?.hasProfile),
  });
  const payslipsQuery = useQuery({
    queryKey: ['payroll', 'payslips'],
    queryFn: () => payrollApi.payslips(),
  });
  const tasksQuery = useQuery({
    queryKey: ['perf', 'tasks'],
    queryFn: performanceApi.tasks,
  });

  const invalidateAttendance = () => {
    void qc.invalidateQueries({ queryKey: ['dashboard', 'my-desk'] });
    void qc.invalidateQueries({ queryKey: ['attendance'] });
  };

  const checkInMutation = useMutation({
    mutationFn: () => attendanceApi.checkIn('office'),
    onSuccess: () => {
      invalidateAttendance();
      pushToast({ tone: 'success', title: 'Checked in!' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Check-in failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      }),
  });

  const checkOutMutation = useMutation({
    mutationFn: () => attendanceApi.checkOut(),
    onSuccess: () => {
      invalidateAttendance();
      pushToast({ tone: 'info', title: 'Checked out — have a great evening!' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Check-out failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      }),
  });

  const breakMutation = useMutation({
    mutationFn: (isOnBreak: boolean) =>
      isOnBreak ? attendanceApi.endBreak() : attendanceApi.startBreak(),
    onSuccess: (_res, wasOnBreak) => {
      invalidateAttendance();
      pushToast({
        tone: 'info',
        title: wasOnBreak ? 'Break ended' : 'Break started',
      });
    },
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) =>
      performanceApi.updateTask(id, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['perf', 'tasks'] }),
  });

  const cancelHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldPct(0);
  };

  const triggerAttendanceAction = () => {
    const att = deskQuery.data?.todayAttendance;
    if (!att?.checkInAt) {
      checkInMutation.mutate();
    } else if (!att.checkOutAt) {
      checkOutMutation.mutate();
    }
  };

  const startHold = () => {
    const att = deskQuery.data?.todayAttendance;
    if (att?.checkOutAt || checkInMutation.isPending || checkOutMutation.isPending) return;
    if (!deskQuery.data?.hasProfile) return;
    cancelHold();
    holdStartRef.current = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, (elapsed / HOLD_MS) * 100);
      setHoldPct(pct);
      if (pct >= 100) {
        cancelHold();
        triggerAttendanceAction();
      }
    }, 30);
  };

  if (deskQuery.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-56 w-full" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      </div>
    );
  }
  if (deskQuery.isError) {
    return <ErrorState message={deskQuery.error.message} onRetry={() => void deskQuery.refetch()} />;
  }

  const d = deskQuery.data;
  const att = d.todayAttendance;
  const workedMins = att?.totalWorkedMinutes ?? 0;
  const workedLabel = `${Math.floor(workedMins / 60)}h ${workedMins % 60}m`;
  const isCheckedIn = Boolean(att?.checkInAt && !att?.checkOutAt);
  const isCheckedOut = Boolean(att?.checkOutAt);
  const ringProgress = holdPct > 0 ? holdPct : isCheckedIn ? Math.min(100, (workedMins / 480) * 100) : isCheckedOut ? 100 : 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - ringProgress / 100);

  const history = historyQuery.data ?? [];
  const payslips = payslipsQuery.data ?? [];
  const latestSlip = payslips[0] ?? null;
  const tasks = tasksQuery.data?.tasks ?? [];

  const dockItems: Array<{ id: DockView; label: string; icon: typeof Sun }> = [
    { id: 'today', label: 'Today', icon: Sun },
    { id: 'attendance', label: 'Attendance', icon: CalendarDays },
    { id: 'leave', label: 'Leave', icon: Ticket },
    { id: 'pay', label: 'Pay & Tasks', icon: IndianRupee },
    { id: 'journey', label: 'Journey', icon: Milestone },
  ];

  return (
    <div className="pb-36 sm:pb-28">
      <section
        aria-label="Employee My Day"
        className="space-y-6 rounded-[10px] border-[1.5px] border-leaf/40 bg-white p-4 text-[#16201F] shadow-paper-md sm:p-6 dark:bg-surface dark:text-ink"
      >
        {/* Friendly hero with greeting + hold-to-check-in ring */}
        <div className="grid grid-cols-1 items-center gap-6 rounded-[10px] border-[1.5px] border-border-strong bg-leaf-soft/45 p-5 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-mono rounded-[4px] border border-leaf bg-leaf px-2 py-0.5 text-[11px] font-bold text-leaf-on uppercase">
                My Day
              </span>
              <span className="tabular-mono rounded-[4px] border border-border-strong bg-marigold px-2 py-0.5 text-[11px] font-bold text-marigold-on">
                My Desk
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              {getGreetingIst(new Date())}, {d.employee ? d.employee.fullName.split(' ')[0] : 'there'}
            </h1>
            {d.employee ? (
              <p className="text-sm text-ink-muted">
                {d.employee.designationName || 'Member'} · {d.employee.departmentName || 'General'} ·{' '}
                <span className="tabular-mono">{d.employee.employeeCode}</span>
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {att?.checkInAt ? (
                <StatusPill
                  tone={att.isOnBreak ? 'highlight' : isCheckedOut ? 'neutral' : 'success'}
                  label={
                    isCheckedOut
                      ? 'Checked out'
                      : att.isOnBreak
                        ? 'On break'
                        : `In since ${formatTimeIst(att.checkInAt)}`
                  }
                />
              ) : (
                <StatusPill tone="neutral" label="Not checked in yet" />
              )}

              {isCheckedIn ? (
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Coffee className="h-3.5 w-3.5" aria-hidden="true" />}
                  loading={breakMutation.isPending}
                  onClick={() => breakMutation.mutate(Boolean(att?.isOnBreak))}
                >
                  {att?.isOnBreak ? 'End break' : 'Start break'}
                </Button>
              ) : null}
            </div>
          </div>

          {/* Large interactive hold-to-check-in ring */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                  e.preventDefault();
                  startHold();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === 'Enter' || e.key === ' ') cancelHold();
              }}
              disabled={!d.hasProfile || isCheckedOut}
              aria-label={
                isCheckedOut
                  ? `Checked out with ${workedLabel} worked`
                  : isCheckedIn
                    ? 'Hold to check out'
                    : 'Hold to check in'
              }
              className="group relative flex h-44 w-44 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-white shadow-paper-sm transition-transform duration-150 active:scale-[0.98] disabled:opacity-65 dark:bg-surface"
            >
              <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180" aria-hidden="true">
                <circle
                  cx="90"
                  cy="90"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="var(--op-border-subtle)"
                  strokeWidth="12"
                />
                <circle
                  cx="90"
                  cy="90"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={holdPct > 0 ? '#F2A900' : '#2E6B3F'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute flex flex-col items-center text-center">
                <span className="tabular-mono text-2xl font-bold text-ink">{workedLabel}</span>
                <span className="mt-1 text-xs font-bold text-leaf-text uppercase">
                  {isCheckedOut
                    ? 'Done for day'
                    : holdPct > 0
                      ? 'Keep holding…'
                      : isCheckedIn
                        ? 'Hold to out'
                        : 'Hold to check in'}
                </span>
              </div>
            </button>
            <p className="text-xs text-ink-muted">
              {!d.hasProfile
                ? 'Link your profile to enable check-in'
                : 'Press & hold ring (~1s) or open Attendance'}
            </p>
          </div>
        </div>

        {!d.hasProfile ? (
          <InlineBanner tone="warning" title="Employee folder not linked yet">
            Ask HR or Admin to add your employee record in Directory (matching your work email) to
            unlock attendance, leave tickets, and your journey timeline.
          </InlineBanner>
        ) : null}

        {/* TODAY & LEAVE: Tear-off Leave Tickets */}
        {(dock === 'today' || dock === 'leave') && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ink">Leave tickets</h2>
              <Link to="/leave">
                <Button
                  size="sm"
                  variant="highlight"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Apply leave
                </Button>
              </Link>
            </div>
            {d.leaveBalances.length === 0 ? (
              <EmptyState
                title="No leave balances yet"
                description="Leave types configured in Company Setup will appear as tear-off tickets here."
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {d.leaveBalances.map((b) => (
                  <Link key={b.id} to="/leave" className="block transition-transform hover:-translate-y-0.5">
                    <TicketCard
                      title={b.leaveTypeName}
                      code={b.leaveTypeCode}
                      value={b.paid ? b.available : '∞'}
                      unit={b.paid ? 'days left' : 'unpaid'}
                      accent={b.paid ? 'leaf' : 'marigold'}
                    />
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TODAY & ATTENDANCE: Colour Calendar Heatmap */}
        {(dock === 'today' || dock === 'attendance') && (
          <PaperCard
            accent="leaf"
            header={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                  <CalendarDays className="h-3.5 w-3.5 text-leaf-text" aria-hidden="true" />
                  Attendance calendar
                </span>
                <Link to="/attendance" className="text-xs font-semibold text-peacock-text hover:underline">
                  Full log &amp; corrections
                </Link>
              </div>
            }
          >
            {historyQuery.isPending ? (
              <Skeleton className="h-24 w-full" />
            ) : historyQuery.isError ? (
              <ErrorState
                message={historyQuery.error.message}
                onRetry={() => void historyQuery.refetch()}
              />
            ) : history.length === 0 ? (
              <p className="text-sm text-ink-muted">No attendance records recorded yet.</p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
                  {history.slice(0, 35).reverse().map((r: AttendanceDto) => {
                    const tone =
                      r.status === 'present'
                        ? 'bg-leaf text-leaf-on'
                        : r.status === 'late' || r.status === 'half_day'
                          ? 'bg-marigold text-marigold-on'
                          : r.status === 'absent'
                            ? 'bg-brick text-brick-on'
                            : 'bg-peacock-soft text-peacock-text';
                    const glyph =
                      r.status === 'present'
                        ? 'P'
                        : r.status === 'late'
                          ? 'L'
                          : r.status === 'half_day'
                            ? 'H'
                            : r.status === 'absent'
                              ? 'A'
                              : '•';
                    return (
                      <div
                        key={r.id}
                        title={`${r.dateKey}: ${r.status}`}
                        className={cn(
                          'tabular-mono flex h-9 flex-col items-center justify-center rounded-[4px] border border-border-strong text-[11px] font-bold',
                          tone,
                        )}
                      >
                        <span>{glyph}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong bg-leaf" /> P Present</span>
                  <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong bg-marigold" /> L/H Late / Half</span>
                  <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong bg-brick" /> A Absent</span>
                </div>
              </div>
            )}
          </PaperCard>
        )}

        {/* TODAY & PAY & TASKS: Payslip (hidden until clicked) + Tasks */}
        {(dock === 'today' || dock === 'pay') && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <PaperCard
              accent="marigold"
              header={
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                    <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                    Latest payslip
                  </span>
                  <Link to="/payroll" className="text-xs font-semibold text-peacock-text hover:underline">
                    All payslips
                  </Link>
                </div>
              }
            >
              {payslipsQuery.isPending ? (
                <Skeleton className="h-20 w-full" />
              ) : !latestSlip ? (
                <p className="text-sm text-ink-muted">No payslips issued yet.</p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="tabular-mono text-xs text-ink-muted">
                        Period {latestSlip.month}/{latestSlip.year}
                      </p>
                      <p className="tabular-mono mt-1 text-2xl font-bold text-ink">
                        {revealPay ? formatInr(latestSlip.netPay) : '₹ ••••••'}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={revealPay ? 'secondary' : 'highlight'}
                      leftIcon={
                        revealPay ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )
                      }
                      onClick={() => setRevealPay((prev) => !prev)}
                    >
                      {revealPay ? 'Hide' : 'Click to reveal'}
                    </Button>
                  </div>
                  <p className="text-xs text-ink-muted">
                    Net pay stays hidden on screen until you choose to reveal it.
                  </p>
                </div>
              )}
            </PaperCard>

            <PaperCard
              accent="leaf"
              header={
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                    <CheckSquare className="h-3.5 w-3.5 text-leaf-text" aria-hidden="true" />
                    My tasks ({tasks.length})
                  </span>
                  <Link to="/performance" className="text-xs font-semibold text-peacock-text hover:underline">
                    Manage
                  </Link>
                </div>
              }
            >
              {tasksQuery.isPending ? (
                <Skeleton className="h-20 w-full" />
              ) : tasks.length === 0 ? (
                <p className="text-sm text-ink-muted">No open tasks right now.</p>
              ) : (
                <ul className="space-y-2">
                  {tasks.slice(0, 5).map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-2 rounded-[6px] border border-border-subtle bg-surface-sunk px-3 py-2 text-sm"
                    >
                      <span className="truncate font-semibold text-ink">{t.title}</span>
                      <div className="w-32 shrink-0">
                        <Select
                          aria-label={`Status for ${t.title}`}
                          value={t.status}
                          onChange={(e) =>
                            updateTaskMutation.mutate({
                              id: t.id,
                              status: e.target.value as TaskStatus,
                            })
                          }
                        >
                          <option value="todo">To do</option>
                          <option value="in_progress">In progress</option>
                          <option value="done">Done</option>
                          <option value="blocked">Blocked</option>
                        </Select>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </PaperCard>
          </div>
        )}

        {/* TODAY & JOURNEY: My Journey timeline + Upcoming Holidays + Org Tree */}
        {(dock === 'today' || dock === 'journey') && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <PaperCard
              accent="leaf"
              header={
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                  <Milestone className="h-3.5 w-3.5 text-leaf-text" aria-hidden="true" />
                  My journey
                </span>
              }
            >
              {d.journey.length === 0 ? (
                <EmptyState
                  title="No milestones yet"
                  description="Joining, probation, promotions, and awards appear here."
                />
              ) : (
                <ol className="space-y-3 border-l-2 border-leaf pl-4">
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
              )}
            </PaperCard>

            <div className="space-y-4">
              <PaperCard
                accent="marigold"
                header={
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    Upcoming holidays
                  </span>
                }
              >
                {d.upcomingHolidays.length === 0 ? (
                  <p className="text-sm text-ink-muted">No upcoming holidays.</p>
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
                )}
              </PaperCard>

              {dock === 'journey' ? (
                <PaperCard
                  accent="peacock"
                  header={
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                      <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
                      Org tree (work details)
                    </span>
                  }
                >
                  <SimpleOrgTree nodes={d.orgTree} />
                </PaperCard>
              ) : null}
            </div>
          </div>
        )}
      </section>

      {/* Floating bottom-center dock */}
      <nav
        aria-label="My Day dock"
        className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border-[1.5px] border-border-strong bg-white px-2 py-1.5 shadow-paper-md dark:bg-surface"
      >
        {dockItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setDock(id)}
            aria-current={dock === id ? 'page' : undefined}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors duration-150',
              dock === id
                ? 'border-border-strong bg-leaf text-leaf-on'
                : 'border-transparent text-ink hover:bg-surface-sunk',
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </nav>

      {/* Offset above dock on mobile so AI button never overlaps the dock */}
      <AskAssistantWidget
        role="employee"
        accent="leaf"
        buttonOffsetClass="bottom-20 right-4 sm:bottom-5 sm:right-6"
        suggestedQuestions={[
          {
            label: 'How many leaves do I have left?',
            localAnswer: () =>
              d.leaveBalances.length === 0
                ? 'No leave balances are configured for your account yet.'
                : d.leaveBalances
                    .map((b) => `${b.leaveTypeName}: ${b.paid ? `${b.available} day(s) left` : 'Unpaid'}`)
                    .join('\n'),
          },
          {
            label: 'What are my hours today?',
            localAnswer: () =>
              att?.checkInAt
                ? `You have worked ${workedLabel} today (checked in at ${formatTimeIst(att.checkInAt)}).`
                : 'You have not checked in yet today. Press and hold the green ring to check in!',
          },
          { label: 'How do I apply for casual leave?' },
        ]}
      />
    </div>
  );
}

function SimpleOrgTree({ nodes }: { nodes: OrgNodeDto[] }) {
  if (nodes.length === 0) {
    return (
      <p className="text-sm text-ink-muted">
        Once employees are added, reporting relationships appear here (work details only).
      </p>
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
