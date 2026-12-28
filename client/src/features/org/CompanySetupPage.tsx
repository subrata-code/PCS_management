import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Building2,
  CalendarDays,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Ticket,
  Trash2,
} from 'lucide-react';
import {
  WEEKDAYS,
  formatDateIst,
  type DepartmentDto,
  type DesignationDto,
  type HolidayDto,
  type LeaveTypeDto,
  type LocationDto,
  type ShiftDto,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { orgApi } from '@/lib/orgApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  Checkbox,
  DataTable,
  Field,
  FolderTabs,
  InlineBanner,
  Input,
  Modal,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

type SetupTab = 'departments' | 'designations' | 'shifts' | 'holidays' | 'leave-types' | 'locations';

export function CompanySetupPage() {
  return (
    <AppShell>
      <RequireAuth permission="org:read">
        <CompanySetupInner />
      </RequireAuth>
    </AppShell>
  );
}

function CompanySetupInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const canEditOrg = can('org:manage') || can('org:edit');
  const canDeleteOrg = can('org:manage');
  const canManageSettings = can('settings:manage');
  const canManageLeavePolicy = can('leave:set_policy');

  const [tab, setTab] = useState<SetupTab>('departments');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<Record<string, unknown>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const depts = useQuery({ queryKey: ['org', 'departments'], queryFn: orgApi.departments.list });
  const desigs = useQuery({ queryKey: ['org', 'designations'], queryFn: orgApi.designations.list });
  const shifts = useQuery({ queryKey: ['org', 'shifts'], queryFn: orgApi.shifts.list });
  const holidays = useQuery({ queryKey: ['org', 'holidays'], queryFn: orgApi.holidays.list });
  const leaveTypes = useQuery({ queryKey: ['org', 'leave-types'], queryFn: orgApi.leaveTypes.list });
  const locations = useQuery({ queryKey: ['org', 'locations'], queryFn: orgApi.locations.list });

  const openCreate = () => {
    setEditingId(null);
    setFormError(null);
    if (tab === 'shifts') {
      setFormState({
        name: '',
        code: '',
        startTime: '09:30',
        endTime: '18:30',
        graceMinutes: 15,
        halfDayMinutes: 240,
        fullDayMinutes: 480,
        overtimeThresholdMinutes: 540,
        weeklyOffDays: [0, 6],
      });
    } else if (tab === 'leave-types') {
      setFormState({
        name: '',
        code: '',
        annualQuota: 12,
        paid: true,
        carryForward: false,
        maxCarryForward: 0,
        requiresDocumentAfterDays: 0,
      });
    } else if (tab === 'holidays') {
      setFormState({ name: '', dateKey: '2026-01-26', optional: false });
    } else if (tab === 'locations') {
      setFormState({ name: '', code: '', city: '', state: '', address: '', timezone: 'Asia/Kolkata' });
    } else if (tab === 'designations') {
      setFormState({ name: '', code: '', level: 1 });
    } else {
      setFormState({ name: '', code: '', description: '' });
    }
    setModalOpen(true);
  };

  const openEdit = (item: Record<string, unknown>) => {
    setEditingId(String(item.id));
    setFormError(null);
    setFormState({ ...item });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = formState;
      if (tab === 'departments') {
        return editingId
          ? orgApi.departments.update(editingId, payload)
          : orgApi.departments.create(payload as never);
      }
      if (tab === 'designations') {
        return editingId
          ? orgApi.designations.update(editingId, payload)
          : orgApi.designations.create(payload as never);
      }
      if (tab === 'shifts') {
        return editingId
          ? orgApi.shifts.update(editingId, payload)
          : orgApi.shifts.create(payload as never);
      }
      if (tab === 'holidays') {
        return editingId
          ? orgApi.holidays.update(editingId, payload)
          : orgApi.holidays.create(payload as never);
      }
      if (tab === 'leave-types') {
        return editingId
          ? orgApi.leaveTypes.update(editingId, payload)
          : orgApi.leaveTypes.create(payload as never);
      }
      return editingId
        ? orgApi.locations.update(editingId, payload)
        : orgApi.locations.create(payload as never);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['org', tab] });
      setModalOpen(false);
      pushToast({ tone: 'success', title: editingId ? 'Record updated' : 'Record added' });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Save failed.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async ({ targetTab, id }: { targetTab: SetupTab; id: string }) => {
      if (targetTab === 'departments') return orgApi.departments.remove(id);
      if (targetTab === 'designations') return orgApi.designations.remove(id);
      if (targetTab === 'shifts') return orgApi.shifts.remove(id);
      if (targetTab === 'holidays') return orgApi.holidays.remove(id);
      if (targetTab === 'leave-types') return orgApi.leaveTypes.remove(id);
      return orgApi.locations.remove(id);
    },
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['org', vars.targetTab] });
      pushToast({ tone: 'info', title: 'Record archived (soft deleted)' });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: 'Could not remove record',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      });
    },
  });

  const canCreateCurrent =
    tab === 'departments' || tab === 'designations'
      ? canEditOrg
      : tab === 'leave-types'
        ? canManageLeavePolicy
        : canManageSettings;

  const canDeleteCurrent =
    tab === 'departments' || tab === 'designations'
      ? canDeleteOrg
      : tab === 'leave-types'
        ? canManageLeavePolicy
        : canManageSettings;

  const rowActions = (item: { id: string } & Record<string, unknown>) =>
    canCreateCurrent || canDeleteCurrent ? (
      <div className="flex justify-end gap-1">
        {canCreateCurrent ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label="Edit record"
            onClick={() => openEdit(item)}
            leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Edit
          </Button>
        ) : null}
        {canDeleteCurrent ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label="Delete record"
            onClick={() => deleteMutation.mutate({ targetTab: tab, id: item.id })}
            leftIcon={<Trash2 className="h-3.5 w-3.5 text-brick-text" aria-hidden="true" />}
          >
            Archive
          </Button>
        ) : null}
      </div>
    ) : (
      <span className="text-xs text-ink-muted">View only</span>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Company Setup</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Configure departments, designations, shifts, holidays, leave types, and office
            locations.
          </p>
        </div>
        {canCreateCurrent ? (
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={openCreate}
          >
            Add {tab.replace('-', ' ').replace(/s$/, '')}
          </Button>
        ) : null}
      </div>

      {!canManageSettings ? (
        <InlineBanner tone="info">
          {canEditOrg
            ? 'HR role can add and edit departments and designations. Shifts, holidays, leave policy, locations, and archiving are Admin only.'
            : 'Read-only directory view. Contact Admin or HR to update company setup.'}
        </InlineBanner>
      ) : null}

      <FolderTabs
        ariaLabel="Company setup modules"
        activeTabId={tab}
        onChange={(id) => setTab(id as SetupTab)}
        items={[
          {
            id: 'departments',
            label: 'Departments',
            icon: <Building2 className="h-3.5 w-3.5" aria-hidden="true" />,
            badge: depts.data?.length,
            content: (
              <DataTable<DepartmentDto>
                caption="Departments"
                rows={depts.data ?? []}
                rowKey={(r) => r.id}
                loading={depts.isPending}
                error={depts.isError ? depts.error.message : null}
                onRetry={() => void depts.refetch()}
                emptyTitle="No departments yet"
                emptyDescription="Add your first department (e.g. Engineering, People Operations)."
                columns={[
                  { key: 'code', header: 'Code', mono: true, render: (r) => r.code },
                  { key: 'name', header: 'Name', render: (r) => <span className="font-semibold">{r.name}</span> },
                  { key: 'desc', header: 'Description', render: (r) => r.description || '—' },
                  { key: 'actions', header: '', align: 'right', render: (r) => rowActions(r as never) },
                ]}
              />
            ),
          },
          {
            id: 'designations',
            label: 'Designations',
            icon: <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />,
            badge: desigs.data?.length,
            content: (
              <DataTable<DesignationDto>
                caption="Designations"
                rows={desigs.data ?? []}
                rowKey={(r) => r.id}
                loading={desigs.isPending}
                error={desigs.isError ? desigs.error.message : null}
                onRetry={() => void desigs.refetch()}
                emptyTitle="No designations yet"
                emptyDescription="Define job titles and levels (1–12)."
                columns={[
                  { key: 'code', header: 'Code', mono: true, render: (r) => r.code },
                  { key: 'name', header: 'Title', render: (r) => <span className="font-semibold">{r.name}</span> },
                  { key: 'level', header: 'Level', mono: true, render: (r) => `L${r.level}` },
                  { key: 'actions', header: '', align: 'right', render: (r) => rowActions(r as never) },
                ]}
              />
            ),
          },
          {
            id: 'shifts',
            label: 'Shifts',
            icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
            badge: shifts.data?.length,
            content: (
              <DataTable<ShiftDto>
                caption="Shifts"
                rows={shifts.data ?? []}
                rowKey={(r) => r.id}
                loading={shifts.isPending}
                error={shifts.isError ? shifts.error.message : null}
                onRetry={() => void shifts.refetch()}
                emptyTitle="No shifts configured"
                emptyDescription="Late, half-day, weekly off, and overtime rules come from shifts."
                columns={[
                  { key: 'code', header: 'Code', mono: true, render: (r) => r.code },
                  { key: 'name', header: 'Shift', render: (r) => <span className="font-semibold">{r.name}</span> },
                  { key: 'hours', header: 'Hours (IST)', mono: true, render: (r) => `${r.startTime} – ${r.endTime}` },
                  { key: 'grace', header: 'Grace', mono: true, render: (r) => `${r.graceMinutes}m` },
                  {
                    key: 'offs',
                    header: 'Weekly Off',
                    render: (r) => r.weeklyOffDays.map((d) => WEEKDAYS[d]).join(', ') || 'None',
                  },
                  { key: 'actions', header: '', align: 'right', render: (r) => rowActions(r as never) },
                ]}
              />
            ),
          },
          {
            id: 'holidays',
            label: 'Holidays',
            icon: <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />,
            badge: holidays.data?.length,
            content: (
              <DataTable<HolidayDto>
                caption="Holidays"
                rows={holidays.data ?? []}
                rowKey={(r) => r.id}
                loading={holidays.isPending}
                error={holidays.isError ? holidays.error.message : null}
                onRetry={() => void holidays.refetch()}
                emptyTitle="No holidays added"
                emptyDescription="Add national, state, or optional holidays (excluded from leave days)."
                columns={[
                  {
                    key: 'date',
                    header: 'Date (IST)',
                    mono: true,
                    render: (r) => formatDateIst(`${r.dateKey}T06:00:00Z`),
                  },
                  { key: 'name', header: 'Holiday', render: (r) => <span className="font-semibold">{r.name}</span> },
                  {
                    key: 'type',
                    header: 'Type',
                    render: (r) => (
                      <StatusPill
                        tone={r.optional ? 'highlight' : 'success'}
                        label={r.optional ? 'Optional' : 'Company holiday'}
                      />
                    ),
                  },
                  { key: 'actions', header: '', align: 'right', render: (r) => rowActions(r as never) },
                ]}
              />
            ),
          },
          {
            id: 'leave-types',
            label: 'Leave Types',
            icon: <Ticket className="h-3.5 w-3.5" aria-hidden="true" />,
            badge: leaveTypes.data?.length,
            content: (
              <DataTable<LeaveTypeDto>
                caption="Leave types"
                rows={leaveTypes.data ?? []}
                rowKey={(r) => r.id}
                loading={leaveTypes.isPending}
                error={leaveTypes.isError ? leaveTypes.error.message : null}
                onRetry={() => void leaveTypes.refetch()}
                emptyTitle="No leave types yet"
                emptyDescription="Configure Casual, Sick, Earned, or Unpaid leave policies."
                columns={[
                  { key: 'code', header: 'Code', mono: true, render: (r) => r.code },
                  { key: 'name', header: 'Leave Type', render: (r) => <span className="font-semibold">{r.name}</span> },
                  { key: 'quota', header: 'Annual Quota', mono: true, render: (r) => `${r.annualQuota} days` },
                  {
                    key: 'paid',
                    header: 'Pay Rule',
                    render: (r) => (
                      <StatusPill
                        tone={r.paid ? 'success' : 'neutral'}
                        label={r.paid ? 'Paid' : 'Unpaid'}
                      />
                    ),
                  },
                  { key: 'actions', header: '', align: 'right', render: (r) => rowActions(r as never) },
                ]}
              />
            ),
          },
          {
            id: 'locations',
            label: 'Locations',
            icon: <MapPin className="h-3.5 w-3.5" aria-hidden="true" />,
            badge: locations.data?.length,
            content: (
              <DataTable<LocationDto>
                caption="Locations"
                rows={locations.data ?? []}
                rowKey={(r) => r.id}
                loading={locations.isPending}
                error={locations.isError ? locations.error.message : null}
                onRetry={() => void locations.refetch()}
                emptyTitle="No office locations yet"
                emptyDescription="Add HQ or regional branches (e.g. Bengaluru, Mumbai)."
                columns={[
                  { key: 'code', header: 'Code', mono: true, render: (r) => r.code },
                  { key: 'name', header: 'Office', render: (r) => <span className="font-semibold">{r.name}</span> },
                  { key: 'city', header: 'City / State', render: (r) => `${r.city}, ${r.state}` },
                  { key: 'tz', header: 'Timezone', mono: true, render: (r) => r.timezone },
                  { key: 'actions', header: '', align: 'right', render: (r) => rowActions(r as never) },
                ]}
              />
            ),
          },
        ]}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingId ? 'Edit' : 'Add'} ${tab.replace('-', ' ').replace(/s$/, '')}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          {formError ? <InlineBanner tone="error">{formError}</InlineBanner> : null}

          <Field label="Name" htmlFor="setup-name" required>
            <Input
              id="setup-name"
              value={String(formState.name ?? '')}
              onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
            />
          </Field>

          {tab !== 'holidays' ? (
            <Field label="Code" htmlFor="setup-code" required hint="Uppercase letters, digits, - or _">
              <Input
                id="setup-code"
                className="tabular-mono uppercase"
                value={String(formState.code ?? '')}
                onChange={(e) => setFormState((s) => ({ ...s, code: e.target.value.toUpperCase() }))}
              />
            </Field>
          ) : null}

          {tab === 'departments' ? (
            <Field label="Description" htmlFor="setup-desc">
              <Textarea
                id="setup-desc"
                value={String(formState.description ?? '')}
                onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
              />
            </Field>
          ) : null}

          {tab === 'designations' ? (
            <Field label="Level (1–12)" htmlFor="setup-level">
              <Input
                id="setup-level"
                type="number"
                min={1}
                max={12}
                value={Number(formState.level ?? 1)}
                onChange={(e) => setFormState((s) => ({ ...s, level: Number(e.target.value) }))}
              />
            </Field>
          ) : null}

          {tab === 'shifts' ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start (HH:mm)" htmlFor="shift-start">
                <Input
                  id="shift-start"
                  className="tabular-mono"
                  value={String(formState.startTime ?? '09:30')}
                  onChange={(e) => setFormState((s) => ({ ...s, startTime: e.target.value }))}
                />
              </Field>
              <Field label="End (HH:mm)" htmlFor="shift-end">
                <Input
                  id="shift-end"
                  className="tabular-mono"
                  value={String(formState.endTime ?? '18:30')}
                  onChange={(e) => setFormState((s) => ({ ...s, endTime: e.target.value }))}
                />
              </Field>
              <Field label="Grace (min)" htmlFor="shift-grace">
                <Input
                  id="shift-grace"
                  type="number"
                  value={Number(formState.graceMinutes ?? 15)}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, graceMinutes: Number(e.target.value) }))
                  }
                />
              </Field>
              <Field label="Overtime after (min)" htmlFor="shift-ot">
                <Input
                  id="shift-ot"
                  type="number"
                  value={Number(formState.overtimeThresholdMinutes ?? 540)}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      overtimeThresholdMinutes: Number(e.target.value),
                    }))
                  }
                />
              </Field>
            </div>
          ) : null}

          {tab === 'holidays' ? (
            <>
              <Field label="Date (YYYY-MM-DD)" htmlFor="hol-date" required>
                <Input
                  id="hol-date"
                  type="date"
                  value={String(formState.dateKey ?? '2026-01-26')}
                  onChange={(e) => setFormState((s) => ({ ...s, dateKey: e.target.value }))}
                />
              </Field>
              <Checkbox
                label="Optional / restricted holiday"
                checked={Boolean(formState.optional)}
                onChange={(e) => setFormState((s) => ({ ...s, optional: e.target.checked }))}
              />
            </>
          ) : null}

          {tab === 'leave-types' ? (
            <div className="space-y-3">
              <Field label="Annual quota (days)" htmlFor="lt-quota" required>
                <Input
                  id="lt-quota"
                  type="number"
                  min={0}
                  max={365}
                  value={Number(formState.annualQuota ?? 12)}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, annualQuota: Number(e.target.value) }))
                  }
                />
              </Field>
              <Checkbox
                label="Paid leave"
                checked={Boolean(formState.paid ?? true)}
                onChange={(e) => setFormState((s) => ({ ...s, paid: e.target.checked }))}
              />
              <Checkbox
                label="Allow carry forward"
                checked={Boolean(formState.carryForward)}
                onChange={(e) => setFormState((s) => ({ ...s, carryForward: e.target.checked }))}
              />
            </div>
          ) : null}

          {tab === 'locations' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="City" htmlFor="loc-city" required>
                <Input
                  id="loc-city"
                  value={String(formState.city ?? '')}
                  onChange={(e) => setFormState((s) => ({ ...s, city: e.target.value }))}
                />
              </Field>
              <Field label="State" htmlFor="loc-state" required>
                <Input
                  id="loc-state"
                  value={String(formState.state ?? '')}
                  onChange={(e) => setFormState((s) => ({ ...s, state: e.target.value }))}
                />
              </Field>
              <Field label="Address" htmlFor="loc-addr" className="sm:col-span-2">
                <Input
                  id="loc-addr"
                  value={String(formState.address ?? '')}
                  onChange={(e) => setFormState((s) => ({ ...s, address: e.target.value }))}
                />
              </Field>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
