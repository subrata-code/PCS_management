import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Laptop, Plus } from 'lucide-react';
import type { AssetCategory, AssetDto } from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { assetsApi } from '@/lib/operationsApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

export function AssetsPage() {
  return (
    <AppShell>
      <RequireAuth permission="assets:read_own">
        <AssetsInner />
      </RequireAuth>
    </AppShell>
  );
}

function AssetsInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const canManage = can('assets:manage');
  const canAssign = can('assets:assign');

  const [createOpen, setCreateOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<AssetDto | null>(null);
  const [issueTarget, setIssueTarget] = useState<AssetDto | null>(null);

  const [tag, setTag] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('laptop');
  const [serial, setSerial] = useState('');

  const [assigneeUserId, setAssigneeUserId] = useState('');
  const [condNote, setCondNote] = useState('');
  const [issueNote, setIssueNote] = useState('');

  const assetsQ = useQuery({ queryKey: ['assets'], queryFn: assetsApi.list });

  const createAsset = useMutation({
    mutationFn: () =>
      assetsApi.create({
        assetTag: tag,
        name,
        category,
        serialNumber: serial || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['assets'] });
      setCreateOpen(false);
      setTag('');
      setName('');
      setSerial('');
      pushToast({ tone: 'success', title: 'Asset registered' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not add asset',
        description: err instanceof ApiClientError ? err.message : 'Check tag uniqueness.',
      }),
  });

  const assignAsset = useMutation({
    mutationFn: () =>
      assetsApi.assign(assignTarget!.id, {
        assigneeUserId,
        conditionNote: condNote || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['assets'] });
      setAssignTarget(null);
      setAssigneeUserId('');
      setCondNote('');
      pushToast({ tone: 'success', title: 'Asset assigned' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Assignment failed',
        description: err instanceof ApiClientError ? err.message : 'Verify user ID.',
      }),
  });

  const returnAsset = useMutation({
    mutationFn: (id: string) => assetsApi.returnAsset(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['assets'] });
      pushToast({ tone: 'info', title: 'Asset returned to inventory' });
    },
  });

  const reportIssue = useMutation({
    mutationFn: () => assetsApi.reportIssue(issueTarget!.id, issueNote),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['assets'] });
      setIssueTarget(null);
      setIssueNote('');
      pushToast({ tone: 'warning', title: 'Issue reported' });
    },
  });

  const assets = assetsQ.data?.assets ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            {canManage || canAssign ? 'Company Assets' : 'My Assigned Assets'}
          </h1>
          <p className="text-sm text-ink-muted">
            {canManage
              ? 'Full inventory management, assignments, and reported issues.'
              : canAssign
                ? 'Assign and track company hardware across employees.'
                : 'View devices assigned to you and report any hardware issue.'}
          </p>
        </div>
        {canManage ? (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setCreateOpen(true)}
          >
            Add asset
          </Button>
        ) : null}
      </div>

      {assets.length === 0 ? (
        <EmptyState
          title="No assets to display"
          description={canManage ? 'Register your first laptop, monitor, or ID card.' : 'No company assets are currently assigned to you.'}
        />
      ) : (
        <DataTable
          caption="Company assets"
          rows={assets}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'tag',
              header: 'Asset tag',
              render: (r) => (
                <span className="tabular-mono inline-flex items-center gap-1.5 font-semibold">
                  <Laptop className="h-3.5 w-3.5 text-peacock-text" aria-hidden="true" />
                  {r.assetTag}
                </span>
              ),
            },
            { key: 'name', header: 'Item', render: (r) => r.name },
            { key: 'cat', header: 'Category', render: (r) => r.category.replace('_', ' ') },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusPill
                    tone={r.status === 'available' ? 'success' : r.status === 'assigned' ? 'primary' : 'highlight'}
                    label={r.status}
                  />
                  {r.activeAssignment?.issueReported ? (
                    <StatusPill tone="danger" label="Issue reported" />
                  ) : null}
                </div>
              ),
            },
            {
              key: 'holder',
              header: 'Assigned to',
              render: (r) => r.activeAssignment?.assigneeName ?? r.activeAssignment?.assigneeUserId ?? '—',
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  {canAssign && r.status === 'available' ? (
                    <Button size="sm" variant="primary" onClick={() => setAssignTarget(r)}>
                      Assign
                    </Button>
                  ) : null}
                  {canAssign && r.status === 'assigned' ? (
                    <Button size="sm" variant="secondary" onClick={() => returnAsset.mutate(r.id)}>
                      Return
                    </Button>
                  ) : null}
                  {r.activeAssignment ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => setIssueTarget(r)}
                    >
                      Report issue
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register asset">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createAsset.mutate(); }}>
          <Field label="Asset tag" htmlFor="as-tag" required>
            <Input id="as-tag" placeholder="OP-LAP-001" value={tag} onChange={(e) => setTag(e.target.value)} required />
          </Field>
          <Field label="Item name" htmlFor="as-name" required>
            <Input id="as-name" placeholder="ThinkPad T14 Gen 4" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Category" htmlFor="as-cat">
              <Select id="as-cat" value={category} onChange={(e) => setCategory(e.target.value as AssetCategory)}>
                <option value="laptop">Laptop</option>
                <option value="phone">Phone</option>
                <option value="monitor">Monitor</option>
                <option value="id_card">ID Card</option>
                <option value="accessory">Accessory</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Serial number" htmlFor="as-serial">
              <Input id="as-serial" value={serial} onChange={(e) => setSerial(e.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={createAsset.isPending}>Register</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(assignTarget)} onClose={() => setAssignTarget(null)} title={`Assign ${assignTarget?.assetTag ?? ''}`}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); assignAsset.mutate(); }}>
          <Field label="Assignee User ID" htmlFor="as-user" required hint="Copy the user's account ID from Directory / Users.">
            <Input id="as-user" value={assigneeUserId} onChange={(e) => setAssigneeUserId(e.target.value)} required />
          </Field>
          <Field label="Condition note" htmlFor="as-cond">
            <Textarea id="as-cond" rows={2} value={condNote} onChange={(e) => setCondNote(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setAssignTarget(null)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={assignAsset.isPending}>Assign asset</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(issueTarget)} onClose={() => setIssueTarget(null)} title={`Report issue · ${issueTarget?.assetTag ?? ''}`}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); reportIssue.mutate(); }}>
          <Field label="Describe the issue" htmlFor="as-issue" required>
            <Textarea id="as-issue" rows={3} value={issueNote} onChange={(e) => setIssueNote(e.target.value)} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setIssueTarget(null)}>Cancel</Button>
            <Button variant="danger" type="submit" loading={reportIssue.isPending}>Submit issue</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
