import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Plus } from 'lucide-react';
import {
  formatDateIst,
  type TicketCategory,
  type TicketDto,
  type TicketPriority,
  type TicketStatus,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { helpdeskApi } from '@/lib/operationsApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  PaperCard,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

export function HelpdeskPage() {
  return (
    <AppShell>
      <RequireAuth permission="helpdesk:own">
        <HelpdeskInner />
      </RequireAuth>
    </AppShell>
  );
}

function HelpdeskInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const canHandle = can('helpdesk:handle');

  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<TicketDto | null>(null);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<TicketCategory>('hr');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [description, setDescription] = useState('');

  const [comment, setComment] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');

  const ticketsQ = useQuery({ queryKey: ['helpdesk'], queryFn: helpdeskApi.list });

  const createTicket = useMutation({
    mutationFn: () => helpdeskApi.create({ subject, category, priority, description }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['helpdesk'] });
      setCreateOpen(false);
      setSubject('');
      setDescription('');
      pushToast({ tone: 'success', title: 'Helpdesk ticket raised' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not raise ticket',
        description: err instanceof ApiClientError ? err.message : 'Check fields.',
      }),
  });

  const updateTicket = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TicketStatus }) =>
      helpdeskApi.update(id, { status, resolutionNote: resolutionNote || undefined }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['helpdesk'] });
      setSelected(res.ticket);
      pushToast({ tone: 'info', title: `Ticket marked ${res.ticket.status.replace('_', ' ')}` });
    },
  });

  const postComment = useMutation({
    mutationFn: () => helpdeskApi.addComment(selected!.id, comment),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['helpdesk'] });
      setSelected(res.ticket);
      setComment('');
      pushToast({ tone: 'success', title: 'Reply added' });
    },
  });

  const tickets = ticketsQ.data?.tickets ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            {canHandle ? 'Helpdesk Queue' : 'My Helpdesk Tickets'}
          </h1>
          <p className="text-sm text-ink-muted">
            {canHandle
              ? 'Respond to employee IT, HR, payroll, and facilities requests.'
              : 'Raise a request and track replies from HR or Admin.'}
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setCreateOpen(true)}
        >
          Raise ticket
        </Button>
      </div>

      {tickets.length === 0 ? (
        <EmptyState
          title="No helpdesk tickets"
          description="Need help with IT, payroll, or facilities? Raise a ticket above."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {tickets.map((t) => (
            <PaperCard
              key={t.id}
              accent={t.priority === 'urgent' ? 'brick' : t.status === 'resolved' ? 'leaf' : 'peacock'}
              header={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="tabular-mono text-xs font-bold text-ink">{t.ticketCode}</span>
                  <div className="flex items-center gap-1.5">
                    <StatusPill
                      tone={t.priority === 'urgent' || t.priority === 'high' ? 'danger' : t.priority === 'medium' ? 'highlight' : 'neutral'}
                      label={t.priority}
                    />
                    <StatusPill
                      tone={t.status === 'resolved' || t.status === 'closed' ? 'success' : t.status === 'in_progress' ? 'primary' : 'neutral'}
                      label={t.status.replace('_', ' ')}
                    />
                  </div>
                </div>
              }
            >
              <p className="font-display text-sm font-bold text-ink">{t.subject}</p>
              <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{t.description}</p>
              <div className="mt-3 flex items-center justify-between border-t border-dashed border-border-strong pt-2.5 text-xs text-ink-muted">
                <span>
                  {t.category.toUpperCase()} · {formatDateIst(t.createdAt)}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setSelected(t);
                    setResolutionNote(t.resolutionNote ?? '');
                  }}
                >
                  Open ({t.comments.length})
                </Button>
              </div>
            </PaperCard>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Raise helpdesk ticket">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createTicket.mutate(); }}>
          <Field label="Subject" htmlFor="tkt-subj" required>
            <Input id="tkt-subj" value={subject} onChange={(e) => setSubject(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Category" htmlFor="tkt-cat">
              <Select id="tkt-cat" value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)}>
                <option value="it">IT</option>
                <option value="hr">HR</option>
                <option value="payroll">Payroll</option>
                <option value="facilities">Facilities</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Priority" htmlFor="tkt-prio">
              <Select id="tkt-prio" value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </Field>
          </div>
          <Field label="Description" htmlFor="tkt-desc" required>
            <Textarea id="tkt-desc" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={createTicket.isPending}>Submit ticket</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.ticketCode} · ${selected.subject}` : 'Ticket'}
      >
        {selected ? (
          <div className="space-y-4">
            <p className="text-sm text-ink">{selected.description}</p>
            {canHandle ? (
              <div className="space-y-2 rounded-[4px] border-[1.5px] border-border-strong bg-surface-sunk p-3">
                <Field label="Resolution note" htmlFor="tkt-res">
                  <Input id="tkt-res" value={resolutionNote} onChange={(e) => setResolutionNote(e.target.value)} />
                </Field>
                <div className="flex flex-wrap gap-1.5">
                  {(['open', 'in_progress', 'resolved', 'closed'] as TicketStatus[]).map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant={selected.status === st ? 'highlight' : 'secondary'}
                      onClick={() => updateTicket.mutate({ id: selected.id, status: st })}
                    >
                      {st.replace('_', ' ')}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                Conversation ({selected.comments.length})
              </p>
              {selected.comments.length === 0 ? (
                <p className="text-xs text-ink-muted">No replies yet.</p>
              ) : (
                <ul className="max-h-48 space-y-2 overflow-y-auto">
                  {selected.comments.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-[4px] border-[1.5px] border-border-strong bg-surface p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between text-ink-muted">
                        <span className="font-semibold text-ink">{c.authorName} ({c.authorRole})</span>
                        <span className="tabular-mono">{formatDateIst(c.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-ink">{c.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (comment.trim()) postComment.mutate();
              }}
            >
              <Input
                aria-label="Reply message"
                placeholder="Write a reply..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <Button variant="primary" size="sm" type="submit" loading={postComment.isPending}>
                Send
              </Button>
            </form>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
