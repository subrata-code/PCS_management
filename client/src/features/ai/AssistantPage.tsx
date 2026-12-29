import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Copy,
  FilePenLine,
  LifeBuoy,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AskHrResponse, DraftHelperResponse, LeaveClashInsightResponse } from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { aiApi } from '@/lib/aiApi';
import { useAuth } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  EmptyState,
  Field,
  FolderTabs,
  InlineBanner,
  Input,
  PaperCard,
  Select,
  StatusPill,
  Textarea,
  TicketCard,
  useToast,
} from '@/components/ui';

export function AssistantPage() {
  return (
    <AppShell>
      <RequireAuth permission="announcements:read">
        <AssistantInner />
      </RequireAuth>
    </AppShell>
  );
}

function AssistantInner() {
  const { user, can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const isStaff = user?.role === 'admin' || user?.role === 'hr';
  const canManagePolicies = can('org:edit') || can('announcements:create');
  const canDraft = can('announcements:create');
  const canViewInsights = can('attendance:read_all') || can('leave:approve');

  // Ask HR state
  const [question, setQuestion] = useState('');
  const [askResult, setAskResult] = useState<AskHrResponse | null>(null);

  // Policy upload state
  const [polTitle, setPolTitle] = useState('');
  const [polSection, setPolSection] = useState('');
  const [polCat, setPolCat] = useState<'leave' | 'attendance' | 'conduct' | 'benefits' | 'it' | 'general'>('leave');
  const [polContent, setPolContent] = useState('');

  // Draft helper state
  const [draftKind, setDraftKind] = useState<'announcement' | 'offer_letter' | 'experience_letter'>('announcement');
  const [draftTone, setDraftTone] = useState<'formal' | 'warm' | 'concise'>('formal');
  const [draftTopic, setDraftTopic] = useState('');
  const [draftPoints, setDraftPoints] = useState('');
  const [draftResult, setDraftResult] = useState<DraftHelperResponse | null>(null);

  // Leave clash state
  const [clashDept, setClashDept] = useState('');
  const [clashResult, setClashResult] = useState<LeaveClashInsightResponse | null>(null);

  const policiesQ = useQuery({ queryKey: ['ai', 'policies'], queryFn: aiApi.policies });
  const summaryQ = useQuery({
    queryKey: ['ai', 'weekly-summary'],
    queryFn: aiApi.weeklySummary,
    enabled: can('attendance:read_all'),
  });

  const askMutation = useMutation({
    mutationFn: () => aiApi.askHr(question),
    onSuccess: (res) => setAskResult(res),
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Ask HR unavailable',
        description: err instanceof ApiClientError ? err.message : 'Try again shortly.',
      }),
  });

  const addPolicy = useMutation({
    mutationFn: () =>
      aiApi.createPolicy({
        title: polTitle,
        sectionTitle: polSection,
        category: polCat,
        content: polContent,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ai', 'policies'] });
      setPolTitle('');
      setPolSection('');
      setPolContent('');
      pushToast({ tone: 'success', title: 'Policy section added' });
    },
  });

  const deletePolicy = useMutation({
    mutationFn: (id: string) => aiApi.deletePolicy(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ai', 'policies'] }),
  });

  const draftMutation = useMutation({
    mutationFn: () =>
      aiApi.draftHelper({
        kind: draftKind,
        tone: draftTone,
        topic: draftTopic,
        keyPoints: draftPoints || undefined,
      }),
    onSuccess: (res) => setDraftResult(res),
  });

  const clashMutation = useMutation({
    mutationFn: () => aiApi.leaveClashInsight({ department: clashDept || undefined }),
    onSuccess: (res) => setClashResult(res),
  });

  const policies = policiesQ.data?.policies ?? [];
  const summary = summaryQ.data;

  const tabs = [
    {
      id: 'ask-hr',
      label: isStaff ? 'Policy Q&A' : 'Ask HR',
      icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
      content: (
        <div className="space-y-4">
          <InlineBanner tone="info" title="Policy-grounded answers only">
            Answers come only from uploaded policy documents and never include salary, PAN, Aadhaar, or bank details. Press Ctrl+K anytime for plain-English navigation.
          </InlineBanner>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim()) askMutation.mutate();
            }}
          >
            <Input
              aria-label="Ask HR question"
              placeholder="e.g. How many casual leaves are allowed per year?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <Button type="submit" variant="primary" loading={askMutation.isPending}>
              Ask HR
            </Button>
          </form>

          {askResult ? (
            <PaperCard
              accent={askResult.found ? 'leaf' : 'marigold'}
              header={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold uppercase">Response</span>
                  <StatusPill
                    tone={askResult.mode === 'gemini' ? 'success' : 'primary'}
                    label={askResult.mode === 'gemini' ? 'Gemini AI' : 'Local policy search'}
                  />
                </div>
              }
            >
              <p className="whitespace-pre-line text-sm text-ink">{askResult.answer}</p>
              {askResult.citations.length > 0 ? (
                <div className="mt-4 space-y-2 border-t border-dashed border-border-strong pt-3">
                  <p className="text-xs font-bold uppercase text-ink-muted">Source sections</p>
                  {askResult.citations.map((c) => (
                    <div
                      key={c.policyId}
                      className="rounded-[4px] border-[1.5px] border-border-strong bg-surface-sunk p-2.5 text-xs"
                    >
                      <p className="font-semibold text-ink">
                        {c.title} · {c.sectionTitle}
                      </p>
                      <p className="mt-1 text-ink-muted">{c.excerpt}</p>
                    </div>
                  ))}
                </div>
              ) : null}
              {askResult.suggestTicket ? (
                <div className="mt-4">
                  <Link to="/helpdesk">
                    <Button
                      variant="highlight"
                      size="sm"
                      leftIcon={<LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Raise a Helpdesk ticket
                    </Button>
                  </Link>
                </div>
              ) : null}
            </PaperCard>
          ) : null}
        </div>
      ),
    },
    ...(canDraft
      ? [
          {
            id: 'draft-helper',
            label: 'Draft Helper',
            icon: <FilePenLine className="h-3.5 w-3.5" aria-hidden="true" />,
            content: (
              <div className="space-y-4">
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draftTopic.trim()) draftMutation.mutate();
                  }}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Draft type" htmlFor="dr-kind">
                      <Select
                        id="dr-kind"
                        value={draftKind}
                        onChange={(e) =>
                          setDraftKind(e.target.value as 'announcement' | 'offer_letter' | 'experience_letter')
                        }
                      >
                        <option value="announcement">Announcement</option>
                        <option value="offer_letter">Offer letter</option>
                        <option value="experience_letter">Experience letter</option>
                      </Select>
                    </Field>
                    <Field label="Tone" htmlFor="dr-tone">
                      <Select
                        id="dr-tone"
                        value={draftTone}
                        onChange={(e) => setDraftTone(e.target.value as 'formal' | 'warm' | 'concise')}
                      >
                        <option value="formal">Formal</option>
                        <option value="warm">Warm</option>
                        <option value="concise">Concise</option>
                      </Select>
                    </Field>
                  </div>
                  <Field label="Topic / role" htmlFor="dr-topic" required>
                    <Input
                      id="dr-topic"
                      placeholder="e.g. Diwali holiday office closure"
                      value={draftTopic}
                      onChange={(e) => setDraftTopic(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Key points" htmlFor="dr-points">
                    <Textarea
                      id="dr-points"
                      rows={3}
                      placeholder="Do not enter PAN, Aadhaar, bank, or salary numbers."
                      value={draftPoints}
                      onChange={(e) => setDraftPoints(e.target.value)}
                    />
                  </Field>
                  <Button type="submit" variant="primary" loading={draftMutation.isPending}>
                    Generate draft
                  </Button>
                </form>

                {draftResult ? (
                  <PaperCard
                    accent="marigold"
                    header={
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-xs font-bold uppercase">
                          {draftResult.notice}
                        </span>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => {
                            void navigator.clipboard?.writeText(draftResult.body);
                            pushToast({ tone: 'info', title: 'Draft copied' });
                          }}
                        >
                          Copy
                        </Button>
                      </div>
                    }
                  >
                    <Textarea
                      aria-label="Editable draft text"
                      rows={8}
                      value={draftResult.body}
                      onChange={(e) =>
                        setDraftResult({ ...draftResult, body: e.target.value })
                      }
                    />
                  </PaperCard>
                ) : null}
              </div>
            ),
          },
        ]
      : []),
    ...(canViewInsights
      ? [
          {
            id: 'insights',
            label: 'Insights',
            content: (
              <div className="space-y-6">
                {summary ? (
                  <PaperCard
                    accent="peacock"
                    header={
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-xs font-bold uppercase">
                          Weekly Attendance Summary ({summary.periodLabel})
                        </span>
                        <StatusPill
                          tone={summary.mode === 'gemini' ? 'success' : 'primary'}
                          label={summary.mode === 'gemini' ? 'Gemini AI' : 'Aggregate analysis'}
                        />
                      </div>
                    }
                  >
                    <p className="text-sm text-ink">{summary.narrative}</p>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <TicketCard title="Late" value={summary.metrics.lateCount} accent="marigold" />
                      <TicketCard title="Half day" value={summary.metrics.halfDayCount} accent="peacock" />
                      <TicketCard title="Overtime" value={summary.metrics.overtimeCount} accent="leaf" />
                      <TicketCard title="Absent" value={summary.metrics.absentCount} accent="brick" />
                    </div>
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-ink-muted">
                      {summary.flags.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </PaperCard>
                ) : null}

                <PaperCard
                  accent="marigold"
                  header={<span className="font-display text-xs font-bold uppercase">Leave clash insight</span>}
                >
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      aria-label="Filter department for clash insight"
                      placeholder="Department name (blank = whole company)"
                      value={clashDept}
                      onChange={(e) => setClashDept(e.target.value)}
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      loading={clashMutation.isPending}
                      onClick={() => clashMutation.mutate()}
                    >
                      Check clashes
                    </Button>
                  </div>
                  {clashResult ? (
                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill
                          tone={
                            clashResult.riskLevel === 'high'
                              ? 'danger'
                              : clashResult.riskLevel === 'medium'
                                ? 'highlight'
                                : 'success'
                          }
                          label={`${clashResult.riskLevel.toUpperCase()} risk (${clashResult.awayPct}% away)`}
                        />
                      </div>
                      <p className="text-ink">{clashResult.summary}</p>
                    </div>
                  ) : null}
                </PaperCard>
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'policies',
      label: `Policy Docs (${policies.length})`,
      icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />,
      content: (
        <div className="space-y-4">
          {canManagePolicies ? (
            <PaperCard accent="peacock" header={<span className="text-xs font-bold uppercase">Add policy section</span>}>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  addPolicy.mutate();
                }}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field label="Policy title" htmlFor="pol-title" required>
                    <Input id="pol-title" value={polTitle} onChange={(e) => setPolTitle(e.target.value)} required />
                  </Field>
                  <Field label="Section" htmlFor="pol-sec" required>
                    <Input id="pol-sec" value={polSection} onChange={(e) => setPolSection(e.target.value)} required />
                  </Field>
                  <Field label="Category" htmlFor="pol-cat">
                    <Select
                      id="pol-cat"
                      value={polCat}
                      onChange={(e) =>
                        setPolCat(e.target.value as 'leave' | 'attendance' | 'conduct' | 'benefits' | 'it' | 'general')
                      }
                    >
                      <option value="leave">Leave</option>
                      <option value="attendance">Attendance</option>
                      <option value="conduct">Conduct</option>
                      <option value="benefits">Benefits</option>
                      <option value="it">IT</option>
                      <option value="general">General</option>
                    </Select>
                  </Field>
                </div>
                <Field label="Policy text" htmlFor="pol-body" required>
                  <Textarea id="pol-body" rows={3} value={polContent} onChange={(e) => setPolContent(e.target.value)} required />
                </Field>
                <Button type="submit" variant="primary" size="sm" loading={addPolicy.isPending}>
                  Save policy section
                </Button>
              </form>
            </PaperCard>
          ) : null}

          {policies.length === 0 ? (
            <EmptyState
              title="No policy documents uploaded yet"
              description="HR or Admin can add handbook sections here to ground Ask HR answers."
            />
          ) : (
            <div className="space-y-3">
              {policies.map((p) => (
                <PaperCard
                  key={p.id}
                  padding="sm"
                  header={
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-ink">
                        {p.title} · {p.sectionTitle}
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusPill tone="primary" label={p.category} />
                        {canManagePolicies ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Delete ${p.title}`}
                            onClick={() => deletePolicy.mutate(p.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  }
                >
                  <p className="whitespace-pre-line text-xs text-ink-muted">{p.content}</p>
                </PaperCard>
              ))}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink">
          {isStaff ? 'AI Assistant' : 'Ask HR'}
        </h1>
        <p className="text-sm text-ink-muted">
          {isStaff
            ? 'Policy Q&A, draft helper, leave clash insights, weekly attendance summary, and Ctrl+K commands.'
            : 'Ask questions grounded in company policy documents, or press Ctrl+K to jump anywhere.'}
        </p>
      </div>
      <FolderTabs ariaLabel="AI assistant tabs" defaultTabId="ask-hr" items={tabs} />
    </div>
  );
}
