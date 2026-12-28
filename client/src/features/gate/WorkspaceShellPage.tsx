import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, KeyRound, ShieldCheck } from 'lucide-react';
import { type TwoFactorSetupPayload } from '@office-pulse/shared';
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
  useToast,
} from '@/components/ui';
import { ControlRoomView } from '@/features/dashboard/ControlRoomView';
import { MyDeskView } from '@/features/dashboard/MyDeskView';
import { PeopleDeskView } from '@/features/dashboard/PeopleDeskView';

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
      {/* Mandatory 2FA setup blocks Control Room until enrolled */}
      {user.twoFactorSetupRequired ? (
        <PaperCard
          accent="marigold"
          header={
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
              <ShieldCheck className="h-4 w-4 text-peacock-text" aria-hidden="true" />
              Mandatory Admin Two-Factor Authentication (TOTP)
            </span>
          }
        >
          <div className="space-y-4">
            <InlineBanner tone="warning" title="Action required before accessing Control Room">
              Enable two-factor authentication to unlock live dashboards, approvals, company setup,
              and audit logs.
            </InlineBanner>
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
                  <p className="font-semibold text-ink">Manual key (Google Authenticator / Authy):</p>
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
                  Verify &amp; unlock Control Room
                </Button>
              </form>
            )}
          </div>
        </PaperCard>
      ) : (
        <>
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

          {user.role === 'admin' ? (
            <ControlRoomView />
          ) : user.role === 'hr' ? (
            <PeopleDeskView />
          ) : (
            <MyDeskView />
          )}
        </>
      )}
    </AppShell>
  );
}
