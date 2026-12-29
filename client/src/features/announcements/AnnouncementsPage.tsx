import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Megaphone, Pin, Plus } from 'lucide-react';
import { formatDateIst, type AnnouncementCategory } from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { announcementsApi } from '@/lib/operationsApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  Checkbox,
  EmptyState,
  Field,
  Input,
  Modal,
  PaperCard,
  RubberStamp,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

export function AnnouncementsPage() {
  return (
    <AppShell>
      <RequireAuth permission="announcements:read">
        <AnnouncementsInner />
      </RequireAuth>
    </AppShell>
  );
}

function AnnouncementsInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const canCreate = can('announcements:create');

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [pinned, setPinned] = useState(false);

  const listQ = useQuery({ queryKey: ['announcements'], queryFn: announcementsApi.list });

  const create = useMutation({
    mutationFn: () => announcementsApi.create({ title, body, category, pinned }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['announcements'] });
      setOpen(false);
      setTitle('');
      setBody('');
      setPinned(false);
      pushToast({ tone: 'success', title: 'Announcement posted' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not post announcement',
        description: err instanceof ApiClientError ? err.message : 'Check fields.',
      }),
  });

  const ack = useMutation({
    mutationFn: (id: string) => announcementsApi.acknowledge(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['announcements'] });
      pushToast({ tone: 'success', title: 'Acknowledged' });
    },
  });

  const items = listQ.data?.announcements ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Notice Board</h1>
          <p className="text-sm text-ink-muted">
            Company announcements, policy updates, and events. Acknowledge notices once read.
          </p>
        </div>
        {canCreate ? (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setOpen(true)}
          >
            Post notice
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No announcements yet"
          description="HR and Admin notices will appear on this board."
        />
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <PaperCard
              key={a.id}
              accent={a.category === 'urgent' ? 'brick' : a.pinned ? 'marigold' : 'peacock'}
              header={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Megaphone className="h-4 w-4 text-peacock-text" aria-hidden="true" />
                    <span className="font-display text-sm font-bold text-ink">{a.title}</span>
                    {a.pinned ? (
                      <StatusPill tone="highlight" label="Pinned" />
                    ) : null}
                    <StatusPill
                      tone={a.category === 'urgent' ? 'danger' : a.category === 'policy' ? 'primary' : 'neutral'}
                      label={a.category}
                    />
                  </div>
                  {a.acknowledgedByMe ? <RubberStamp label="Read" tone="leaf" angle={-4} /> : null}
                </div>
              }
            >
              <p className="whitespace-pre-line text-sm text-ink">{a.body}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-ink-muted">
                <span className="tabular-mono inline-flex items-center gap-1.5">
                  {a.pinned ? <Pin className="h-3 w-3" aria-hidden="true" /> : null}
                  Posted by {a.authorName} · {formatDateIst(a.createdAt)} · {a.acknowledgedCount} acknowledged
                </span>
                {a.acknowledgedByMe ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-leaf-text">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Acknowledged
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="leaf"
                    loading={ack.isPending}
                    onClick={() => ack.mutate(a.id)}
                  >
                    Acknowledge
                  </Button>
                )}
              </div>
            </PaperCard>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Post announcement">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <Field label="Title" htmlFor="ann-title" required>
            <Input id="ann-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </Field>
          <Field label="Category" htmlFor="ann-cat">
            <Select id="ann-cat" value={category} onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}>
              <option value="general">General</option>
              <option value="policy">Policy</option>
              <option value="event">Event</option>
              <option value="urgent">Urgent</option>
            </Select>
          </Field>
          <Field label="Message" htmlFor="ann-body" required>
            <Textarea id="ann-body" rows={4} value={body} onChange={(e) => setBody(e.target.value)} required />
          </Field>
          <Checkbox label="Pin to top of notice board" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={create.isPending}>Publish</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
