import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Plus, Star, Target } from 'lucide-react';
import {
  formatDateIst,
  type GoalStatus,
  type ReviewDto,
  type TaskStatus,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { performanceApi } from '@/lib/operationsApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  DataTable,
  EmptyState,
  Field,
  FolderTabs,
  Input,
  Modal,
  PaperCard,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

export function PerformancePage() {
  return (
    <AppShell>
      <RequireAuth permission="reviews:self">
        <PerformanceInner />
      </RequireAuth>
    </AppShell>
  );
}

function PerformanceInner() {
  const { user, can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const canManageCycles = can('reviews:manage_cycles');
  const canReadAllReviews = can('reviews:read_all');

  const [cycleModal, setCycleModal] = useState(false);
  const [selfModal, setSelfModal] = useState(false);
  const [completeTarget, setCompleteTarget] = useState<ReviewDto | null>(null);
  const [goalModal, setGoalModal] = useState(false);
  const [taskModal, setTaskModal] = useState(false);

  const [cycleTitle, setCycleTitle] = useState('');
  const [cyclePeriod, setCyclePeriod] = useState('H1 2027');
  const [cycleStart, setCycleStart] = useState('2027-01-01');
  const [cycleEnd, setCycleEnd] = useState('2027-06-30');

  const [selfCycleId, setSelfCycleId] = useState('');
  const [selfSummary, setSelfSummary] = useState('');
  const [selfRating, setSelfRating] = useState('4');

  const [mgrFeedback, setMgrFeedback] = useState('');
  const [finalRating, setFinalRating] = useState('4');

  const [goalTitle, setGoalTitle] = useState('');
  const [goalDesc, setGoalDesc] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');

  const cyclesQ = useQuery({ queryKey: ['perf', 'cycles'], queryFn: performanceApi.cycles });
  const reviewsQ = useQuery({ queryKey: ['perf', 'reviews'], queryFn: performanceApi.reviews });
  const goalsQ = useQuery({ queryKey: ['perf', 'goals'], queryFn: performanceApi.goals });
  const tasksQ = useQuery({ queryKey: ['perf', 'tasks'], queryFn: performanceApi.tasks });

  const activeCycles = (cyclesQ.data?.cycles ?? []).filter((c) => c.status === 'active');

  const createCycle = useMutation({
    mutationFn: () =>
      performanceApi.createCycle({
        title: cycleTitle,
        periodLabel: cyclePeriod,
        startDate: cycleStart,
        endDate: cycleEnd,
        status: 'active',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perf', 'cycles'] });
      setCycleModal(false);
      setCycleTitle('');
      pushToast({ tone: 'success', title: 'Review cycle created' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Failed to create cycle',
        description: err instanceof ApiClientError ? err.message : 'Check dates.',
      }),
  });

  const submitSelf = useMutation({
    mutationFn: () =>
      performanceApi.submitSelf({
        cycleId: selfCycleId || activeCycles[0]?.id || '',
        selfSummary,
        selfRating: Number(selfRating),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perf', 'reviews'] });
      setSelfModal(false);
      setSelfSummary('');
      pushToast({ tone: 'success', title: 'Self-review submitted' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not submit self-review',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      }),
  });

  const completeReview = useMutation({
    mutationFn: () =>
      performanceApi.completeReview(completeTarget!.id, {
        managerFeedback: mgrFeedback,
        finalRating: Number(finalRating),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perf', 'reviews'] });
      setCompleteTarget(null);
      setMgrFeedback('');
      pushToast({ tone: 'success', title: 'Review finalized' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Cannot finalize review',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      }),
  });

  const createGoal = useMutation({
    mutationFn: () =>
      performanceApi.createGoal({ title: goalTitle, description: goalDesc || undefined, progressPct: 0, status: 'not_started' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perf', 'goals'] });
      setGoalModal(false);
      setGoalTitle('');
      setGoalDesc('');
      pushToast({ tone: 'success', title: 'Goal added' });
    },
  });

  const updateGoal = useMutation({
    mutationFn: ({ id, status, progressPct }: { id: string; status: GoalStatus; progressPct: number }) =>
      performanceApi.updateGoal(id, { status, progressPct }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['perf', 'goals'] }),
  });

  const createTask = useMutation({
    mutationFn: () =>
      performanceApi.createTask({ title: taskTitle, priority: taskPriority, status: 'todo' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perf', 'tasks'] });
      setTaskModal(false);
      setTaskTitle('');
      pushToast({ tone: 'success', title: 'Task added' });
    },
  });

  const updateTask = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) =>
      performanceApi.updateTask(id, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['perf', 'tasks'] }),
  });

  const reviews = reviewsQ.data?.reviews ?? [];
  const goals = goalsQ.data?.goals ?? [];
  const tasks = tasksQ.data?.tasks ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Performance, Goals &amp; Tasks</h1>
          <p className="text-sm text-ink-muted">
            Self-reviews, cycles, goals, and tasks. Reporting managers see team goals and tasks (never salary).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Star className="h-4 w-4" aria-hidden="true" />}
            disabled={activeCycles.length === 0}
            onClick={() => {
              setSelfCycleId(activeCycles[0]?.id ?? '');
              setSelfModal(true);
            }}
          >
            Self-review
          </Button>
          {canManageCycles ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setCycleModal(true)}
            >
              New cycle
            </Button>
          ) : null}
        </div>
      </div>

      <FolderTabs
        ariaLabel="Performance sections"
        defaultTabId="reviews"
        items={[
          {
            id: 'reviews',
            label: `Reviews (${reviews.length})`,
            content: (
              <div className="space-y-4">
                {(cyclesQ.data?.cycles ?? []).length > 0 ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {(cyclesQ.data?.cycles ?? []).map((c) => (
                      <PaperCard key={c.id} padding="sm" accent="marigold">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-display text-sm font-bold text-ink">{c.title}</p>
                            <p className="tabular-mono text-xs text-ink-muted">
                              {c.periodLabel} · {formatDateIst(c.startDate)} – {formatDateIst(c.endDate)}
                            </p>
                          </div>
                          <StatusPill tone={c.status === 'active' ? 'success' : 'neutral'} label={c.status} />
                        </div>
                      </PaperCard>
                    ))}
                  </div>
                ) : null}
                {reviews.length === 0 ? (
                  <EmptyState
                    title="No reviews yet"
                    description="Submit your self-review once an active cycle is available."
                  />
                ) : (
                  <DataTable
                    caption="Performance reviews"
                    rows={reviews}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'cycle', header: 'Cycle', render: (r) => r.cycleTitle ?? '—' },
                      { key: 'user', header: 'Employee', render: (r) => r.userName ?? 'Me' },
                      { key: 'self', header: 'Self', render: (r) => <span className="tabular-mono">{r.selfRating ?? '—'}/5</span> },
                      { key: 'final', header: 'Final', render: (r) => <span className="tabular-mono">{r.finalRating ?? '—'}/5</span> },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (r) => (
                          <StatusPill
                            tone={r.status === 'completed' ? 'success' : r.status === 'self_submitted' ? 'primary' : 'neutral'}
                            label={r.status.replace('_', ' ')}
                          />
                        ),
                      },
                      ...(canReadAllReviews
                        ? [
                            {
                              key: 'actions',
                              header: 'Action',
                              render: (r: ReviewDto) =>
                                r.status !== 'completed' && r.userId !== user?.id ? (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    onClick={() => {
                                      setCompleteTarget(r);
                                      setFinalRating(String(r.selfRating ?? 4));
                                    }}
                                  >
                                    Finalize
                                  </Button>
                                ) : (
                                  <span className="text-xs text-ink-muted">—</span>
                                ),
                            },
                          ]
                        : []),
                    ]}
                  />
                )}
              </div>
            ),
          },
          {
            id: 'goals',
            label: `Goals (${goals.length})`,
            content: (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Target className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setGoalModal(true)}
                  >
                    Add goal
                  </Button>
                </div>
                {goals.length === 0 ? (
                  <EmptyState title="No goals yet" description="Track quarterly or annual goals here." />
                ) : (
                  <DataTable
                    caption="Goals"
                    rows={goals}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'title', header: 'Goal', render: (r) => <span className="font-semibold">{r.title}</span> },
                      { key: 'owner', header: 'Owner', render: (r) => r.ownerName ?? 'Me' },
                      { key: 'progress', header: 'Progress', render: (r) => <span className="tabular-mono">{r.progressPct}%</span> },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (r) => (
                          <Select
                            aria-label={`Goal status for ${r.title}`}
                            value={r.status}
                            disabled={r.ownerUserId !== user?.id && user?.role !== 'admin'}
                            onChange={(e) => {
                              const status = e.target.value as GoalStatus;
                              updateGoal.mutate({
                                id: r.id,
                                status,
                                progressPct: status === 'completed' ? 100 : status === 'in_progress' ? Math.max(r.progressPct, 50) : 0,
                              });
                            }}
                          >
                            <option value="not_started">Not started</option>
                            <option value="in_progress">In progress</option>
                            <option value="completed">Completed</option>
                          </Select>
                        ),
                      },
                    ]}
                  />
                )}
              </div>
            ),
          },
          {
            id: 'tasks',
            label: `Tasks (${tasks.length})`,
            content: (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<CheckSquare className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setTaskModal(true)}
                  >
                    Add task
                  </Button>
                </div>
                {tasks.length === 0 ? (
                  <EmptyState title="No tasks assigned" description="Add personal or team tasks here." />
                ) : (
                  <DataTable
                    caption="Tasks"
                    rows={tasks}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'title', header: 'Task', render: (r) => <span className="font-semibold">{r.title}</span> },
                      { key: 'assignee', header: 'Assignee', render: (r) => r.assigneeName ?? 'Me' },
                      { key: 'priority', header: 'Priority', render: (r) => <StatusPill tone={r.priority === 'high' ? 'danger' : r.priority === 'medium' ? 'highlight' : 'neutral'} label={r.priority} /> },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (r) => (
                          <Select
                            aria-label={`Task status for ${r.title}`}
                            value={r.status}
                            onChange={(e) => updateTask.mutate({ id: r.id, status: e.target.value as TaskStatus })}
                          >
                            <option value="todo">To do</option>
                            <option value="in_progress">In progress</option>
                            <option value="done">Done</option>
                            <option value="blocked">Blocked</option>
                          </Select>
                        ),
                      },
                    ]}
                  />
                )}
              </div>
            ),
          },
        ]}
      />

      <Modal open={cycleModal} onClose={() => setCycleModal(false)} title="Create review cycle">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createCycle.mutate(); }}>
          <Field label="Title" htmlFor="cyc-title" required>
            <Input id="cyc-title" value={cycleTitle} onChange={(e) => setCycleTitle(e.target.value)} required />
          </Field>
          <Field label="Period label" htmlFor="cyc-period" required>
            <Input id="cyc-period" value={cyclePeriod} onChange={(e) => setCyclePeriod(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Start date" htmlFor="cyc-start" required>
              <Input id="cyc-start" type="date" value={cycleStart} onChange={(e) => setCycleStart(e.target.value)} required />
            </Field>
            <Field label="End date" htmlFor="cyc-end" required>
              <Input id="cyc-end" type="date" value={cycleEnd} onChange={(e) => setCycleEnd(e.target.value)} required />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setCycleModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={createCycle.isPending}>Create cycle</Button>
          </div>
        </form>
      </Modal>

      <Modal open={selfModal} onClose={() => setSelfModal(false)} title="Submit self-review">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitSelf.mutate(); }}>
          <Field label="Review cycle" htmlFor="self-cycle" required>
            <Select id="self-cycle" value={selfCycleId} onChange={(e) => setSelfCycleId(e.target.value)}>
              {activeCycles.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </Select>
          </Field>
          <Field label="Self rating (1–5)" htmlFor="self-rating" required>
            <Select id="self-rating" value={selfRating} onChange={(e) => setSelfRating(e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
            </Select>
          </Field>
          <Field label="Achievements & summary" htmlFor="self-summary" required>
            <Textarea id="self-summary" rows={4} value={selfSummary} onChange={(e) => setSelfSummary(e.target.value)} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setSelfModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={submitSelf.isPending}>Submit</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(completeTarget)} onClose={() => setCompleteTarget(null)} title="Finalize review">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); completeReview.mutate(); }}>
          <Field label="Final rating (1–5)" htmlFor="fin-rating" required>
            <Select id="fin-rating" value={finalRating} onChange={(e) => setFinalRating(e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
            </Select>
          </Field>
          <Field label="Feedback" htmlFor="fin-feedback" required>
            <Textarea id="fin-feedback" rows={4} value={mgrFeedback} onChange={(e) => setMgrFeedback(e.target.value)} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setCompleteTarget(null)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={completeReview.isPending}>Finalize review</Button>
          </div>
        </form>
      </Modal>

      <Modal open={goalModal} onClose={() => setGoalModal(false)} title="Add goal">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createGoal.mutate(); }}>
          <Field label="Goal title" htmlFor="goal-title" required>
            <Input id="goal-title" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} required />
          </Field>
          <Field label="Details" htmlFor="goal-desc">
            <Textarea id="goal-desc" rows={3} value={goalDesc} onChange={(e) => setGoalDesc(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setGoalModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={createGoal.isPending}>Save goal</Button>
          </div>
        </form>
      </Modal>

      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Add task">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createTask.mutate(); }}>
          <Field label="Task title" htmlFor="task-title" required>
            <Input id="task-title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required />
          </Field>
          <Field label="Priority" htmlFor="task-prio">
            <Select id="task-prio" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as 'low' | 'medium' | 'high')}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setTaskModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={createTask.isPending}>Save task</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
