import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { FastForward, Layers, Play } from 'lucide-react';
import { getGreetingIst, type AuthSessionResponse, type Role } from '@office-pulse/shared';
import { useAuth } from '@/lib/auth';
import { ClockBadge, ThemeToggle, useToast } from '@/components/ui';
import { GateAuthForm, type LivePreviewPatch } from './GateAuthForm';
import { GateDoors } from './GateDoors';
import { LanyardIdCard, type GateMode, type ReaderState } from './LanyardIdCard';
import { useIsCompactViewport, useReducedMotionPref, useSkipAnimation } from './useGatePrefs';

const ROLE_OPTIONS: Array<{ role: Role; label: string; activeClass: string }> = [
  { role: 'employee', label: 'Employee', activeClass: 'bg-leaf text-leaf-on' },
  { role: 'hr', label: 'HR', activeClass: 'bg-peacock text-peacock-on' },
  { role: 'admin', label: 'Admin', activeClass: 'bg-marigold text-marigold-on' },
];

export function FrontGatePage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { pushToast } = useToast();

  const [skipAnim, setSkipAnim] = useSkipAnimation();
  const isCompact = useIsCompactViewport(767);
  const systemReduced = useReducedMotionPref();
  const reduceMotion = skipAnim || systemReduced;

  // On compact screens (<768px) or when "Skip animation" is enabled, open the form immediately.
  const [selectedRole, setSelectedRole] = useState<Role | null>(() =>
    isCompact || skipAnim ? 'employee' : null,
  );
  const [cardRole, setCardRole] = useState<Role>('employee');
  const [mode, setMode] = useState<GateMode>('signin');
  const [readerState, setReaderState] = useState<ReaderState>('ready');
  const [shakeCount, setShakeCount] = useState(0);

  const [previewName, setPreviewName] = useState('');
  const [previewDept, setPreviewDept] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const prevPhotoRef = useRef<string | null>(null);
  const doorRefs = useRef<Record<Role, HTMLButtonElement | null>>({
    employee: null,
    hr: null,
    admin: null,
  });

  useEffect(() => {
    if ((isCompact || skipAnim) && !selectedRole) {
      setSelectedRole('employee');
    }
  }, [isCompact, skipAnim, selectedRole]);

  useEffect(() => {
    // Revoke previous object URL to avoid memory leaks.
    if (prevPhotoRef.current && prevPhotoRef.current !== previewPhoto) {
      URL.revokeObjectURL(prevPhotoRef.current);
    }
    prevPhotoRef.current = previewPhoto;
  }, [previewPhoto]);

  useEffect(() => {
    return () => {
      if (prevPhotoRef.current) {
        URL.revokeObjectURL(prevPhotoRef.current);
      }
    };
  }, []);

  const handleSelectDoor = (role: Role) => {
    setCardRole(role);
    setSelectedRole(role);
    setReaderState('ready');
  };

  const handleCardDrop = (clientX: number, clientY: number) => {
    for (const role of ['employee', 'hr', 'admin'] as const) {
      const node = doorRefs.current[role];
      if (!node) continue;
      const rect = node.getBoundingClientRect();
      const inside =
        clientX >= rect.left - 16 &&
        clientX <= rect.right + 16 &&
        clientY >= rect.top - 16 &&
        clientY <= rect.bottom + 16;
      if (inside) {
        handleSelectDoor(role);
        return;
      }
    }
  };

  const handlePreviewChange = (patch: LivePreviewPatch) => {
    if (patch.name !== undefined) setPreviewName(patch.name);
    if (patch.department !== undefined) setPreviewDept(patch.department);
    if (patch.photoUrl !== undefined) setPreviewPhoto(patch.photoUrl);
  };

  const handleAuthenticated = (session: AuthSessionResponse) => {
    setSession(session.user, session.accessToken);
    pushToast({
      tone: 'success',
      title: 'CHECKED IN',
      description: `Welcome, ${session.user.name}.`,
    });

    const delayMs = reduceMotion ? 0 : 420;
    window.setTimeout(() => {
      navigate('/workspace', { replace: true });
    }, delayMs);
  };

  const showPlainCompact = isCompact || skipAnim;

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#gate-main" className="skip-link">
        Skip to sign in form
      </a>

      {/* Compact Front Gate Header */}
      <header className="border-b-[1.5px] border-border-strong bg-peacock text-peacock-on">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border-[1.5px] border-border-strong bg-marigold text-marigold-on shadow-paper-xs">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-sm leading-tight font-bold sm:text-base">
                Office Pulse
              </h1>
              <p className="tabular-mono text-[10px] opacity-85">
                The Front Gate · {getGreetingIst(new Date())}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ClockBadge className="text-ink" />
            <button
              type="button"
              onClick={() => setSkipAnim(!skipAnim)}
              aria-pressed={skipAnim}
              className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border-[1.5px] border-border-strong bg-surface px-2.5 text-xs font-semibold text-ink shadow-paper-xs hover:bg-marigold hover:text-marigold-on"
            >
              {skipAnim ? (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Play scene</span>
                </>
              ) : (
                <>
                  <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Skip animation</span>
                </>
              )}
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main
        id="gate-main"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-6 px-4 py-6 sm:px-6 sm:py-8"
      >
        {showPlainCompact ? (
          /* Mobile-first plain form (<768px) or Skip animation mode */
          <div className="mx-auto flex w-full max-w-md flex-col gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-ink">
                {getGreetingIst(new Date())}. Check in.
              </h2>
              <p className="text-xs text-ink-muted">
                Choose a door below. Your real role always comes from your account record.
              </p>
            </div>

            <div
              role="group"
              aria-label="Select gate door"
              className="grid grid-cols-3 gap-2"
            >
              {ROLE_OPTIONS.map((opt) => {
                const active = (selectedRole ?? 'employee') === opt.role;
                return (
                  <button
                    key={opt.role}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectDoor(opt.role)}
                    className={`rounded-[4px] border-[1.5px] border-border-strong py-2 text-xs font-bold shadow-paper-xs transition-colors ${
                      active ? opt.activeClass : 'bg-surface text-ink hover:bg-surface-hover'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <GateAuthForm
              selectedRole={selectedRole ?? 'employee'}
              mode={mode}
              readerState={readerState}
              photoUrl={previewPhoto}
              onModeChange={(next) => {
                setMode(next);
                setReaderState('ready');
              }}
              onPreviewChange={handlePreviewChange}
              onReaderStateChange={setReaderState}
              onAuthFailure={() => setShakeCount((c) => c + 1)}
              onAuthenticated={handleAuthenticated}
            />
          </div>
        ) : (
          /* Desktop Interactive Front Gate Scene */
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Hanging ID Card + Three Doors */}
            <section
              aria-label="Interactive security gate"
              className={
                selectedRole
                  ? 'flex flex-col items-center gap-6 lg:col-span-6'
                  : 'flex flex-col items-center gap-6 lg:col-span-12'
              }
            >
              <div className="text-center">
                <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                  {getGreetingIst(new Date())}. Swipe your pass at a door.
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Drag your badge onto a door — or click/press Enter on Employee, HR, or Admin.
                </p>
              </div>

              <LanyardIdCard
                name={previewName}
                department={previewDept}
                role={selectedRole ?? cardRole}
                mode={mode}
                photoUrl={previewPhoto}
                readerState={readerState}
                shakeCount={shakeCount}
                reduceMotion={reduceMotion}
                onFlip={() => {
                  setMode((m) => (m === 'signin' ? 'join' : 'signin'));
                  setReaderState('ready');
                }}
                onDropAtPoint={handleCardDrop}
              />

              <div className="w-full max-w-2xl space-y-2">
                <GateDoors
                  selectedRole={selectedRole}
                  activeReaderState={readerState}
                  reduceMotion={reduceMotion}
                  onSelectDoor={handleSelectDoor}
                  registerDoorRef={(role, node) => {
                    doorRefs.current[role] = node;
                  }}
                />
                <p className="text-center text-xs text-ink-muted">
                  Door selection is purely visual — real permissions always come from the server.
                </p>
              </div>
            </section>

            {/* Sliding Form Panel (opens when a door is chosen) */}
            <AnimatePresence>
              {selectedRole ? (
                <motion.section
                  key="gate-form-panel"
                  initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: 8 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="lg:col-span-6 lg:pt-8"
                  aria-label={`${selectedRole} authentication form`}
                >
                  <div className="mx-auto w-full max-w-lg">
                    <GateAuthForm
                      selectedRole={selectedRole}
                      mode={mode}
                      readerState={readerState}
                      photoUrl={previewPhoto}
                      onModeChange={(next) => {
                        setMode(next);
                        setReaderState('ready');
                      }}
                      onPreviewChange={handlePreviewChange}
                      onReaderStateChange={setReaderState}
                      onAuthFailure={() => setShakeCount((c) => c + 1)}
                      onAuthenticated={handleAuthenticated}
                    />
                  </div>
                </motion.section>
              ) : null}
            </AnimatePresence>
          </div>
        )}
      </main>

      <footer className="border-t-[1.5px] border-border-strong bg-surface-sunk">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-ink-muted sm:px-6">
          <span>Office Pulse · Paper Security Gate</span>
          <Link to="/design-system" className="font-semibold text-peacock-text hover:underline">
            Design System Specimen
          </Link>
        </div>
      </footer>
    </div>
  );
}

