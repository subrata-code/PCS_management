import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Coffee,
  Fingerprint,
  LogOut,
  MapPin,
  Play,
  Plus,
  XCircle,
} from 'lucide-react';
import {
  ATTENDANCE_STATUS_LABELS,
  formatDateIst,
  formatTimeIst,
  type AttendanceCorrectionDto,
  type AttendanceDto,
  type AttendanceStatus,
  type WorkMode,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { attendanceApi } from '@/lib/workforceApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  DataTable,
  Field,
  FolderTabs,
  InlineBanner,
  Input,
  Modal,
  PaperCard,
  RubberStamp,
  Select,
  Skeleton,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

import {
  formatCoordsLabel,
  formatCoordsNote,
  useLiveLocation,
} from './useLiveLocation';

const HOLD_DURATION_MS = 5000;

function fmtMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

function attTone(status: AttendanceStatus) {
  if (status === 'present' || status === 'remote') return 'success';
  if (status === 'late' || status === 'half_day') return 'highlight';
  if (status === 'absent') return 'danger';
  if (status === 'leave') return 'primary';
  return 'neutral';
}

function buildRecentDateKeys(days = 70): string[] {
  const keys: string[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86_400_000);
    keys.push(d.toISOString().slice(0, 10));
  }
  return keys;
}

export function AttendancePage() {
  return (
    <AppShell>
      <RequireAuth permission="attendance:read_own">
        <AttendanceInner />
      </RequireAuth>
    </AppShell>
  );
}

function AttendanceInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const canCorrect = can('attendance:correct');

  const [workMode, setWorkMode] = useState<WorkMode>('office');
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);
  const location = useLiveLocation();

  const [nowTick, setNowTick] = useState(() => Date.now());
  const [corrOpen, setCorrOpen] = useState(false);
  const [corrDate, setCorrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [corrReason, setCorrReason] = useState('');
  const [corrMode, setCorrMode] = useState<WorkMode>('office');
  const [corrError, setCorrError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const todayQuery = useQuery({
    queryKey: ['attendance', 'today'],
    queryFn: attendanceApi.today,
    refetchInterval: 30_000,
  });
  const historyQuery = useQuery({
    queryKey: ['attendance', 'history'],
    queryFn: () => attendanceApi.history(),
  });
  const correctionsQuery = useQuery({
    queryKey: ['attendance', 'corrections'],
    queryFn: () => attendanceApi.listCorrections(),
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['attendance'] });
  };

  const checkInMutation = useMutation({
    mutationFn: (notes: string) => attendanceApi.checkIn(workMode, notes),
    onSuccess: (rec) => {
      invalidateAll();
      pushToast({
        tone: 'success',
        title: 'ATTENDANCE MARKED',
        description: `${rec.checkInAt ? formatTimeIst(rec.checkInAt, true) : ''}${rec.notes ? ` · ${rec.notes}` : ''}`,
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Check-in failed',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const breakStartMutation = useMutation({
    mutationFn: attendanceApi.startBreak,
    onSuccess: () => {
      invalidateAll();
      pushToast({ tone: 'info', title: 'Break started' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not start break',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const breakEndMutation = useMutation({
    mutationFn: attendanceApi.endBreak,
    onSuccess: () => {
      invalidateAll();
      pushToast({ tone: 'success', title: 'Break ended — back on duty' });
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: () => attendanceApi.checkOut(),
    onSuccess: () => {
      invalidateAll();
      pushToast({ tone: 'success', title: 'Checked out for the day' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Check-out failed',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const requestCorrMutation = useMutation({
    mutationFn: () =>
      attendanceApi.requestCorrection({
        dateKey: corrDate,
        requestedWorkMode: corrMode,
        reason: corrReason,
      }),
    onSuccess: () => {
      invalidateAll();
      setCorrOpen(false);
      setCorrReason('');
      pushToast({ tone: 'success', title: 'Correction request filed' });
    },
    onError: (err) => setCorrError(err instanceof ApiClientError ? err.message : 'Request failed.'),
  });

  const decideCorrMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      attendanceApi.decideCorrection(id, decision),
    onSuccess: (_res, vars) => {
      invalidateAll();
      pushToast({
        tone: vars.decision === 'approve' ? 'success' : 'info',
        title: vars.decision === 'approve' ? 'Correction approved' : 'Correction rejected',
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Decision blocked',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const startHold = () => {
    if (checkInMutation.isPending || todayQuery.data?.record?.checkInAt) return;
    if (location.status !== 'granted' || !location.coords) {
      void location.requestLocation();
      return;
    }
    const capturedCoords = location.coords;
    holdStartRef.current = Date.now();
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - holdStartRef.current) / HOLD_DURATION_MS) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
        setHoldProgress(0);
        const note = formatCoordsNote(capturedCoords, formatTimeIst(new Date(), true));
        checkInMutation.mutate(note);
      }
    }, 30);
  };

  const holdSecondsLeft =
    holdProgress > 0 ? Math.max(1, Math.ceil(((100 - holdProgress) / 100) * (HOLD_DURATION_MS / 1000))) : 5;

  const cancelHold = () => {
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  };

  const rec = todayQuery.data?.record ?? null;
  const liveWorkedMins = (() => {
    if (!rec?.checkInAt) return 0;
    const endMs = rec.checkOutAt ? new Date(rec.checkOutAt).getTime() : nowTick;
    const breakMs = rec.breaks.reduce((acc, b) => {
      const bEnd = b.endAt ? new Date(b.endAt).getTime() : endMs;
      return acc + Math.max(0, bEnd - new Date(b.startAt).getTime());
    }, 0);
    return Math.max(0, Math.floor((endMs - new Date(rec.checkInAt).getTime() - breakMs) / 60_000));
  })();

  const activeBreak = rec?.breaks.find((b) => !b.endAt) ?? null;
  const liveBreakSecs = activeBreak
    ? Math.max(0, Math.floor((nowTick - new Date(activeBreak.startAt).getTime()) / 1000))
    : 0;

  const byDate = new Map((historyQuery.data ?? []).map((r) => [r.dateKey, r]));
  const heatmapDays = buildRecentDateKeys(70);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Attendance</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Server time in IST decides every check-in, break, late mark, and overtime calculation.
          </p>
        </div>
        <Button
          variant="secondary"
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => {
            setCorrError(null);
            setCorrOpen(true);
          }}
        >
          Request correction
        </Button>
      </div>

      {todayQuery.isPending ? (
        <Skeleton className="h-44 w-full" />
      ) : todayQuery.data && !todayQuery.data.hasProfile ? (
        <InlineBanner tone="warning" title="Employee record needed">
          Ask HR or Admin to add your employee record in Directory (matching your work email) so
          attendance and shift rules can be tracked.
        </InlineBanner>
      ) : (
        <PaperCard
          accent={rec?.checkOutAt ? 'peacock' : rec?.checkInAt ? 'leaf' : 'marigold'}
          header={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
                <Clock className="h-4 w-4 text-peacock-text" aria-hidden="true" />
                Today · {todayQuery.data ? formatDateIst(`${todayQuery.data.dateKey}T06:00:00Z`) : '—'}
              </span>
              {rec?.checkInAt ? (
                <RubberStamp
                  label={rec.checkOutAt ? 'Checked Out' : rec.isOnBreak ? 'On Break' : 'Checked In'}
                  tone={rec.checkOutAt ? 'peacock' : rec.isOnBreak ? 'marigold' : 'leaf'}
                  angle={-3}
                />
              ) : null}
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-center">
            <div className="space-y-3">
              {!rec?.checkInAt ? (
                <>
                  <div className="flex items-center gap-2" role="group" aria-label="Work mode">
                    {(['office', 'remote'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={workMode === m}
                        onClick={() => setWorkMode(m)}
                        className={`rounded-[4px] border-[1.5px] border-border-strong px-3 py-1.5 text-xs font-semibold capitalize ${
                          workMode === m
                            ? 'bg-peacock text-peacock-on'
                            : 'bg-surface-sunk text-ink hover:bg-surface-hover'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  {/* Live location verification box */}
                  <div className="rounded-[8px] border border-black/[0.1] bg-surface-sunk p-3 text-xs dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                        <MapPin className="h-3.5 w-3.5 text-peacock-text" aria-hidden="true" />
                        {location.status === 'granted' && location.coords
                          ? 'Live location locked'
                          : location.status === 'requesting'
                            ? 'Getting GPS location…'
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
                    {location.coords ? (
                      <p className="tabular-mono mt-1.5 text-ink-muted">
                        {formatCoordsLabel(location.coords)} · Live IST: {formatTimeIst(nowTick, true)}
                      </p>
                    ) : (
                      <p className="tabular-mono mt-1.5 text-ink-muted">
                        Live IST: {formatTimeIst(nowTick, true)}
                        {location.error ? ` — ${location.error}` : ' — Enable location before holding 5s.'}
                      </p>
                    )}
                  </div>

                  {/* 5-second hold-to-check-in button */}
                  <button
                    type="button"
                    onPointerDown={startHold}
                    onPointerUp={cancelHold}
                    onPointerLeave={cancelHold}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        if (!e.repeat) startHold();
                      }
                    }}
                    onKeyUp={cancelHold}
                    disabled={checkInMutation.isPending}
                    className="relative flex h-16 w-full max-w-sm items-center justify-center overflow-hidden rounded-[8px] border-[1.5px] border-border-strong bg-marigold font-display text-base font-bold text-marigold-on shadow-paper-sm select-none active:translate-x-[2px] active:translate-y-[2px] active:shadow-paper-xs disabled:opacity-60"
                  >
                    <span
                      aria-hidden="true"
                      style={{ width: `${holdProgress}%` }}
                      className="absolute inset-y-0 left-0 bg-leaf transition-[width] duration-75"
                    />
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <Fingerprint className="h-5 w-5" aria-hidden="true" />
                      <span>
                        {checkInMutation.isPending
                          ? 'Marking attendance…'
                          : location.status !== 'granted'
                            ? 'Allow location first'
                            : holdProgress > 0
                              ? `Keep holding… ${holdSecondsLeft}s`
                              : 'Hold 5s to mark attendance'}
                      </span>
                    </span>
                  </button>
                  <p className="text-xs text-ink-muted">
                    Hold for 5 full seconds (mouse, touch, or Space/Enter). Attendance saves your live GPS location and server IST timestamp.
                  </p>
                </>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {!rec.checkOutAt ? (
                    <>
                      {rec.isOnBreak ? (
                        <Button
                          variant="highlight"
                          leftIcon={<Play className="h-4 w-4" aria-hidden="true" />}
                          loading={breakEndMutation.isPending}
                          onClick={() => breakEndMutation.mutate()}
                        >
                          End break ({Math.floor(liveBreakSecs / 60)}m {liveBreakSecs % 60}s)
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          leftIcon={<Coffee className="h-4 w-4" aria-hidden="true" />}
                          loading={breakStartMutation.isPending}
                          onClick={() => breakStartMutation.mutate()}
                        >
                          Start break
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                        loading={checkOutMutation.isPending}
                        onClick={() => checkOutMutation.mutate()}
                      >
                        Check out
                      </Button>
                    </>
                  ) : (
                    <StatusPill tone="success" label="Day complete" />
                  )}
                </div>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 md:grid-cols-2">
              <Stat label="Today's hours" value={fmtMinutes(liveWorkedMins)} />
              <Stat label="Break total" value={fmtMinutes(rec?.breakMinutes ?? 0)} />
              <Stat
                label="Check-in (IST)"
                value={rec?.checkInAt ? formatTimeIst(rec.checkInAt) : '—'}
              />
              <Stat
                label="Late / OT"
                value={`${rec?.lateMinutes ?? 0}m / ${rec?.overtimeMinutes ?? 0}m`}
              />
              {rec?.notes ? (
                <div className="col-span-2 rounded-[6px] border border-black/[0.08] bg-surface-sunk px-3 py-2 sm:col-span-4 md:col-span-2 dark:border-white/10">
                  <dt className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider text-ink-muted uppercase">
                    <MapPin className="h-3 w-3 text-peacock-text" aria-hidden="true" />
                    Recorded location &amp; timing
                  </dt>
                  <dd className="tabular-mono mt-0.5 text-xs font-semibold text-ink">{rec.notes}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        </PaperCard>
      )}

      {/* Attendance Heatmap */}
      <PaperCard
        header={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wider uppercase">
              Attendance Heatmap (Last 70 Days)
            </span>
            <div className="flex flex-wrap gap-2 text-[10px] font-semibold">
              <Legend swatch="bg-leaf" label="Present/Remote" />
              <Legend swatch="bg-marigold" label="Late/Half-day" />
              <Legend swatch="bg-peacock" label="Leave" />
              <Legend swatch="bg-brick" label="Absent" />
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-10 gap-1.5 sm:grid-cols-14">
          {heatmapDays.map((key) => {
            const entry = byDate.get(key);
            const color = !entry
              ? 'bg-surface-sunk'
              : entry.status === 'present' || entry.status === 'remote'
                ? 'bg-leaf'
                : entry.status === 'late' || entry.status === 'half_day'
                  ? 'bg-marigold'
                  : entry.status === 'leave'
                    ? 'bg-peacock'
                    : entry.status === 'absent'
                      ? 'bg-brick'
                      : 'bg-border-subtle';
            return (
              <div
                key={key}
                title={`${key}: ${entry ? ATTENDANCE_STATUS_LABELS[entry.status] : 'No record'}`}
                className={`h-6 w-full rounded-[3px] border border-border-strong/50 ${color}`}
              />
            );
          })}
        </div>
      </PaperCard>

      <FolderTabs
        ariaLabel="Attendance logs and corrections"
        items={[
          {
            id: 'history',
            label: 'Logs',
            content: (
              <DataTable<AttendanceDto>
                caption="Attendance history"
                rows={historyQuery.data ?? []}
                rowKey={(r) => r.id}
                loading={historyQuery.isPending}
                error={historyQuery.isError ? historyQuery.error.message : null}
                onRetry={() => void historyQuery.refetch()}
                emptyTitle="No attendance records yet"
                emptyDescription="Your check-ins and shift metrics will appear here."
                columns={[
                  {
                    key: 'date',
                    header: 'Date (IST)',
                    mono: true,
                    render: (r) => formatDateIst(`${r.dateKey}T06:00:00Z`),
                  },
                  ...(canCorrect
                    ? [
                        {
                          key: 'emp',
                          header: 'Employee',
                          render: (r: AttendanceDto) => r.employeeName || r.employeeCode || '—',
                        },
                      ]
                    : []),
                  {
                    key: 'in',
                    header: 'In',
                    mono: true,
                    render: (r) => (r.checkInAt ? formatTimeIst(r.checkInAt) : '—'),
                  },
                  {
                    key: 'out',
                    header: 'Out',
                    mono: true,
                    render: (r) => (r.checkOutAt ? formatTimeIst(r.checkOutAt) : '—'),
                  },
                  {
                    key: 'worked',
                    header: 'Worked',
                    mono: true,
                    render: (r) => fmtMinutes(r.totalWorkedMinutes),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (r) => (
                      <StatusPill
                        tone={attTone(r.status)}
                        label={ATTENDANCE_STATUS_LABELS[r.status]}
                      />
                    ),
                  },
                ]}
              />
            ),
          },
          {
            id: 'corrections',
            label: 'Corrections',
            badge: (correctionsQuery.data ?? []).filter((c) => c.status === 'pending').length || undefined,
            content: (
              <DataTable<AttendanceCorrectionDto>
                caption="Attendance correction requests"
                rows={correctionsQuery.data ?? []}
                rowKey={(r) => r.id}
                loading={correctionsQuery.isPending}
                error={correctionsQuery.isError ? correctionsQuery.error.message : null}
                onRetry={() => void correctionsQuery.refetch()}
                emptyTitle="No correction requests"
                emptyDescription="Missed a punch? Use Request correction above."
                columns={[
                  {
                    key: 'date',
                    header: 'Date',
                    mono: true,
                    render: (r) => formatDateIst(`${r.dateKey}T06:00:00Z`),
                  },
                  {
                    key: 'emp',
                    header: 'Employee',
                    render: (r) => r.employeeName || 'You',
                  },
                  { key: 'reason', header: 'Reason', render: (r) => r.reason },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (r) => (
                      <StatusPill
                        tone={
                          r.status === 'approved'
                            ? 'success'
                            : r.status === 'rejected'
                              ? 'danger'
                              : 'highlight'
                        }
                        label={r.status}
                      />
                    ),
                  },
                  ...(canCorrect
                    ? [
                        {
                          key: 'actions',
                          header: 'Review',
                          align: 'right' as const,
                          render: (r: AttendanceCorrectionDto) =>
                            r.status === 'pending' ? (
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="leaf"
                                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                                  onClick={() =>
                                    decideCorrMutation.mutate({ id: r.id, decision: 'approve' })
                                  }
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  leftIcon={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                                  onClick={() =>
                                    decideCorrMutation.mutate({ id: r.id, decision: 'reject' })
                                  }
                                >
                                  Reject
                                </Button>
                              </div>
                            ) : null,
                        },
                      ]
                    : []),
                ]}
              />
            ),
          },
        ]}
      />

      <Modal
        open={corrOpen}
        onClose={() => setCorrOpen(false)}
        title="Request attendance correction"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCorrOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={requestCorrMutation.isPending}
              onClick={() => requestCorrMutation.mutate()}
            >
              Submit request
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          {corrError ? <InlineBanner tone="error">{corrError}</InlineBanner> : null}
          <Field label="Date (YYYY-MM-DD)" htmlFor="corr-date" required>
            <Input
              id="corr-date"
              type="date"
              value={corrDate}
              onChange={(e) => setCorrDate(e.target.value)}
            />
          </Field>
          <Field label="Work mode" htmlFor="corr-mode">
            <Select
              id="corr-mode"
              value={corrMode}
              onChange={(e) => setCorrMode(e.target.value as WorkMode)}
            >
              <option value="office">Office</option>
              <option value="remote">Remote</option>
            </Select>
          </Field>
          <Field label="Reason" htmlFor="corr-reason" required>
            <Textarea
              id="corr-reason"
              placeholder="Reader offline / worked remotely..."
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk p-2.5">
      <dt className="text-[11px] text-ink-muted">{label}</dt>
      <dd className="tabular-mono mt-0.5 text-sm font-bold text-ink">{value}</dd>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-ink-muted">
      <span className={`h-3 w-3 rounded-[2px] border border-border-strong/50 ${swatch}`} />
      <span>{label}</span>
    </span>
  );
}
