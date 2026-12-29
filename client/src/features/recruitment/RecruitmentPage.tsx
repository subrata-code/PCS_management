import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Plus, UserPlus } from 'lucide-react';
import {
  CANDIDATE_STAGES,
  CANDIDATE_STAGE_LABELS,
  type CandidateDto,
  type CandidateStage,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { recruitmentApi } from '@/lib/operationsApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  DataTable,
  EmptyState,
  Field,
  FolderTabs,
  InlineBanner,
  Input,
  Modal,
  PaperCard,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

const STAGE_TONE: Record<CandidateStage, 'neutral' | 'primary' | 'highlight' | 'success' | 'danger'> = {
  applied: 'neutral',
  screening: 'primary',
  interview: 'highlight',
  offer: 'primary',
  joined: 'success',
  rejected: 'danger',
};

export function RecruitmentPage() {
  return (
    <AppShell>
      <RequireAuth permission="referrals:create">
        <RecruitmentInner />
      </RequireAuth>
    </AppShell>
  );
}

function RecruitmentInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const canManage = can('recruitment:manage');

  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [referModalOpen, setReferModalOpen] = useState(false);
  const [candModalOpen, setCandModalOpen] = useState(false);

  const [jobTitle, setJobTitle] = useState('');
  const [jobDept, setJobDept] = useState('Engineering');
  const [jobLoc, setJobLoc] = useState('India · Hybrid');
  const [jobCount, setJobCount] = useState('1');
  const [jobDesc, setJobDesc] = useState('');

  const [refJobId, setRefJobId] = useState('');
  const [refName, setRefName] = useState('');
  const [refEmail, setRefEmail] = useState('');
  const [refPhone, setRefPhone] = useState('');
  const [refNote, setRefNote] = useState('');

  const jobsQuery = useQuery({ queryKey: ['recruitment', 'jobs'], queryFn: recruitmentApi.jobs });
  const candsQuery = useQuery({
    queryKey: ['recruitment', 'candidates'],
    queryFn: recruitmentApi.candidates,
  });

  const openJobs = (jobsQuery.data?.jobs ?? []).filter((j) => j.status === 'open');

  const createJob = useMutation({
    mutationFn: () =>
      recruitmentApi.createJob({
        title: jobTitle,
        department: jobDept,
        location: jobLoc,
        openings: Number(jobCount) || 1,
        description: jobDesc || undefined,
        status: 'open',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recruitment'] });
      setJobModalOpen(false);
      setJobTitle('');
      setJobDesc('');
      pushToast({ tone: 'success', title: 'Job opening published' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not create job',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      }),
  });

  const submitReferral = useMutation({
    mutationFn: () =>
      recruitmentApi.refer({
        jobOpeningId: refJobId || openJobs[0]?.id || '',
        name: refName,
        email: refEmail,
        phone: refPhone || undefined,
        resumeNote: refNote || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recruitment', 'candidates'] });
      setReferModalOpen(false);
      setRefName('');
      setRefEmail('');
      setRefPhone('');
      setRefNote('');
      pushToast({ tone: 'success', title: 'Referral submitted' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Referral failed',
        description: err instanceof ApiClientError ? err.message : 'Check inputs.',
      }),
  });

  const addCandidate = useMutation({
    mutationFn: () =>
      recruitmentApi.createCandidate({
        jobOpeningId: refJobId || openJobs[0]?.id || '',
        name: refName,
        email: refEmail,
        phone: refPhone || undefined,
        source: 'direct',
        resumeNote: refNote || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recruitment', 'candidates'] });
      setCandModalOpen(false);
      setRefName('');
      setRefEmail('');
      setRefPhone('');
      setRefNote('');
      pushToast({ tone: 'success', title: 'Candidate added to pipeline' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Could not add candidate',
        description: err instanceof ApiClientError ? err.message : 'Check inputs.',
      }),
  });

  const moveStage = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: CandidateStage }) =>
      recruitmentApi.updateCandidate(id, { stage }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recruitment', 'candidates'] });
      pushToast({ tone: 'info', title: 'Candidate stage updated' });
    },
  });

  const candidates = candsQuery.data?.candidates ?? [];
  const jobs = jobsQuery.data?.jobs ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            {canManage ? 'Recruitment Pipeline' : 'Open Roles & Referrals'}
          </h1>
          <p className="text-sm text-ink-muted">
            {canManage
              ? 'Manage job openings and move candidates across hiring stages.'
              : 'Browse open roles and refer candidates. You only see referrals you submitted.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
            disabled={openJobs.length === 0}
            onClick={() => {
              setRefJobId(openJobs[0]?.id ?? '');
              setReferModalOpen(true);
            }}
          >
            Refer candidate
          </Button>
          {canManage ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                disabled={openJobs.length === 0}
                onClick={() => {
                  setRefJobId(openJobs[0]?.id ?? '');
                  setCandModalOpen(true);
                }}
              >
                Add candidate
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Briefcase className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setJobModalOpen(true)}
              >
                New job opening
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {jobsQuery.isError ? (
        <InlineBanner tone="error">Could not load recruitment data.</InlineBanner>
      ) : null}

      <FolderTabs
        ariaLabel="Recruitment sections"
        defaultTabId="pipeline"
        items={[
          {
            id: 'pipeline',
            label: canManage ? `Pipeline (${candidates.length})` : `My Referrals (${candidates.length})`,
            content:
              candidates.length === 0 ? (
                <EmptyState
                  title={canManage ? 'No candidates yet' : 'No referrals submitted yet'}
                  description={
                    canManage
                      ? 'Add a candidate or wait for employee referrals.'
                      : 'Pick an open role and refer someone from your network.'
                  }
                />
              ) : canManage ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {CANDIDATE_STAGES.map((stage) => {
                    const list = candidates.filter((c) => c.stage === stage);
                    return (
                      <PaperCard
                        key={stage}
                        padding="sm"
                        accent={stage === 'joined' ? 'leaf' : stage === 'rejected' ? 'brick' : 'peacock'}
                        header={
                          <div className="flex items-center justify-between">
                            <span className="font-display text-xs font-bold uppercase tracking-wide">
                              {CANDIDATE_STAGE_LABELS[stage]}
                            </span>
                            <span className="tabular-mono text-xs font-semibold text-ink-muted">
                              {list.length}
                            </span>
                          </div>
                        }
                      >
                        <div className="space-y-2">
                          {list.length === 0 ? (
                            <p className="text-xs text-ink-muted">Empty stage</p>
                          ) : (
                            list.map((c: CandidateDto) => (
                              <div
                                key={c.id}
                                className="space-y-2 rounded-[4px] border-[1.5px] border-border-strong bg-surface-sunk p-2.5 text-xs"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="font-semibold text-ink">{c.name}</p>
                                    <p className="text-ink-muted">{c.jobTitle ?? 'Role'}</p>
                                    <p className="tabular-mono text-[11px] text-ink-muted">{c.email}</p>
                                  </div>
                                  <StatusPill tone="neutral" label={c.source} />
                                </div>
                                <Select
                                  aria-label={`Stage for ${c.name}`}
                                  value={c.stage}
                                  onChange={(e) =>
                                    moveStage.mutate({
                                      id: c.id,
                                      stage: e.target.value as CandidateStage,
                                    })
                                  }
                                >
                                  {CANDIDATE_STAGES.map((s) => (
                                    <option key={s} value={s}>
                                      {CANDIDATE_STAGE_LABELS[s]}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            ))
                          )}
                        </div>
                      </PaperCard>
                    );
                  })}
                </div>
              ) : (
                <DataTable
                  caption="My referrals"
                  rows={candidates}
                  rowKey={(r) => r.id}
                  columns={[
                    { key: 'name', header: 'Candidate', render: (r) => <span className="font-semibold">{r.name}</span> },
                    { key: 'job', header: 'Role', render: (r) => r.jobTitle ?? '—' },
                    { key: 'email', header: 'Email', render: (r) => <span className="tabular-mono text-xs">{r.email}</span> },
                    {
                      key: 'stage',
                      header: 'Stage',
                      render: (r) => (
                        <StatusPill tone={STAGE_TONE[r.stage]} label={CANDIDATE_STAGE_LABELS[r.stage]} />
                      ),
                    },
                  ]}
                />
              ),
          },
          {
            id: 'jobs',
            label: `Openings (${jobs.length})`,
            content:
              jobs.length === 0 ? (
                <EmptyState
                  title="No job openings published"
                  description="HR or Admin can publish roles to start accepting referrals."
                />
              ) : (
                <DataTable
                  caption="Job openings"
                  rows={jobs}
                  rowKey={(r) => r.id}
                  columns={[
                    { key: 'title', header: 'Title', render: (r) => <span className="font-semibold">{r.title}</span> },
                    { key: 'dept', header: 'Department', render: (r) => r.department },
                    { key: 'loc', header: 'Location', render: (r) => r.location },
                    { key: 'openings', header: 'Seats', render: (r) => <span className="tabular-mono">{r.openings}</span> },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (r) => (
                        <StatusPill
                          tone={r.status === 'open' ? 'success' : r.status === 'paused' ? 'highlight' : 'neutral'}
                          label={r.status}
                        />
                      ),
                    },
                  ]}
                />
              ),
          },
        ]}
      />

      <Modal open={jobModalOpen} onClose={() => setJobModalOpen(false)} title="New job opening">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            createJob.mutate();
          }}
        >
          <Field label="Job title" htmlFor="job-title" required>
            <Input id="job-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Department" htmlFor="job-dept" required>
              <Input id="job-dept" value={jobDept} onChange={(e) => setJobDept(e.target.value)} required />
            </Field>
            <Field label="Seats" htmlFor="job-seats" required>
              <Input id="job-seats" type="number" min={1} value={jobCount} onChange={(e) => setJobCount(e.target.value)} />
            </Field>
          </div>
          <Field label="Location" htmlFor="job-loc" required>
            <Input id="job-loc" value={jobLoc} onChange={(e) => setJobLoc(e.target.value)} required />
          </Field>
          <Field label="Description" htmlFor="job-desc">
            <Textarea id="job-desc" rows={3} value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setJobModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={createJob.isPending}>Publish role</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={referModalOpen || candModalOpen}
        onClose={() => {
          setReferModalOpen(false);
          setCandModalOpen(false);
        }}
        title={referModalOpen ? 'Refer a candidate' : 'Add candidate'}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (referModalOpen) submitReferral.mutate();
            else addCandidate.mutate();
          }}
        >
          <Field label="Open role" htmlFor="cand-job" required>
            <Select id="cand-job" value={refJobId} onChange={(e) => setRefJobId(e.target.value)} required>
              {openJobs.map((j) => (
                <option key={j.id} value={j.id}>{j.title} · {j.department}</option>
              ))}
            </Select>
          </Field>
          <Field label="Candidate name" htmlFor="cand-name" required>
            <Input id="cand-name" value={refName} onChange={(e) => setRefName(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Email" htmlFor="cand-email" required>
              <Input id="cand-email" type="email" value={refEmail} onChange={(e) => setRefEmail(e.target.value)} required />
            </Field>
            <Field label="Phone" htmlFor="cand-phone">
              <Input id="cand-phone" value={refPhone} onChange={(e) => setRefPhone(e.target.value)} />
            </Field>
          </div>
          <Field label="Resume / referral note" htmlFor="cand-note">
            <Textarea id="cand-note" rows={3} value={refNote} onChange={(e) => setRefNote(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                setReferModalOpen(false);
                setCandModalOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              loading={submitReferral.isPending || addCandidate.isPending}
            >
              {referModalOpen ? 'Submit referral' : 'Add to pipeline'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
