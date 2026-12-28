import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  FileText,
  Layers,
  Lock,
  Palette,
  RefreshCw,
  ShieldCheck,
  Stamp,
  Ticket,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { formatDateIst, formatInr, getGreetingIst, type Role } from '@office-pulse/shared';
import { fetchHealth } from '@/lib/api';
import {
  Button,
  Checkbox,
  ClockBadge,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  FolderTabs,
  IdCardFrame,
  InlineBanner,
  Input,
  Modal,
  PaperCard,
  PasswordInput,
  RubberStamp,
  Select,
  Skeleton,
  StatusPill,
  Switch,
  Textarea,
  ThemeToggle,
  TicketCard,
  useToast,
  type ColumnDef,
} from '@/components/ui';

interface SpecimenRow {
  code: string;
  name: string;
  department: string;
  joinedOn: string;
  stipend: number;
  status: 'present' | 'pending' | 'rejected';
}

const SPECIMEN_ROWS: SpecimenRow[] = [
  {
    code: 'OP-1001',
    name: 'Ananya Nair',
    department: 'Product Engineering',
    joinedOn: '2024-03-14T04:30:00.000Z',
    stipend: 145000,
    status: 'present',
  },
  {
    code: 'OP-1008',
    name: 'Rohan Kulkarni',
    department: 'People Operations',
    joinedOn: '2025-07-01T04:30:00.000Z',
    stipend: 98000,
    status: 'pending',
  },
  {
    code: 'OP-1019',
    name: 'Meera Iyer',
    department: 'Finance & Compliance',
    joinedOn: '2026-01-19T04:30:00.000Z',
    stipend: 112500,
    status: 'rejected',
  },
];

const COLOR_SWATCHES = [
  { name: 'Ink', hex: '#16201F', bg: 'bg-[#16201F]', fg: 'text-[#F7F7F2]', note: 'Primary text & borders' },
  { name: 'Chalk', hex: '#F7F7F2', bg: 'bg-[#F7F7F2]', fg: 'text-[#16201F]', note: 'Drafting-paper background' },
  { name: 'White', hex: '#FFFFFF', bg: 'bg-[#FFFFFF]', fg: 'text-[#16201F]', note: 'Card & sheet surfaces' },
  { name: 'Peacock', hex: '#0F4C4A', bg: 'bg-[#0F4C4A]', fg: 'text-[#FFFFFF]', note: 'Primary & navigation' },
  { name: 'Marigold', hex: '#F2A900', bg: 'bg-[#F2A900]', fg: 'text-[#16201F]', note: 'Highlight (Ink text only)' },
  { name: 'Brick', hex: '#B83A20', bg: 'bg-[#B83A20]', fg: 'text-[#FFFFFF]', note: 'Danger & rejection' },
  { name: 'Leaf', hex: '#2E6B3F', bg: 'bg-[#2E6B3F]', fg: 'text-[#FFFFFF]', note: 'Success & approved' },
];

type TableViewMode = 'success' | 'loading' | 'empty' | 'error';

