import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  CheckSquare,
  Coffee,
  Eye,
  EyeOff,
  GitFork,
  IndianRupee,
  MapPin,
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
import { EmptyState, ErrorState, InlineBanner, Skeleton, StatusPill, useToast } from '@/components/ui';
import { AskAssistantWidget } from './AskAssistantWidget';
import { formatCoordsLabel, formatCoordsNote, useLiveLocation } from '../attendance/useLiveLocation';

type DockView = 'today' | 'attendance' | 'leave' | 'pay' | 'journey';

const HOLD_MS = 5000;
const RING_RADIUS = 74;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Employee Dashboard — My Day (Atrium-inspired)
 * Airy daylight workspace, hairline borders, soft elevation,
 * restrained emerald/sage & amber accents, sleek floating bottom dock.
 */
export function MyDeskView() {
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const [dock, setDock] = useState<DockView>('today');
  const [revealPay, setRevealPay] = useState(false);
  const [holdPct, setHoldPct] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);
  const location = useLiveLocation();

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
    mutationFn: (notes: string) => attendanceApi.checkIn('office', notes),
    onSuccess: (rec) => {
      invalidateAttendance();
      pushToast({
        tone: 'success',
        title: 'Attendance marked!',
        description: rec.notes || 'Location and IST time saved.',
      });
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
      pushToast({ tone: 'info', title: wasOnBreak ? 'Break ended' : 'Break started' });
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

  const triggerAttendanceAction = (note: string) => {
    const att = deskQuery.data?.todayAttendance;
    if (!att?.checkInAt) checkInMutation.mutate(note);
    else if (!att.checkOutAt) checkOutMutation.mutate();
  };

  const startHold = () => {
    const att = deskQuery.data?.todayAttendance;
    if (att?.checkOutAt || checkInMutation.isPending || checkOutMutation.isPending) return;
    if (!deskQuery.data?.hasProfile) return;
    if (!att?.checkInAt && (location.status !== 'granted' || !location.coords)) {
      void location.requestLocation();
      return;
    }
    const capturedCoords = location.coords;
    cancelHold();
    holdStartRef.current = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - holdStartRef.current) / HOLD_MS) * 100);
      setHoldPct(pct);
      if (pct >= 100) {
        cancelHold();
        triggerAttendanceAction(formatCoordsNote(capturedCoords, formatTimeIst(new Date(), true)));
      }
    }, 30);
  };

  const holdSecondsLeft =
    holdPct > 0 ? Math.max(1, Math.ceil(((100 - holdPct) / 100) * (HOLD_MS / 1000))) : 5;

  if (deskQuery.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-52 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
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
  const ringPct =
    holdPct > 0 ? holdPct : isCheckedIn ? Math.min(100, (workedMins / 480) * 100) : isCheckedOut ? 100 : 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - ringPct / 100);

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
    <div className="w-full flex-1 pb-28 sm:pb-20">
      <section
        aria-label="Employee My Day"
        className="w-full space-y-6 text-[#16201F] dark:text-[#F2F4F3]"
      >
        {/* Calm executive greeting + minimal check-in ring */}
        <header className="grid grid-cols-1 items-center gap-6 rounded-2xl border border-black/[0.07] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.03)] md:grid-cols-[minmax(0,1fr)_auto] dark:border-white/10 dark:bg-white/[0.04]">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2E6B3F]" aria-hidden="true" />
              <span>My Day</span>
              <span>·</span>
              <span>My Desk</span>
              <span>·</span>
              <span className="tabular-mono">{d.dateKey}</span>
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#111817] sm:text-3xl dark:text-white">
              {getGreetingIst(new Date())}, {d.employee ? d.employee.fullName.split(' ')[0] : 'there'}
            </h1>
            {d.employee ? (
              <p className="text-sm text-[#5F6E6B] dark:text-[#9CA3AF]">
                {d.employee.designationName || 'Member'} · {d.employee.departmentName || 'General'} ·{' '}
                <span className="tabular-mono">{d.employee.employeeCode}</span>
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {att?.checkInAt ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  {isCheckedOut
                    ? 'Checked out'
                    : att.isOnBreak
                      ? 'On break'
                      : `Checked in · ${formatTimeIst(att.checkInAt)}`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F6] px-3 py-1 text-xs font-medium text-[#4B5563] dark:bg-white/10 dark:text-[#D1D5DB]">
                  <span className="h-1.5 w-1.5 rounded-full bg-neutral-400" aria-hidden="true" />
                  Not checked in yet
                </span>
              )}

              {!att?.checkInAt && d.hasProfile ? (
                <button
                  type="button"
                  onClick={() => void location.requestLocation()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-xs font-medium text-[#16201F] transition-colors hover:bg-[#EEF2F0] dark:border-white/10 dark:bg-white/5 dark:text-white"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#2E6B3F]" aria-hidden="true" />
                  {location.coords
                    ? `GPS locked: ${formatCoordsLabel(location.coords)}`
                    : location.status === 'requesting'
                      ? 'Getting location…'
                      : 'Allow live location'}
                </button>
              ) : null}

              {isCheckedIn ? (
                <button
                  type="button"
                  disabled={breakMutation.isPending}
                  onClick={() => breakMutation.mutate(Boolean(att?.isOnBreak))}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F9FAFB] dark:border-white/10 dark:bg-white/5 dark:text-[#E5E7EB]"
                >
                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                  {att?.isOnBreak ? 'End break' : 'Start break'}
                </button>
              ) : null}
            </div>
          </div>

          {/* Sleek thin-stroke hold-to-check-in ring */}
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
              className="relative flex h-40 w-40 items-center justify-center rounded-full bg-[#F8FAF9] transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 dark:bg-white/[0.03]"
            >
              <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180" aria-hidden="true">
                <circle
                  cx="90"
                  cy="90"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(46,107,63,0.14)"
                  strokeWidth="8"
                />
                <circle
                  cx="90"
                  cy="90"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={holdPct > 0 ? '#D99A10' : '#2E6B3F'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute flex flex-col items-center text-center">
                <span className="tabular-mono text-2xl font-semibold tracking-tight text-[#111817] dark:text-white">
                  {workedLabel}
                </span>
                <span className="mt-1 text-[11px] font-medium text-[#2E6B3F] dark:text-[#6BC482]">
                  {isCheckedOut
                    ? 'Completed'
                    : holdPct > 0
                      ? `Hold… ${holdSecondsLeft}s`
                      : !att?.checkInAt && location.status !== 'granted'
                        ? 'Allow GPS first'
                        : isCheckedIn
                          ? 'Hold 5s to out'
                          : 'Hold 5s to mark'}
                </span>
              </div>
            </button>
          </div>
        </header>

        {!d.hasProfile ? (
          <InlineBanner tone="warning" title="Employee folder not linked yet">
            Ask HR or Admin to add your employee record in Directory (matching your work email) to
            unlock attendance, leave tickets, and your journey timeline.
          </InlineBanner>
        ) : null}

        {/* Leave balances */}
        {(dock === 'today' || dock === 'leave') && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[#16201F] dark:text-white">
                Leave balances
              </h2>
              <Link
                to="/leave"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2E6B3F] hover:underline dark:text-[#6BC482]"
              >
                Apply leave
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            {d.leaveBalances.length === 0 ? (
              <EmptyState
                title="No leave balances yet"
                description="Leave types configured in Company Setup appear here."
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {d.leaveBalances.map((b) => (
                  <Link
                    key={b.id}
                    to="/leave"
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-dashed border-black/[0.12] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-[#2E6B3F]/40 dark:border-white/15 dark:bg-white/[0.04]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#16201F] dark:text-white">
                        {b.leaveTypeName}
                      </span>
                      <span className="tabular-mono rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-medium text-[#4B5563] dark:bg-white/10 dark:text-[#D1D5DB]">
                        {b.leaveTypeCode}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="tabular-mono text-2xl font-semibold tracking-tight text-[#111817] dark:text-white">
                        {b.paid ? b.available : '∞'}
                      </span>
                      <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                        {b.paid ? 'days remaining' : 'unpaid'}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Attendance colour calendar */}
        {(dock === 'today' || dock === 'attendance') && (
          <div className="space-y-4 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-white/10 dark:bg-white/[0.04]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[#16201F] dark:text-white">
                Attendance calendar
              </h2>
              <Link
                to="/attendance"
                className="text-xs font-medium text-[#2E6B3F] hover:underline dark:text-[#6BC482]"
              >
                Full log &amp; corrections
              </Link>
            </div>
            {historyQuery.isPending ? (
              <Skeleton className="h-24 w-full rounded-xl" />
            ) : historyQuery.isError ? (
              <ErrorState
                message={historyQuery.error.message}
                onRetry={() => void historyQuery.refetch()}
              />
            ) : history.length === 0 ? (
              <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                No attendance records recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
                  {history
                    .slice(0, 35)
                    .reverse()
                    .map((r: AttendanceDto) => {
                      const style =
                        r.status === 'present'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                          : r.status === 'late' || r.status === 'half_day'
                            ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                            : r.status === 'absent'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                              : 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30';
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
                            'tabular-mono flex h-9 items-center justify-center rounded-lg border text-xs font-semibold',
                            style,
                          )}
                        >
                          {glyph}
                        </div>
                      );
                    })}
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" /> P Present
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-500" /> L/H Late / Half day
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-500" /> A Absent
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Payslip + Tasks */}
        {(dock === 'today' || dock === 'pay') && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-white/10 dark:bg-white/[0.04]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-[#16201F] dark:text-white">
                  Latest payslip
                </h2>
                <Link
                  to="/payroll"
                  className="text-xs font-medium text-[#2E6B3F] hover:underline dark:text-[#6BC482]"
                >
                  All payslips
                </Link>
              </div>
              {payslipsQuery.isPending ? (
                <Skeleton className="h-20 w-full rounded-xl" />
              ) : !latestSlip ? (
                <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                  No payslips issued yet.
                </p>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="tabular-mono text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                      {latestSlip.month}/{latestSlip.year}
                    </p>
                    <p className="tabular-mono mt-1 text-2xl font-semibold tracking-tight text-[#111817] dark:text-white">
                      {revealPay ? formatInr(latestSlip.netPay) : '₹ ••••••'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevealPay((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] bg-[#F8FAF9] px-3.5 py-2 text-xs font-medium text-[#16201F] transition-colors hover:bg-[#EEF2F0] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  >
                    {revealPay ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {revealPay ? 'Hide amount' : 'Reveal amount'}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-4 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-white/10 dark:bg-white/[0.04]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#16201F] dark:text-white">
                  <CheckSquare className="h-4 w-4 text-[#2E6B3F]" aria-hidden="true" />
                  My tasks ({tasks.length})
                </h2>
                <Link
                  to="/performance"
                  className="text-xs font-medium text-[#2E6B3F] hover:underline dark:text-[#6BC482]"
                >
                  Open board
                </Link>
              </div>
              {tasksQuery.isPending ? (
                <Skeleton className="h-20 w-full rounded-xl" />
              ) : tasks.length === 0 ? (
                <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                  No open tasks right now.
                </p>
              ) : (
                <ul className="space-y-2">
                  {tasks.slice(0, 5).map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#F8FAF9] px-3 py-2 text-sm dark:border-white/[0.07] dark:bg-white/[0.03]"
                    >
                      <span className="truncate font-medium text-[#16201F] dark:text-white">
                        {t.title}
                      </span>
                      <select
                        aria-label={`Status for ${t.title}`}
                        value={t.status}
                        onChange={(e) =>
                          updateTaskMutation.mutate({
                            id: t.id,
                            status: e.target.value as TaskStatus,
                          })
                        }
                        className="rounded-lg border border-black/[0.08] bg-white px-2 py-1 text-xs font-medium text-[#374151] dark:border-white/10 dark:bg-white/5 dark:text-[#E5E7EB]"
                      >
                        <option value="todo">To do</option>
                        <option value="in_progress">In progress</option>
                        <option value="done">Done</option>
                        <option value="blocked">Blocked</option>
                      </select>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Journey + Holidays + Org Tree */}
        {(dock === 'today' || dock === 'journey') && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-white/10 dark:bg-white/[0.04]">
              <h2 className="font-display text-sm font-semibold text-[#16201F] dark:text-white">
                My journey
              </h2>
              {d.journey.length === 0 ? (
                <EmptyState
                  title="No milestones yet"
                  description="Joining, probation, promotions, and awards appear here."
                />
              ) : (
                <ol className="space-y-4 border-l border-black/[0.1] pl-4 dark:border-white/15">
                  {d.journey.map((m) => (
                    <li key={m.id} className="relative">
                      <span className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full bg-[#2E6B3F] ring-4 ring-white dark:ring-[#191E1D]" />
                      <p className="tabular-mono text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                        {formatDateIst(`${m.dateKey}T06:00:00Z`)}
                      </p>
                      <p className="font-display text-sm font-semibold text-[#16201F] dark:text-white">
                        {m.title}
                      </p>
                      <p className="text-xs text-[#5F6E6B] dark:text-[#9CA3AF]">{m.detail}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="space-y-4">
              <div className="space-y-3 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-white/10 dark:bg-white/[0.04]">
                <h2 className="font-display text-sm font-semibold text-[#16201F] dark:text-white">
                  Upcoming holidays
                </h2>
                {d.upcomingHolidays.length === 0 ? (
                  <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                    No upcoming holidays.
                  </p>
                ) : (
                  <ul className="divide-y divide-black/[0.06] text-sm dark:divide-white/10">
                    {d.upcomingHolidays.map((h) => (
                      <li key={h.id} className="flex items-center justify-between gap-2 py-2.5">
                        <span className="font-medium text-[#16201F] dark:text-white">{h.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="tabular-mono text-xs text-[#6B7280] dark:text-[#9CA3AF]">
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
              </div>

              {dock === 'journey' ? (
                <div className="space-y-3 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-white/10 dark:bg-white/[0.04]">
                  <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#16201F] dark:text-white">
                    <GitFork className="h-4 w-4 text-[#2E6B3F]" aria-hidden="true" />
                    Org tree (work details)
                  </h2>
                  <SimpleOrgTree nodes={d.orgTree} />
                </div>
              ) : null}
            </div>
          </div>
        )}
      </section>

      {/* Sleek floating bottom dock */}
      <nav
        aria-label="My Day dock"
        className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2 py-1.5 shadow-[0_10px_30px_rgba(16,24,40,0.12)] dark:border-white/10 dark:bg-[#171C1B]"
      >
        {dockItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setDock(id)}
            aria-current={dock === id ? 'page' : undefined}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150',
              dock === id
                ? 'bg-[#16201F] text-white dark:bg-[#2E6B3F] dark:text-white'
                : 'text-[#4B5563] hover:bg-[#F3F4F6] dark:text-[#A1A1AA] dark:hover:bg-white/10',
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </nav>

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
                : 'You have not checked in yet today. Press and hold the ring to check in.',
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
      <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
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
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-[#FAFAFA] px-3 py-2 hover:border-black/20 dark:border-white/10 dark:bg-white/[0.03]"
        >
          <div>
            <p className="font-display text-sm font-medium text-[#16201F] dark:text-white">
              {node.fullName}
            </p>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              {node.designationName || 'Member'} · {node.departmentName || 'General'}
            </p>
          </div>
          <span className="tabular-mono rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#4B5563] dark:bg-white/10 dark:text-[#D1D5DB]">
            {node.employeeCode}
          </span>
        </Link>
        {kids.length > 0 ? (
          <ul className="ml-5 space-y-2 border-l border-black/[0.08] pl-4 dark:border-white/10">
            {kids.map((k) => renderBranch(k, depth + 1))}
          </ul>
        ) : null}
      </li>
    );
  };
  return <ul className="space-y-3">{roots.map((r) => renderBranch(r, 0))}</ul>;
}
