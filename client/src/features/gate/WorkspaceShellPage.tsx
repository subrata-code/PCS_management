import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Copy,
  KeyRound,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ROLE_LABELS, type TwoFactorSetupPayload } from '@office-pulse/shared';
import { ApiClientError, authApi, getAccessToken } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import {
  Button,
  EmptyState,
  Field,
  InlineBanner,
  Input,
  PaperCard,
  RubberStamp,
  StatusPill,
  useToast,
} from '@/components/ui';

export function WorkspaceShellPage() {
  const { user, setSession } = useAuth();
  const { pushToast } = useToast();

  const [setupData, setSetupData] = useState<TwoFactorSetupPayload | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!user) {
    return (
      <AppShell>
        <div className="mx-auto flex max-w-lg flex-1 items-center justify-center py-12">
          <EmptyState
            title="No active pass"
            description="Check in at The Front Gate to enter your workspace."
            action={
              <Link to="/">
                <Button variant="primary">Go to The Front Gate</Button>
              </Link>
            }
          />
        </div>
      </AppShell>
    );
  }

  const handleStartTwoFactor = async () => {
    setLoading(true);
    setTwoFactorError(null);
    try {
      const data = await authApi.setupTwoFactor();
      setSetupData(data);
    } catch (err) {
      setTwoFactorError(err instanceof ApiClientError ? err.message : 'Failed to start 2FA setup.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setTwoFactorError(null);
    try {
      const res = await authApi.verifyTwoFactorSetup(totpCode.trim());
      setBackupCodes(res.backupCodes);
      setSetupData(null);
      setTotpCode('');
      const currentToken = getAccessToken();
      if (currentToken) {
        setSession(res.user, currentToken);
      }
      pushToast({ tone: 'success', title: 'Two-factor enabled', description: res.message });
    } catch (err) {
      setTwoFactorError(err instanceof ApiClientError ? err.message : 'Invalid code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <PaperCard
        accent="leaf"
        header={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
              <CheckCircle2 className="h-4 w-4 text-leaf-text" aria-hidden="true" />
              Session active
            </span>
            <RubberStamp label="Checked In" tone="leaf" angle={-3} />
          </div>
        }
      >
        <h1 className="font-display text-2xl font-bold text-ink">
          Welcome to Office Pulse, {user.name}.
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
          Your role ({ROLE_LABELS[user.role]}) was verified from the database. Open Company Setup
          or Employee Directory below. Attendance, leave, and the full role dashboards arrive in
          Phases 5–6.
        </p>
        <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-border-subtle pt-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-ink-muted">Account Email</dt>
            <dd className="tabular-mono mt-0.5 font-semibold text-ink">{user.email}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Verified Role</dt>
            <dd className="mt-0.5">
              <StatusPill tone="primary" label={ROLE_LABELS[user.role]} />
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Two-Factor Security</dt>
            <dd className="mt-0.5">
              <StatusPill
                tone={
                  user.twoFactorEnabled ? 'success' : user.twoFactorRequired ? 'danger' : 'neutral'
                }
                label={
                  user.twoFactorEnabled
                    ? '2FA Enabled'
                    : user.twoFactorRequired
                      ? 'Required Now'
                      : 'Optional'
                }
              />
            </dd>
          </div>
        </dl>
      </PaperCard>

      {/* Active Modules */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <PaperCard accent="leaf">
          <h2 className="font-display text-lg font-bold">Attendance</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Hold-to-check-in, breaks, heatmap, and correction requests.
          </p>
          <Link to="/attendance" className="mt-3 inline-flex">
            <Button variant="leaf" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}>
              Open
            </Button>
          </Link>
        </PaperCard>
        <PaperCard accent="marigold">
          <h2 className="font-display text-lg font-bold">Leave</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Balance tickets, clash warnings, and rubber-stamp approvals.
          </p>
          <Link to="/leave" className="mt-3 inline-flex">
            <Button variant="highlight" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}>
              Open
            </Button>
          </Link>
        </PaperCard>
        <PaperCard accent="peacock">
          <h2 className="flex items-center gap-1.5 font-display text-lg font-bold">
            <Building2 className="h-4 w-4 text-peacock-text" aria-hidden="true" />
            Setup
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Departments, shifts, holidays, leave types, and locations.
          </p>
          <Link to="/company-setup" className="mt-3 inline-flex">
            <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}>
              Open
            </Button>
          </Link>
        </PaperCard>
        <PaperCard accent="peacock">
          <h2 className="flex items-center gap-1.5 font-display text-lg font-bold">
            <Users className="h-4 w-4 text-peacock-text" aria-hidden="true" />
            Directory
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Search, CSV import preview, and 8-tab employee folders.
          </p>
          <Link to="/employees" className="mt-3 inline-flex">
            <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}>
              Open
            </Button>
          </Link>
        </PaperCard>
      </section>

      {user.twoFactorSetupRequired || (!user.twoFactorEnabled && !backupCodes) ? (
        <PaperCard
          accent={user.twoFactorSetupRequired ? 'marigold' : 'peacock'}
          header={
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
              <ShieldCheck className="h-4 w-4 text-peacock-text" aria-hidden="true" />
              Two-Factor Authentication (TOTP)
            </span>
          }
        >
          <div className="space-y-4">
            {user.twoFactorSetupRequired ? (
              <InlineBanner tone="warning" title="Mandatory Admin setup">
                Enable two-factor authentication before accessing Control Room, setup mutations, or
                audit logs.
              </InlineBanner>
            ) : (
              <p className="text-sm text-ink-muted">
                Protect your account with a 6-digit authenticator app code on every sign-in.
              </p>
            )}
            {twoFactorError ? <InlineBanner tone="error">{twoFactorError}</InlineBanner> : null}
            {!setupData ? (
              <Button
                variant="primary"
                loading={loading}
                leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                onClick={() => void handleStartTwoFactor()}
              >
                Set up authenticator app
              </Button>
            ) : (
              <form onSubmit={(e) => void handleVerifyTwoFactor(e)} className="space-y-4">
                <div className="rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk p-3.5 text-xs">
                  <p className="font-semibold text-ink">Manual key:</p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <code className="tabular-mono text-sm font-semibold text-ink">
                      {setupData.manualKey}
                    </code>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => {
                        void navigator.clipboard?.writeText(setupData.manualKey);
                        pushToast({ tone: 'info', title: 'Copied manual key' });
                      }}
                    >
                      Copy
                    </Button>
                  </div>
                </div>
                <Field label="Enter 6-digit verification code" htmlFor="setup-totp-code" required>
                  <Input
                    id="setup-totp-code"
                    className="tabular-mono max-w-[200px] tracking-widest"
                    placeholder="123456"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                  />
                </Field>
                <Button type="submit" variant="leaf" loading={loading}>
                  Verify &amp; enable 2FA
                </Button>
              </form>
            )}
          </div>
        </PaperCard>
      ) : null}

      {backupCodes ? (
        <PaperCard
          accent="marigold"
          header={<span className="text-xs font-bold uppercase">Save your backup codes (shown once)</span>}
        >
          <p className="text-xs text-ink-muted">
            Store these single-use codes safely in case you lose access to your authenticator app.
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {backupCodes.map((code) => (
              <li
                key={code}
                className="tabular-mono rounded-[4px] border-[1.5px] border-border-strong bg-surface-sunk px-2.5 py-1.5 text-center text-xs font-semibold"
              >
                {code}
              </li>
            ))}
          </ul>
        </PaperCard>
      ) : null}
    </AppShell>
  );
}
