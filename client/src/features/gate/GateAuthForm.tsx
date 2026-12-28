import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Clock,
  KeyRound,
  MailCheck,
  RotateCw,
  ShieldAlert,
  Ticket,
  Trash2,
} from 'lucide-react';
import {
  ROLE_LABELS,
  loginSchema,
  registerEmployeeSchema,
  registerHrRequestSchema,
  type AuthSessionResponse,
  type LoginInput,
  type RegisterEmployeeInput,
  type RegisterHrRequestInput,
  type Role,
} from '@office-pulse/shared';
import { ApiClientError, authApi } from '@/lib/api';
import {
  Button,
  Field,
  InlineBanner,
  Input,
  PaperCard,
  PasswordInput,
  RubberStamp,
  Textarea,
} from '@/components/ui';
import type { GateMode, ReaderState } from './LanyardIdCard';

export interface LivePreviewPatch {
  name?: string;
  department?: string;
  photoUrl?: string | null;
}

export interface GateAuthFormProps {
  selectedRole: Role;
  mode: GateMode;
  readerState: ReaderState;
  photoUrl: string | null;
  onModeChange: (mode: GateMode) => void;
  onPreviewChange: (patch: LivePreviewPatch) => void;
  onReaderStateChange: (state: ReaderState) => void;
  onAuthFailure: () => void;
  onAuthenticated: (session: AuthSessionResponse) => void;
}

type SpecialPanel =
  | null
  | { kind: 'verify_needed'; email: string; message: string }
  | { kind: 'pending_approval'; role: Role; message: string }
  | { kind: 'registered'; message: string; approvalRequired: boolean; role: Role };

