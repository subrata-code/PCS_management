import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, Layers, MailCheck } from 'lucide-react';
import { passwordSchema } from '@office-pulse/shared';
import { ApiClientError, authApi } from '@/lib/api';
import {
  Button,
  ClockBadge,
  Field,
  InlineBanner,
  Input,
  PaperCard,
  PasswordInput,
  ThemeToggle,
} from '@/components/ui';

function AuthPageShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b-[1.5px] border-border-strong bg-peacock text-peacock-on">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-peacock-on">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border-[1.5px] border-border-strong bg-marigold text-marigold-on shadow-paper-xs">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-sm font-bold sm:text-base">Office Pulse</span>
          </Link>
          <div className="flex items-center gap-2">
            <ClockBadge className="text-ink" />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-peacock-text hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to The Front Gate</span>
        </Link>
        <PaperCard accent="peacock" shadow="md" header={<h1 className="font-display text-base font-bold">{title}</h1>}>
          {children}
        </PaperCard>
      </main>
    </div>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const initialToken = params.get('token') ?? '';
  const [token, setToken] = useState(initialToken);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const verify = async (rawToken: string) => {
    const clean = rawToken.trim();
    if (!clean) {
      setStatus('error');
      setMessage('Paste the verification token from your email.');
      return;
    }
    setStatus('loading');
    setMessage('');
    try {
      const res = await authApi.verifyEmail(clean);
      setStatus('success');
      setMessage(res.message);
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof ApiClientError ? err.message : 'Verification failed.');
    }
  };

  useEffect(() => {
    if (initialToken) {
      void verify(initialToken);
    }
  }, [initialToken]);

  return (
    <AuthPageShell title="Email Verification">
      <div className="space-y-4">
        {status === 'success' ? (
          <>
            <InlineBanner tone="success" title="Email verified">
              {message}
            </InlineBanner>
            <Link to="/">
              <Button variant="primary" className="w-full" leftIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}>
                Proceed to The Front Gate
              </Button>
            </Link>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verify(token);
            }}
            className="space-y-4"
          >
            <div className="flex items-center gap-2.5 text-sm text-ink-muted">
              <MailCheck className="h-5 w-5 shrink-0 text-peacock-text" aria-hidden="true" />
              <p>Paste the verification token sent to your work email to activate or queue your pass.</p>
            </div>
            {status === 'error' ? <InlineBanner tone="error">{message}</InlineBanner> : null}
            <Field label="Verification token" htmlFor="verify-token" required>
              <Input
                id="verify-token"
                className="tabular-mono"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste token here"
              />
            </Field>
            <Button type="submit" variant="primary" className="w-full" loading={status === 'loading'}>
              Verify email
            </Button>
          </form>
        )}
      </div>
    </AuthPageShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim()) {
      setStatus('error');
      setMessage('Enter your work email address.');
      return;
    }
    setStatus('loading');
    try {
      const res = await authApi.forgotPassword(email.trim());
      setStatus('success');
      setMessage(res.message);
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof ApiClientError ? err.message : 'Could not submit request.');
    }
  };

  return (
    <AuthPageShell title="Forgot Password">
      <div className="space-y-4">
        {status === 'success' ? (
          <>
            <InlineBanner tone="success" title="Check your inbox">
              {message}
            </InlineBanner>
            <div className="flex flex-wrap gap-2">
              <Link to="/reset-password">
                <Button variant="primary" size="sm">
                  I have a reset token
                </Button>
              </Link>
              <Link to="/">
                <Button variant="secondary" size="sm">
                  Return to gate
                </Button>
              </Link>
            </div>
          </>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <p className="text-sm text-ink-muted">
              Enter your work email. For security, we show the same message whether or not an account exists.
            </p>
            {status === 'error' ? <InlineBanner tone="error">{message}</InlineBanner> : null}
            <Field label="Work email" htmlFor="forgot-email" required>
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.in"
              />
            </Field>
            <Button type="submit" variant="primary" className="w-full" loading={status === 'loading'}>
              Send reset link
            </Button>
          </form>
        )}
      </div>
    </AuthPageShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const pwdCheck = passwordSchema.safeParse(newPassword);
    if (!pwdCheck.success) {
      setStatus('error');
      setMessage(pwdCheck.error.issues[0]?.message ?? 'Choose a stronger password.');
      return;
    }
    if (!token.trim()) {
      setStatus('error');
      setMessage('Enter the password reset token.');
      return;
    }
    setStatus('loading');
    try {
      const res = await authApi.resetPassword(token.trim(), newPassword);
      setStatus('success');
      setMessage(res.message);
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof ApiClientError ? err.message : 'Could not reset password.');
    }
  };

  return (
    <AuthPageShell title="Reset Password">
      <div className="space-y-4">
        {status === 'success' ? (
          <>
            <InlineBanner tone="success" title="Password updated">
              {message}
            </InlineBanner>
            <Link to="/">
              <Button variant="primary" className="w-full">
                Sign in with new password
              </Button>
            </Link>
          </>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-ink-muted">
              <KeyRound className="h-4 w-4 shrink-0 text-peacock-text" aria-hidden="true" />
              <p>Setting a new password signs out all existing sessions.</p>
            </div>
            {status === 'error' ? <InlineBanner tone="error">{message}</InlineBanner> : null}
            <Field label="Reset token" htmlFor="reset-token" required>
              <Input
                id="reset-token"
                className="tabular-mono"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
              />
            </Field>
            <Field
              label="New password"
              htmlFor="reset-password"
              required
              hint="10+ chars, upper, lower, and number."
            >
              <PasswordInput
                id="reset-password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </Field>
            <Button type="submit" variant="primary" className="w-full" loading={status === 'loading'}>
              Update password
            </Button>
          </form>
        )}
      </div>
    </AuthPageShell>
  );
}