export function DesignSystemPage() {
  const { pushToast } = useToast();
  const [cardName, setCardName] = useState('Kavya Menon');
  const [cardDept, setCardDept] = useState('Operations');
  const [cardRole, setCardRole] = useState<Role>('hr');
  const [switchOn, setSwitchOn] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tableMode, setTableMode] = useState<TableViewMode>('success');
  const [stampKey, setStampKey] = useState(1);

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
    retry: 1,
    refetchInterval: 30_000,
  });

  const columns: Array<ColumnDef<SpecimenRow>> = [
    { key: 'code', header: 'Code', mono: true, render: (row) => row.code },
    {
      key: 'name',
      header: 'Name',
      render: (row) => <span className="font-semibold">{row.name}</span>,
    },
    { key: 'department', header: 'Department', render: (row) => row.department },
    {
      key: 'joinedOn',
      header: 'Joined (IST)',
      mono: true,
      render: (row) => formatDateIst(row.joinedOn),
    },
    {
      key: 'stipend',
      header: 'Sample INR',
      mono: true,
      align: 'right',
      render: (row) => formatInr(row.stipend),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        if (row.status === 'present') {
          return <StatusPill tone="success" label="Checked in" />;
        }
        if (row.status === 'pending') {
          return <StatusPill tone="highlight" label="Pending review" />;
        }
        return <StatusPill tone="danger" label="Action needed" />;
      },
    },
  ];

  return (
    <div className="min-h-dvh">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Top Stationery Bar */}
      <header className="sticky top-0 z-30 border-b-[1.5px] border-border-strong bg-peacock text-peacock-on">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[4px] border-[1.5px] border-border-strong bg-marigold text-marigold-on shadow-paper-xs">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-base leading-tight font-bold tracking-tight sm:text-lg">
                Office Pulse
              </h1>
              <p className="tabular-mono text-[11px] opacity-85">
                Phase 1 Specimen Sheet
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ClockBadge className="text-ink" />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
        {/* Intro & Live Health Status */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <PaperCard
            accent="marigold"
            className="lg:col-span-2"
            header={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
                  <Palette className="h-4 w-4 text-peacock-text" aria-hidden="true" />
                  Marigold and Peacock
                </span>
                <span className="tabular-mono text-xs text-ink-muted">
                  {getGreetingIst(new Date())} · INR · IST
                </span>
              </div>
            }
          >
            <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              An office built from crisp paper objects.
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
              This specimen route verifies our Phase 1 design tokens, self-hosted fonts
              (Bricolage Grotesque, IBM Plex Sans, IBM Plex Mono), accessible paper primitives,
              light and dark themes, and mobile layout at 360px. All table/card entries below
              are specimen examples — only the API health card shows live server data.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="primary"
                onClick={() =>
                  pushToast({
                    tone: 'success',
                    title: 'Stamped CHECKED IN',
                    description: `Recorded specimen preview at ${formatDateIst(new Date())}.`,
                  })
                }
              >
                Trigger success toast
              </Button>
              <Button
                variant="highlight"
                onClick={() =>
                  pushToast({
                    tone: 'warning',
                    title: 'Verification reminder',
                    description: 'Marigold always pairs with dark Ink text for WCAG AA contrast.',
                  })
                }
              >
                Marigold action
              </Button>
              <Button variant="secondary" onClick={() => setModalOpen(true)}>
                Open modal
              </Button>
              <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
                Open drawer
              </Button>
            </div>
          </PaperCard>

          {/* LIVE API Health Card */}
          <PaperCard
            accent="peacock"
            header={
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
                  <Activity className="h-4 w-4 text-peacock-text" aria-hidden="true" />
                  Live API Health
                </span>
                <button
                  type="button"
                  onClick={() => void healthQuery.refetch()}
                  aria-label="Refresh API health"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border-[1.5px] border-border-strong bg-surface text-ink hover:bg-marigold hover:text-marigold-on"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            }
          >
            {healthQuery.isPending ? (
              <div className="space-y-2.5" aria-busy="true">
                <Skeleton className="h-6 w-28" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-3/5" />
              </div>
            ) : healthQuery.isError ? (
              <ErrorState
                title="API unreachable"
                message={healthQuery.error.message}
                onRetry={() => void healthQuery.refetch()}
                className="py-5"
              />
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill
                    tone={healthQuery.data.status === 'ok' ? 'success' : 'highlight'}
                    icon={
                      healthQuery.data.status === 'ok' ? (
                        <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                      )
                    }
                    label={
                      healthQuery.data.status === 'ok' ? 'API Online' : 'Degraded (DB)'
                    }
                  />
                  <span className="tabular-mono text-xs text-ink-muted">
                    {healthQuery.data.environment}
                  </span>
                </div>

                <dl className="divide-y divide-border-subtle text-xs">
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-ink-muted">IST Date</dt>
                    <dd className="tabular-mono font-semibold">{healthQuery.data.displayDateIst}</dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-ink-muted">IST Time</dt>
                    <dd className="tabular-mono font-semibold">{healthQuery.data.serverTimeIst}</dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-ink-muted">Database</dt>
                    <dd className="tabular-mono font-semibold">
                      {healthQuery.data.database.status}
                      {!healthQuery.data.database.configured ? ' (env unset)' : ''}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-ink-muted">Locale</dt>
                    <dd className="tabular-mono font-semibold">
                      {healthQuery.data.currency} · {healthQuery.data.timezone}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </PaperCard>
        </section>

        {/* Colour Tokens & Typography */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-peacock-text" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold">Palette & Type Specimens</h2>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {COLOR_SWATCHES.map((swatch) => (
              <div
                key={swatch.name}
                className="overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface shadow-paper-xs"
              >
                <div
                  className={`flex h-16 items-end p-2.5 ${swatch.bg} ${swatch.fg} border-b-[1.5px] border-border-strong`}
                >
                  <span className="tabular-mono text-[11px] font-semibold">{swatch.hex}</span>
                </div>
                <div className="p-2.5">
                  <p className="font-display text-sm font-bold text-ink">{swatch.name}</p>
                  <p className="text-[11px] leading-snug text-ink-muted">{swatch.note}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <PaperCard padding="sm">
              <p className="tabular-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                Display · Bricolage Grotesque
              </p>
              <p className="mt-2 font-display text-2xl font-bold text-ink">
                The Front Gate
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Headings, room labels, and ID card names.
              </p>
            </PaperCard>
            <PaperCard padding="sm">
              <p className="tabular-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                Body · IBM Plex Sans
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink">
                Clear, readable interface copy built for rapid HR workflows and mobile screens.
              </p>
            </PaperCard>
            <PaperCard padding="sm">
              <p className="tabular-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                Mono · IBM Plex Mono
              </p>
              <p className="tabular-mono mt-2 text-lg font-semibold text-ink">
                OP-1042 · {formatInr(85400)}
              </p>
              <p className="tabular-mono mt-1 text-xs text-ink-muted">
                28 Dec 2026 · 09:30:00 IST
              </p>
            </PaperCard>
          </div>
        </section>

        {/* Paper Objects: ID Card, Stamps, Leave Tickets */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Stamp className="h-5 w-5 text-peacock-text" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold">Paper-Object Primitives</h2>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Live ID Card Frame */}
            <PaperCard
              header={
                <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
                  <BadgeCheck className="h-4 w-4 text-peacock-text" aria-hidden="true" />
                  ID Card Frame (Gate preview base)
                </span>
              }
            >
              <div className="flex flex-col items-center gap-4">
                <IdCardFrame
                  name={cardName}
                  department={cardDept}
                  role={cardRole}
                  employeeCode="OP-1042"
                  footer={
                    <RubberStamp
                      key={stampKey}
                      label="Checked In"
                      sublabel="09:30 IST"
                      tone="leaf"
                      animateIn
                      icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                    />
                  }
                />
                <div className="grid w-full grid-cols-1 gap-2.5">
                  <Field label="Live name" htmlFor="card-name">
                    <Input
                      id="card-name"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder="Type employee name"
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Department" htmlFor="card-dept">
                      <Input
                        id="card-dept"
                        value={cardDept}
                        onChange={(e) => setCardDept(e.target.value)}
                      />
                    </Field>
                    <Field label="Role band" htmlFor="card-role">
                      <Select
                        id="card-role"
                        value={cardRole}
                        onChange={(e) => setCardRole(e.target.value as Role)}
                      >
                        <option value="employee">Employee</option>
                        <option value="hr">HR</option>
                        <option value="admin">Admin</option>
                      </Select>
                    </Field>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setStampKey((k) => k + 1)}
                    leftIcon={<Stamp className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Replay stamp motion
                  </Button>
                </div>
              </div>
            </PaperCard>

            {/* Stamps & Status Pills + Tickets */}
            <div className="flex flex-col gap-5 lg:col-span-2">
              <PaperCard
                header={
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
                    <ShieldCheck className="h-4 w-4 text-peacock-text" aria-hidden="true" />
                    Rubber Stamps & Status Pills (Icon + Text)
                  </span>
                }
              >
                <div className="flex flex-wrap items-center gap-4">
                  <RubberStamp label="Approved" tone="leaf" angle={-5} />
                  <RubberStamp label="Rejected" tone="brick" angle={4} />
                  <RubberStamp label="Draft" tone="peacock" angle={-3} />
                  <RubberStamp label="Locked" tone="marigold" angle={3} icon={<Lock className="h-3 w-3" aria-hidden="true" />} />
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
                  <StatusPill tone="success" label="Present" />
                  <StatusPill tone="highlight" label="Late arrival" />
                  <StatusPill tone="primary" label="Remote" />
                  <StatusPill tone="danger" label="Absent" />
                  <StatusPill tone="neutral" label="Weekly off" />
                </div>

                <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-border-subtle pt-4 sm:grid-cols-2">
                  <InlineBanner tone="info" title="IST storage rule">
                    Store UTC in MongoDB; display DD MMM YYYY in IST.
                  </InlineBanner>
                  <InlineBanner tone="warning" title="Payroll rule">
                    Statutory rates are configurable — verify with accounts team.
                  </InlineBanner>
                  <InlineBanner tone="success" title="Approval stamped">
                    Audit entry recorded with actor ID and timestamp.
                  </InlineBanner>
                  <InlineBanner tone="error" title="Reader rejected">
                    Invalid password. Three attempts left before lockout.
                  </InlineBanner>
                </div>
              </PaperCard>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <TicketCard
                  title="Casual Leave"
                  code="CL-26"
                  value="08"
                  unit="days left"
                  accent="peacock"
                  footer={
                    <span className="inline-flex items-center gap-1">
                      <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                      Specimen balance
                    </span>
                  }
                />
                <TicketCard
                  title="Sick Leave"
                  code="SL-26"
                  value="05"
                  unit="days left"
                  accent="leaf"
                  footer="Specimen balance"
                />
                <TicketCard
                  title="Earned Leave"
                  code="EL-26"
                  value="12"
                  unit="days left"
                  accent="marigold"
                  footer="Specimen balance"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Form Controls & Folder Tabs */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <PaperCard
            header={
              <span className="text-xs font-bold tracking-wider uppercase">
                Form Controls & Password Shutter
              </span>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Work email" htmlFor="demo-email" required hint="Company domain address">
                  <Input id="demo-email" type="email" placeholder="name@company.in" />
                </Field>
                <Field
                  label="Employee code"
                  htmlFor="demo-code"
                  error="Code must match OP-0000 format."
                >
                  <Input id="demo-code" defaultValue="INVALID" hasError />
                </Field>
              </div>

              <Field
                label="Password (shutter + Caps Lock detection)"
                htmlFor="demo-pass"
                hint="Toggle Show/Hide or press Caps Lock to preview the warning."
              >
                <PasswordInput id="demo-pass" defaultValue="OfficePulse2026" />
              </Field>

              <Field label="Reason for correction" htmlFor="demo-notes">
                <Textarea
                  id="demo-notes"
                  rows={2}
                  placeholder="Biometric reader offline at lobby gate..."
                />
              </Field>

              <div className="space-y-3 border-t border-border-subtle pt-3">
                <Checkbox
                  label="Respect reduced motion preferences"
                  description="Animations drop to near-instant when enabled in OS settings."
                  defaultChecked
                />
                <Switch
                  checked={switchOn}
                  onChange={setSwitchOn}
                  label="Two-factor verification"
                  description="Required for Admin accounts in Phase 2."
                />
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-3">
                <Button variant="primary">Primary</Button>
                <Button variant="highlight">Highlight</Button>
                <Button variant="leaf">Approve</Button>
                <Button variant="danger">Reject</Button>
                <Button variant="secondary" loading>
                  Saving
                </Button>
                <Button variant="ghost">Ghost</Button>
              </div>
            </div>
          </PaperCard>

          <div className="flex flex-col gap-4">
            <FolderTabs
              ariaLabel="Specimen employee profile folder"
              items={[
                {
                  id: 'personal',
                  label: 'Personal',
                  icon: <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />,
                  content: (
                    <div className="space-y-2 text-sm">
                      <p className="font-semibold">Keyboard navigation enabled</p>
                      <p className="text-ink-muted">
                        Focus any tab above and use Left Arrow, Right Arrow, Home, or End to
                        flip through the folder tabs.
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'job',
                  label: 'Job',
                  icon: <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />,
                  badge: 2,
                  content: (
                    <div className="space-y-1 text-sm">
                      <p className="font-semibold">Shift & Reporting</p>
                      <p className="tabular-mono text-xs text-ink-muted">
                        09:30 – 18:30 IST · Bengaluru HQ
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'docs',
                  label: 'Documents',
                  icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
                  content: (
                    <EmptyState
                      title="No documents uploaded"
                      description="Private encrypted documents with expiring links arrive in Phase 7."
                      className="py-5"
                    />
                  ),
                },
              ]}
            />

            <PaperCard padding="sm">
              <p className="text-xs font-bold tracking-wider text-ink-muted uppercase">
                DataTable State Switcher (Specimen)
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {(['success', 'loading', 'empty', 'error'] as const).map((mode) => (
                  <Button
                    key={mode}
                    size="sm"
                    variant={tableMode === mode ? 'highlight' : 'secondary'}
                    onClick={() => setTableMode(mode)}
                  >
                    {mode[0]?.toUpperCase()}
                    {mode.slice(1)}
                  </Button>
                ))}
              </div>
            </PaperCard>
          </div>
        </section>

        {/* Data Table with All 4 States */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold">
              Responsive Table Shell (Specimen Rows)
            </h2>
            <span className="tabular-mono text-xs text-ink-muted">
              Scrolls horizontally at 360px
            </span>
          </div>

          <DataTable
            caption="Specimen employee directory rows"
            columns={columns}
            rows={tableMode === 'empty' ? [] : SPECIMEN_ROWS}
            rowKey={(row) => row.code}
            loading={tableMode === 'loading'}
            error={
              tableMode === 'error'
                ? 'Network timeout while reading specimen records.'
                : null
            }
            onRetry={() => setTableMode('success')}
            emptyTitle="No matching employees"
            emptyDescription="Adjust your filters or add a new team member."
          />
        </section>
      </main>

      <footer className="mt-8 border-t-[1.5px] border-border-strong bg-surface-sunk">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-ink-muted sm:px-6">
          <span>Office Pulse · Phase 1 Foundation</span>
          <span className="tabular-mono">Marigold & Peacock Token System</span>
        </div>
      </footer>

      {/* Modal Specimen */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm specimen action"
        description="Press Escape or click Close to dismiss and restore focus."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalOpen(false);
                pushToast({ tone: 'success', title: 'Modal action confirmed' });
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Modals trap Tab focus inside the paper sheet, lock background scrolling, and return
          focus to the trigger button when closed.
        </p>
      </Modal>

      {/* Drawer Specimen */}
      <Modal
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        variant="drawer"
        title="Room details drawer"
        description="Slide-over panel pattern for Control Room rooms and People Desk quick views."
        footer={
          <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
            Close drawer
          </Button>
        }
      >
        <div className="space-y-3">
          <InlineBanner tone="info">
            Reusable across Admin Control Room, HR People Desk, and Employee My Desk.
          </InlineBanner>
          <TicketCard title="Active Shift" value="09:30" unit="IST" code="SHIFT-A" />
        </div>
      </Modal>
    </div>
  );
}
