import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Plus,
  Stamp,
  Ticket,
  XCircle,
} from 'lucide-react';
import { formatDateIst, type LeaveRequestDto } from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { orgApi } from '@/lib/orgApi';
import { leaveApi } from '@/lib/workforceApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  Checkbox,
  EmptyState,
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
  TicketCard,
  useToast,
} from '@/components/ui';

export function LeavePage() {
  return (
    <AppShell>
      <RequireAuth permission="leave:read_own">
        <LeaveInner />
      </RequireAuth>
    </AppShell>
  );
}

function LeaveInner() {
  const { user, can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const canApprove = can('leave:approve');

  const [applyOpen, setApplyOpen] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDateKey, setStartDateKey] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDateKey, setEndDateKey] = useState(() => new Date().toISOString().slice(0, 10));
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [stampedId, setStampedId] = useState<string | null>(null);

  const balancesQuery = useQuery({ queryKey: ['leave', 'balances'], queryFn: () => leaveApi.balances() });
  const typesQuery = useQuery({ queryKey: ['org', 'leave-types'], queryFn: orgApi.leaveTypes.list });
  const requestsQuery = useQuery({ queryKey: ['leave', 'requests'], queryFn: () => leaveApi.listRequests() });

  const applyMutation = useMutation({
    mutationFn: () =>
      leaveApi.apply({
        leaveTypeId,
        startDateKey,
        endDateKey: halfDay ? startDateKey : endDateKey,
        halfDay,
        reason,
      }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['leave'] });
      setApplyOpen(false);
      setReason('');
      pushToast({
        tone: 'success',
        title: `Leave applied (${created.daysCount} day${created.daysCount === 1 ? '' : 's'})`,
        description: created.clash.hasWarning
          ? `Heads up: ${created.clash.overlappingCount} peer(s) in your team overlap.`
          : 'Holidays and weekly offs excluded automatically.',
      });
    },
    onError: (err) => setApplyError(err instanceof ApiClientError ? err.message : 'Could not apply.'),
  });

  const cancelMutation = useMutation({
    mutationFn: leaveApi.cancel,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['leave'] });
      pushToast({ tone: 'info', title: 'Leave request cancelled' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Cancel failed',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      leaveApi.decide(id, decision),
    onSuccess: (_res, vars) => {
      if (vars.decision === 'approve') {
        setStampedId(vars.id);
        window.setTimeout(() => {
          void qc.invalidateQueries({ queryKey: ['leave'] });
          void qc.invalidateQueries({ queryKey: ['attendance'] });
        }, 420);
      } else {
        void qc.invalidateQueries({ queryKey: ['leave'] });
      }
      pushToast({
        tone: vars.decision === 'approve' ? 'success' : 'info',
        title: vars.decision === 'approve' ? 'Stamped APPROVED' : 'Leave rejected',
      });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Action blocked',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const balances = balancesQuery.data?.items ?? [];
  const allRequests = requestsQuery.data ?? [];
  const pendingQueue = allRequests.filter((r) => r.status === 'pending');

  const accents: Array<'peacock' | 'leaf' | 'marigold' | 'brick'> = [
    'peacock',
    'leaf',
    'marigold',
    'brick',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Leave</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Holidays and shift weekly offs are excluded automatically. Overlapping requests and
            negative paid balances are blocked.
          </p>
        </div>
        <Button
          variant="primary"
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => {
            setApplyError(null);
            if (!leaveTypeId && typesQuery.data?.[0]) setLeaveTypeId(typesQuery.data[0].id);
            setApplyOpen(true);
          }}
        >
          Apply leave
        </Button>
      </div>

      {/* Leave Balances as Paper Tickets */}
      {balancesQuery.isPending ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : !balancesQuery.data?.hasProfile ? (
        <InlineBanner tone="warning" title="Employee record needed">
          Ask HR or Admin to link an employee record matching your work email to initialize leave
          tickets.
        </InlineBanner>
      ) : balances.length === 0 ? (
        <EmptyState
          title="No leave types configured yet"
          description="Admin can create Casual, Sick, Earned, or Unpaid leave types inside Company Setup."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {balances.map((b, i) => (
            <TicketCard
              key={b.id}
              title={b.leaveTypeName}
              code={b.leaveTypeCode}
              value={b.paid ? b.available : '∞'}
              unit={b.paid ? 'days left' : 'unpaid'}
              accent={accents[i % accents.length]}
              footer={
                <span className="inline-flex items-center gap-1.5">
                  <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {b.paid ? `Used ${b.used} · Pending ${b.pending}` : 'Always allowed'}
                  </span>
                </span>
              }
            />
          ))}
        </div>
      )}

      <FolderTabs
        ariaLabel="Leave requests and approvals"
        items={[
          {
            id: 'requests',
            label: 'Requests & Timeline',
            badge: allRequests.length || undefined,
            content: (
              <div className="space-y-3">
                {requestsQuery.isPending ? (
                  <Skeleton className="h-32 w-full" />
                ) : allRequests.length === 0 ? (
                  <EmptyState
                    title="No leave requests yet"
                    description="Click Apply leave to submit your first request."
                  />
                ) : (
                  allRequests.map((reqItem) => (
                    <LeaveCard
                      key={reqItem.id}
                      item={reqItem}
                      isOwn={reqItem.userId === user?.id}
                      canApprove={false}
                      isJustStamped={false}
                      onCancel={() => cancelMutation.mutate(reqItem.id)}
                      onDecide={() => {}}
                    />
                  ))
                )}
              </div>
            ),
          },
          ...(canApprove
            ? [
                {
                  id: 'queue',
                  label: 'Approval Queue',
                  badge: pendingQueue.length || undefined,
                  content: (
                    <div className="space-y-3">
                      {pendingQueue.length === 0 ? (
                        <EmptyState
                          title="Approval queue is clear"
                          description="Pending employee requests and team clash warnings will appear here."
                        />
                      ) : (
                        pendingQueue.map((reqItem) => (
                          <LeaveCard
                            key={reqItem.id}
                            item={reqItem}
                            isOwn={reqItem.userId === user?.id}
                            canApprove
                            isJustStamped={stampedId === reqItem.id}
                            onCancel={() => {}}
                            onDecide={(decision) =>
                              decideMutation.mutate({ id: reqItem.id, decision })
                            }
                          />
                        ))
                      )}
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />

      <Modal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="Apply for leave"
        description="Working days exclude company holidays and your shift weekly offs."
        footer={
          <>
            <Button variant="secondary" onClick={() => setApplyOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={applyMutation.isPending}
              onClick={() => applyMutation.mutate()}
            >
              Submit leave request
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          {applyError ? <InlineBanner tone="error">{applyError}</InlineBanner> : null}
          <Field label="Leave type" htmlFor="lv-type" required>
            <Select
              id="lv-type"
              value={leaveTypeId}
              onChange={(e) => setLeaveTypeId(e.target.value)}
            >
              <option value="">Select leave type…</option>
              {(typesQuery.data ?? []).map((lt) => (
                <option key={lt.id} value={lt.id}>
                  {lt.name} ({lt.code}) — {lt.paid ? `${lt.annualQuota}d/yr` : 'Unpaid'}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Start date" htmlFor="lv-start" required>
              <Input
                id="lv-start"
                type="date"
                value={startDateKey}
                onChange={(e) => {
                  setStartDateKey(e.target.value);
                  if (halfDay || endDateKey < e.target.value) setEndDateKey(e.target.value);
                }}
              />
            </Field>
            <Field label="End date" htmlFor="lv-end" required>
              <Input
                id="lv-end"
                type="date"
                disabled={halfDay}
                value={halfDay ? startDateKey : endDateKey}
                onChange={(e) => setEndDateKey(e.target.value)}
              />
            </Field>
          </div>
          <Checkbox
            label="Half-day leave"
            checked={halfDay}
            onChange={(e) => setHalfDay(e.target.checked)}
          />
          <Field label="Reason" htmlFor="lv-reason" required>
            <Textarea
              id="lv-reason"
              placeholder="Family travel / medical appointment..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function LeaveCard({
  item,
  isOwn,
  canApprove,
  isJustStamped,
  onCancel,
  onDecide,
}: {
  item: LeaveRequestDto;
  isOwn: boolean;
  canApprove: boolean;
  isJustStamped: boolean;
  onCancel: () => void;
  onDecide: (d: 'approve' | 'reject') => void;
}) {
  return (
    <PaperCard padding="sm" className="relative">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-bold text-ink">
              {item.employeeName || 'Employee'} · {item.leaveTypeName}
            </span>
            <StatusPill
              tone={
                item.status === 'approved'
                  ? 'success'
                  : item.status === 'rejected'
                    ? 'danger'
                    : item.status === 'cancelled'
                      ? 'neutral'
                      : 'highlight'
              }
              label={item.status}
            />
          </div>
          <p className="tabular-mono text-xs text-ink-muted">
            {formatDateIst(`${item.startDateKey}T06:00:00Z`)} →{' '}
            {formatDateIst(`${item.endDateKey}T06:00:00Z`)} · {item.daysCount} day
            {item.daysCount === 1 ? '' : 's'}
            {item.halfDay ? ' (Half day)' : ''}
          </p>
          <p className="text-sm text-ink">{item.reason}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isJustStamped ? (
            <RubberStamp label="Approved" tone="leaf" animateIn angle={-6} />
          ) : canApprove && item.status === 'pending' ? (
            isOwn ? (
              <StatusPill tone="neutral" label="Self-approval blocked" />
            ) : (
              <>
                <Button
                  size="sm"
                  variant="leaf"
                  leftIcon={<Stamp className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onDecide('approve')}
                >
                  Stamp approve
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onDecide('reject')}
                >
                  Reject
                </Button>
              </>
            )
          ) : null}

          {!canApprove && isOwn && item.status === 'pending' ? (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onCancel}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      </div>

      {item.clash.hasWarning ? (
        <div className="mt-3">
          <InlineBanner tone="warning" title="Team leave clash warning">
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {item.clash.overlappingCount} other member(s) away in {item.departmentName || 'team'}:{' '}
              {item.clash.overlappingNames.join(', ')}
            </span>
          </InlineBanner>
        </div>
      ) : null}

      {/* Status Timeline */}
      {item.timeline.length > 0 ? (
        <ol className="mt-3 flex flex-wrap gap-2 border-t border-border-subtle pt-2.5 text-[11px] text-ink-muted">
          {item.timeline.map((ev, idx) => (
            <li
              key={idx}
              className="inline-flex items-center gap-1 rounded-[3px] border border-border-subtle bg-surface-sunk px-2 py-0.5"
            >
              <CheckCircle2 className="h-3 w-3 text-peacock-text" aria-hidden="true" />
              <span className="font-semibold capitalize">{ev.status}</span>
              <span>· {ev.note}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </PaperCard>
  );
}