export function GateAuthForm({
  selectedRole,
  mode,
  photoUrl,
  onModeChange,
  onPreviewChange,
  onReaderStateChange,
  onAuthFailure,
  onAuthenticated,
}: GateAuthFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [specialPanel, setSpecialPanel] = useState<SpecialPanel>(null);
  const [twoFactorStep, setTwoFactorStep] = useState<{
    email: string;
    password: string;
    useBackup: boolean;
  } | null>(null);
  const [twoFactorInput, setTwoFactorInput] = useState('');
  const [emailOtpStep, setEmailOtpStep] = useState<{
    email: string;
    password: string;
    maskedEmail: string;
    message: string;
    deliverySent: boolean;
  } | null>(null);
  const [emailOtpInput, setEmailOtpInput] = useState('');
  const [emailOtpInfo, setEmailOtpInfo] = useState<string | null>(null);
  const [empJoinMethod, setEmpJoinMethod] = useState<'invite' | 'request'>('invite');
  const [resendState, setResendState] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const empForm = useForm<RegisterEmployeeInput>({
    resolver: zodResolver(registerEmployeeSchema),
    defaultValues: { name: '', email: '', password: '', department: '', inviteCode: '' },
  });

  const hrForm = useForm<RegisterHrRequestInput>({
    resolver: zodResolver(registerHrRequestSchema),
    defaultValues: { name: '', email: '', password: '', department: 'Human Resources', reason: '' },
  });

  const handlePhotoPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Choose a PNG, JPG, or WebP image for the badge preview.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError('Badge preview photo must be under 2 MB.');
      return;
    }
    setFormError(null);
    const objectUrl = URL.createObjectURL(file);
    onPreviewChange({ photoUrl: objectUrl });
  };

  const resetMessages = () => {
    setFormError(null);
    setSpecialPanel(null);
    setResendState(null);
    setTwoFactorStep(null);
    setTwoFactorInput('');
    setEmailOtpStep(null);
    setEmailOtpInput('');
    setEmailOtpInfo(null);
  };

  const submitSignIn = async (values: LoginInput) => {
    setSubmitting(true);
    setFormError(null);
    onReaderStateChange('reading');

    try {
      const result = await authApi.login({
        ...values,
        selectedDoor: selectedRole, // Strictly visual; server always resolves role from DB.
      });

      if ('requiresEmailOtp' in result) {
        onReaderStateChange('ready');
        setEmailOtpStep({
          email: values.email,
          password: values.password,
          maskedEmail: result.maskedEmail,
          message: result.message,
          deliverySent: result.deliverySent,
        });
        setEmailOtpInput('');
        setEmailOtpInfo(result.message);
        return;
      }

      if ('requiresTwoFactor' in result) {
        onReaderStateChange('ready');
        setTwoFactorStep({ email: values.email, password: values.password, useBackup: false });
        return;
      }

      onReaderStateChange('granted');
      onAuthenticated(result);
    } catch (err) {
      onReaderStateChange('rejected');
      onAuthFailure();

      if (err instanceof ApiClientError) {
        if (err.code === 'EMAIL_NOT_VERIFIED') {
          setSpecialPanel({
            kind: 'verify_needed',
            email: values.email,
            message: err.message,
          });
          return;
        }
        if (err.code === 'ACCOUNT_PENDING_APPROVAL') {
          setSpecialPanel({
            kind: 'pending_approval',
            role: selectedRole,
            message: err.message,
          });
          return;
        }
        setFormError(err.message);
      } else {
        setFormError('Could not reach the server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const submitEmailOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!emailOtpStep) return;

    const trimmed = emailOtpInput.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setFormError('Enter the 6-digit OTP sent to your email.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    onReaderStateChange('reading');
    try {
      const result = await authApi.login({
        email: emailOtpStep.email,
        password: emailOtpStep.password,
        selectedDoor: selectedRole,
        otpCode: trimmed,
      });

      if ('requiresEmailOtp' in result || 'requiresTwoFactor' in result) {
        setFormError(result.message);
        onReaderStateChange('rejected');
        onAuthFailure();
        return;
      }

      onReaderStateChange('granted');
      onAuthenticated(result);
    } catch (err) {
      onReaderStateChange('rejected');
      onAuthFailure();
      setFormError(err instanceof ApiClientError ? err.message : 'OTP verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendEmailOtp = async () => {
    if (!emailOtpStep) return;
    setSubmitting(true);
    setFormError(null);
    setEmailOtpInfo(null);
    try {
      const res = await authApi.resendLoginOtp(emailOtpStep.email, emailOtpStep.password);
      setEmailOtpStep((prev) =>
        prev
          ? { ...prev, maskedEmail: res.maskedEmail, message: res.message, deliverySent: res.deliverySent }
          : null,
      );
      setEmailOtpInfo(res.message);
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not resend OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitTwoFactor = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!twoFactorStep) return;

    const trimmed = twoFactorInput.trim();
    if (!trimmed) {
      setFormError(
        twoFactorStep.useBackup
          ? 'Enter one of your backup codes.'
          : 'Enter the 6-digit code from your authenticator app.',
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    onReaderStateChange('reading');
    try {
      const result = await authApi.login({
        email: twoFactorStep.email,
        password: twoFactorStep.password,
        selectedDoor: selectedRole,
        ...(twoFactorStep.useBackup ? { backupCode: trimmed } : { totpCode: trimmed }),
      });

      if ('requiresTwoFactor' in result || 'requiresEmailOtp' in result) {
        setFormError(result.message);
        onReaderStateChange('rejected');
        onAuthFailure();
        return;
      }

      onReaderStateChange('granted');
      onAuthenticated(result);
    } catch (err) {
      onReaderStateChange('rejected');
      onAuthFailure();
      setFormError(err instanceof ApiClientError ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitEmployeeJoin = async (values: RegisterEmployeeInput) => {
    setSubmitting(true);
    setFormError(null);
    onReaderStateChange('reading');

    try {
      const payload: RegisterEmployeeInput = {
        name: values.name,
        email: values.email,
        password: values.password,
        department: values.department || undefined,
        ...(empJoinMethod === 'invite' && values.inviteCode
          ? { inviteCode: values.inviteCode }
          : {}),
      };
      const result = await authApi.registerEmployee(payload);
      onReaderStateChange('ready');
      setSpecialPanel({
        kind: 'registered',
        message: result.message,
        approvalRequired: result.approvalRequired,
        role: 'employee',
      });
    } catch (err) {
      onReaderStateChange('rejected');
      onAuthFailure();
      setFormError(err instanceof ApiClientError ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitHrRequest = async (values: RegisterHrRequestInput) => {
    setSubmitting(true);
    setFormError(null);
    onReaderStateChange('reading');

    try {
      const result = await authApi.registerHrRequest({
        ...values,
        department: values.department || 'Human Resources',
        reason: values.reason || undefined,
      });
      onReaderStateChange('ready');
      setSpecialPanel({
        kind: 'registered',
        message: result.message,
        approvalRequired: true,
        role: 'hr',
      });
    } catch (err) {
      onReaderStateChange('rejected');
      onAuthFailure();
      setFormError(err instanceof ApiClientError ? err.message : 'Request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (email: string) => {
    setResendState(null);
    try {
      const res = await authApi.resendVerification(email);
      setResendState(res.message);
    } catch (err) {
      setResendState(err instanceof ApiClientError ? err.message : 'Could not resend email.');
    }
  };

  const accentMap: Record<Role, 'leaf' | 'peacock' | 'marigold'> = {
    employee: 'leaf',
    hr: 'peacock',
    admin: 'marigold',
  };

  return (
    <PaperCard
      accent={accentMap[selectedRole]}
      shadow="md"
      padding="md"
      header={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-display text-sm font-bold text-ink">
              {ROLE_LABELS[selectedRole]} Door · {mode === 'signin' ? 'Sign in' : 'Join'}
            </p>
            <p className="text-[11px] text-ink-muted">
              Role is always verified from your account on the server.
            </p>
          </div>
          <div className="flex items-center gap-1.5" role="group" aria-label="Switch form mode">
            <button
              type="button"
              onClick={() => {
                resetMessages();
                onModeChange('signin');
              }}
              aria-pressed={mode === 'signin'}
              className={`rounded-[4px] border-[1.5px] border-border-strong px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-peacock text-peacock-on'
                  : 'bg-surface text-ink hover:bg-surface-hover'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                resetMessages();
                onModeChange('join');
              }}
              aria-pressed={mode === 'join'}
              className={`inline-flex items-center gap-1 rounded-[4px] border-[1.5px] border-border-strong px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === 'join'
                  ? 'bg-marigold text-marigold-on'
                  : 'bg-surface text-ink hover:bg-surface-hover'
              }`}
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              <span>Join</span>
            </button>
          </div>
        </div>
      }
    >
      {/* Special status panels: verification needed / pending approval / registered */}
      {specialPanel?.kind === 'verify_needed' ? (
        <div className="space-y-4 py-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border-[1.5px] border-border-strong bg-marigold text-marigold-on shadow-paper-xs">
              <MailCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold">Verify your email first</h3>
              <p className="tabular-mono text-xs text-ink-muted">{specialPanel.email}</p>
            </div>
          </div>
          <InlineBanner tone="warning">{specialPanel.message}</InlineBanner>
          {resendState ? <InlineBanner tone="info">{resendState}</InlineBanner> : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => void handleResend(specialPanel.email)}>
              Resend verification link
            </Button>
            <Link to="/verify-email">
              <Button variant="secondary" size="sm">
                Enter token
              </Button>
            </Link>
            <Button variant="ghost" size="sm" onClick={resetMessages}>
              Back to sign in
            </Button>
          </div>
        </div>
      ) : specialPanel?.kind === 'pending_approval' ? (
        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border-[1.5px] border-border-strong bg-peacock-soft text-peacock-text shadow-paper-xs">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold">Waiting for approval</h3>
                <p className="text-xs text-ink-muted">Your email is verified.</p>
              </div>
            </div>
            <RubberStamp label="Pending" tone="marigold" angle={-5} />
          </div>
          <InlineBanner tone="info">{specialPanel.message}</InlineBanner>
          <Button variant="secondary" size="sm" onClick={resetMessages}>
            Back to sign in
          </Button>
        </div>
      ) : specialPanel?.kind === 'registered' ? (
        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border-[1.5px] border-leaf bg-leaf-soft text-leaf-text shadow-paper-xs">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold">Pass request filed</h3>
                <p className="text-xs text-ink-muted">
                  {specialPanel.role === 'hr'
                    ? 'Admin approval required after verification'
                    : specialPanel.approvalRequired
                      ? 'HR approval required after verification'
                      : 'Invite verified — ready after email check'}
                </p>
              </div>
            </div>
          </div>
          <InlineBanner tone="success">{specialPanel.message}</InlineBanner>
          <div className="flex flex-wrap gap-2">
            <Link to="/verify-email">
              <Button variant="primary" size="sm">
                Verify email token
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                resetMessages();
                onModeChange('signin');
              }}
            >
              Return to sign in
            </Button>
          </div>
        </div>
      ) : emailOtpStep ? (
        /* Email OTP Challenge */
        <form onSubmit={(e) => void submitEmailOtp(e)} className="space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[6px] border-[1.5px] border-border-strong bg-marigold text-marigold-on">
              <MailCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold">Email OTP verification</h3>
              <p className="text-xs text-ink-muted">
                Enter the 6-digit code sent to <span className="tabular-mono">{emailOtpStep.maskedEmail}</span>.
              </p>
            </div>
          </div>

          {emailOtpInfo ? (
            <InlineBanner tone={emailOtpStep.deliverySent ? 'info' : 'warning'}>
              {emailOtpInfo}
            </InlineBanner>
          ) : null}
          {formError ? <InlineBanner tone="error">{formError}</InlineBanner> : null}

          <Field label="6-digit email OTP" htmlFor="gate-email-otp-code" required>
            <Input
              id="gate-email-otp-code"
              className="tabular-mono tracking-widest"
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              placeholder="123456"
              value={emailOtpInput}
              onChange={(e) => setEmailOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </Field>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleResendEmailOtp()}
              className="text-xs font-semibold text-peacock-text underline underline-offset-2 disabled:opacity-50"
            >
              Resend OTP
            </button>
            <button
              type="button"
              onClick={resetMessages}
              className="text-xs text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>

          <Button type="submit" variant="primary" className="w-full" loading={submitting}>
            Verify OTP &amp; check in
          </Button>
        </form>
      ) : twoFactorStep ? (
        /* 2FA Challenge */
        <form onSubmit={(e) => void submitTwoFactor(e)} className="space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[6px] border-[1.5px] border-border-strong bg-marigold text-marigold-on">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold">Two-factor verification</h3>
              <p className="text-xs text-ink-muted">
                {twoFactorStep.useBackup
                  ? 'Enter an unused single-use backup code.'
                  : 'Enter the 6-digit code from your authenticator app.'}
              </p>
            </div>
          </div>

          {formError ? <InlineBanner tone="error">{formError}</InlineBanner> : null}

          <Field
            label={twoFactorStep.useBackup ? 'Backup code' : 'Authenticator code'}
            htmlFor="gate-2fa-code"
            required
          >
            <Input
              id="gate-2fa-code"
              className="tabular-mono tracking-widest"
              autoComplete="one-time-code"
              placeholder={twoFactorStep.useBackup ? 'ABCD-1234' : '123456'}
              value={twoFactorInput}
              onChange={(e) => setTwoFactorInput(e.target.value)}
            />
          </Field>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setTwoFactorInput('');
                setTwoFactorStep((prev) =>
                  prev ? { ...prev, useBackup: !prev.useBackup } : null,
                );
              }}
              className="text-xs font-semibold text-peacock-text underline underline-offset-2"
            >
              {twoFactorStep.useBackup ? 'Use 6-digit app code' : 'Use a backup code instead'}
            </button>
            <button
              type="button"
              onClick={resetMessages}
              className="text-xs text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>

          <Button type="submit" variant="primary" className="w-full" loading={submitting}>
            Verify and check in
          </Button>
        </form>
      ) : mode === 'signin' ? (
        /* SIGN IN FORM */
        <form
          onSubmit={loginForm.handleSubmit((vals) => void submitSignIn(vals))}
          className="space-y-4"
          noValidate
        >
          {formError ? (
            <InlineBanner tone="error" title="Gate reader rejected">
              {formError}
            </InlineBanner>
          ) : null}

          <Field
            label="Work email"
            htmlFor="gate-login-email"
            required
            error={loginForm.formState.errors.email?.message}
          >
            <Input
              id="gate-login-email"
              type="email"
              autoComplete="email"
              placeholder="name@company.in"
              hasError={Boolean(loginForm.formState.errors.email)}
              {...loginForm.register('email', {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  const local = e.target.value.split('@')[0]?.replace(/[._-]+/g, ' ') ?? '';
                  if (local) {
                    const titled = local.replace(/\b\w/g, (c) => c.toUpperCase());
                    onPreviewChange({ name: titled });
                  }
                },
              })}
            />
          </Field>

          <Field
            label="Password"
            htmlFor="gate-login-password"
            required
            error={loginForm.formState.errors.password?.message}
          >
            <PasswordInput
              id="gate-login-password"
              autoComplete="current-password"
              placeholder="Enter your password"
              hasError={Boolean(loginForm.formState.errors.password)}
              {...loginForm.register('password')}
            />
          </Field>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <Link
              to="/forgot-password"
              className="font-semibold text-peacock-text underline underline-offset-2"
            >
              Forgot password?
            </Link>
            <Link
              to="/verify-email"
              className="font-medium text-ink-muted hover:text-ink"
            >
              Verify email token
            </Link>
          </div>

          <Button
            type="submit"
            variant={selectedRole === 'admin' ? 'highlight' : 'primary'}
            className="w-full"
            loading={submitting}
          >
            Swipe card &amp; sign in
          </Button>
        </form>
      ) : selectedRole === 'admin' ? (
        /* ADMIN — NO PUBLIC REGISTRATION */
        <div className="space-y-4 py-1">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] border-border-strong bg-marigold text-marigold-on shadow-paper-xs">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold">No public Admin registration</h3>
              <p className="mt-1 text-sm text-ink-muted">
                The first Admin account is created only by running the server seed script on the
                host environment, and mandatory two-factor authentication is enforced on first
                sign-in.
              </p>
            </div>
          </div>
          <div className="tabular-mono rounded-[4px] border-[1.5px] border-border-strong bg-surface-sunk px-3 py-2 text-xs text-ink">
            npm run seed -w @office-pulse/server
          </div>
          <Button variant="primary" size="sm" onClick={() => onModeChange('signin')}>
            Switch to Admin sign in
          </Button>
        </div>
      ) : selectedRole === 'hr' ? (
        /* HR JOIN REQUEST (ADMIN APPROVAL ONLY) */
        <form
          onSubmit={hrForm.handleSubmit((vals) => void submitHrRequest(vals))}
          className="space-y-3.5"
          noValidate
        >
          <InlineBanner tone="warning" title="Admin approval required">
            HR account requests can ONLY be approved by an Admin after email verification.
          </InlineBanner>
          {formError ? <InlineBanner tone="error">{formError}</InlineBanner> : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label="Full name"
              htmlFor="hr-name"
              required
              error={hrForm.formState.errors.name?.message}
            >
              <Input
                id="hr-name"
                placeholder="Priya Sharma"
                hasError={Boolean(hrForm.formState.errors.name)}
                {...hrForm.register('name', {
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    onPreviewChange({ name: e.target.value }),
                })}
              />
            </Field>
            <Field label="Department" htmlFor="hr-dept">
              <Input
                id="hr-dept"
                {...hrForm.register('department', {
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    onPreviewChange({ department: e.target.value }),
                })}
              />
            </Field>
          </div>

          <Field
            label="Work email"
            htmlFor="hr-email"
            required
            error={hrForm.formState.errors.email?.message}
          >
            <Input
              id="hr-email"
              type="email"
              placeholder="priya@company.in"
              hasError={Boolean(hrForm.formState.errors.email)}
              {...hrForm.register('email')}
            />
          </Field>

          <Field
            label="Password"
            htmlFor="hr-password"
            required
            hint="10+ chars, upper, lower, and number."
            error={hrForm.formState.errors.password?.message}
          >
            <PasswordInput
              id="hr-password"
              autoComplete="new-password"
              hasError={Boolean(hrForm.formState.errors.password)}
              {...hrForm.register('password')}
            />
          </Field>

          <Field label="Note for Admin" htmlFor="hr-reason">
            <Textarea
              id="hr-reason"
              rows={2}
              placeholder="Joining People Operations team..."
              {...hrForm.register('reason')}
            />
          </Field>

          <BadgePhotoPicker
            photoUrl={photoUrl}
            fileInputRef={fileInputRef}
            onPick={handlePhotoPick}
            onClear={() => onPreviewChange({ photoUrl: null })}
          />

          <Button type="submit" variant="primary" className="w-full" loading={submitting}>
            Submit HR request
          </Button>
        </form>
      ) : (
        /* EMPLOYEE JOIN (INVITE CODE OR HR APPROVAL REQUEST) */
        <form
          onSubmit={empForm.handleSubmit((vals) => void submitEmployeeJoin(vals))}
          className="space-y-3.5"
          noValidate
        >
          <div
            className="grid grid-cols-2 gap-1.5"
            role="group"
            aria-label="Employee join method"
          >
            <button
              type="button"
              onClick={() => setEmpJoinMethod('invite')}
              aria-pressed={empJoinMethod === 'invite'}
              className={`inline-flex items-center justify-center gap-1.5 rounded-[4px] border-[1.5px] border-border-strong px-2.5 py-2 text-xs font-semibold ${
                empJoinMethod === 'invite'
                  ? 'bg-leaf text-leaf-on'
                  : 'bg-surface-sunk text-ink hover:bg-surface-hover'
              }`}
            >
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              <span>With invite code</span>
            </button>
            <button
              type="button"
              onClick={() => setEmpJoinMethod('request')}
              aria-pressed={empJoinMethod === 'request'}
              className={`inline-flex items-center justify-center gap-1.5 rounded-[4px] border-[1.5px] border-border-strong px-2.5 py-2 text-xs font-semibold ${
                empJoinMethod === 'request'
                  ? 'bg-leaf text-leaf-on'
                  : 'bg-surface-sunk text-ink hover:bg-surface-hover'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Request HR approval</span>
            </button>
          </div>

          {formError ? <InlineBanner tone="error">{formError}</InlineBanner> : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label="Full name"
              htmlFor="emp-name"
              required
              error={empForm.formState.errors.name?.message}
            >
              <Input
                id="emp-name"
                placeholder="Arjun Rao"
                hasError={Boolean(empForm.formState.errors.name)}
                {...empForm.register('name', {
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    onPreviewChange({ name: e.target.value }),
                })}
              />
            </Field>
            <Field label="Department" htmlFor="emp-dept">
              <Input
                id="emp-dept"
                placeholder="Engineering"
                {...empForm.register('department', {
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    onPreviewChange({ department: e.target.value }),
                })}
              />
            </Field>
          </div>

          {empJoinMethod === 'invite' ? (
            <Field
              label="Invite code"
              htmlFor="emp-invite"
              hint="Format: OP-XXXX-XXXX-XXXX"
              error={empForm.formState.errors.inviteCode?.message}
            >
              <Input
                id="emp-invite"
                className="tabular-mono uppercase"
                placeholder="OP-12AB-34CD-56EF"
                hasError={Boolean(empForm.formState.errors.inviteCode)}
                {...empForm.register('inviteCode')}
              />
            </Field>
          ) : null}

          <Field
            label="Work email"
            htmlFor="emp-email"
            required
            error={empForm.formState.errors.email?.message}
          >
            <Input
              id="emp-email"
              type="email"
              placeholder="arjun@company.in"
              hasError={Boolean(empForm.formState.errors.email)}
              {...empForm.register('email')}
            />
          </Field>

          <Field
            label="Password"
            htmlFor="emp-password"
            required
            hint="10+ chars, upper, lower, and number."
            error={empForm.formState.errors.password?.message}
          >
            <PasswordInput
              id="emp-password"
              autoComplete="new-password"
              hasError={Boolean(empForm.formState.errors.password)}
              {...empForm.register('password')}
            />
          </Field>

          <BadgePhotoPicker
            photoUrl={photoUrl}
            fileInputRef={fileInputRef}
            onPick={handlePhotoPick}
            onClear={() => onPreviewChange({ photoUrl: null })}
          />

          <Button type="submit" variant="leaf" className="w-full" loading={submitting}>
            {empJoinMethod === 'invite' ? 'Claim pass with invite' : 'Request employee pass'}
          </Button>
        </form>
      )}
    </PaperCard>
  );
}

function BadgePhotoPicker({
  photoUrl,
  fileInputRef,
  onPick,
  onClear,
}: {
  photoUrl: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onPick: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border-[1.5px] border-dashed border-border-subtle bg-surface-sunk px-3 py-2">
      <div className="text-xs">
        <p className="font-semibold text-ink">Badge photo preview (optional)</p>
        <p className="text-ink-muted">Local preview only · PNG/JPG/WebP under 2 MB</p>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={onPick}
        />
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Camera className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => fileInputRef.current?.click()}
        >
          {photoUrl ? 'Change' : 'Upload'}
        </Button>
        {photoUrl ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label="Remove badge photo"
            onClick={onClear}
            leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Clear
          </Button>
        ) : null}
      </div>
    </div>
  );
}

