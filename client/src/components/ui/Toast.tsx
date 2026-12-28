import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastInput {
  tone?: ToastTone;
  title: string;
  description?: string;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: number;
  tone: ToastTone;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => void;
  dismissToast: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_ACCENT: Record<ToastTone, { bar: string; icon: React.ReactNode }> = {
  info: {
    bar: 'bg-peacock text-peacock-on',
    icon: <Info className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  success: {
    bar: 'bg-leaf text-leaf-on',
    icon: <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  warning: {
    bar: 'bg-marigold text-marigold-on',
    icon: <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  error: {
    bar: 'bg-brick text-brick-on',
    icon: <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idCounter = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ tone = 'info', title, description, durationMs = 4000 }: ToastInput) => {
      const id = idCounter.current++;
      setToasts((current) => [...current.slice(-3), { id, tone, title, description }]);
      if (durationMs > 0) {
        window.setTimeout(() => dismissToast(id), durationMs);
      }
    },
    [dismissToast],
  );

  const value = useMemo(() => ({ pushToast, dismissToast }), [pushToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed right-3 bottom-3 z-50 flex w-[calc(100vw-24px)] max-w-sm flex-col gap-2 sm:right-5 sm:bottom-5"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const accent = TOAST_ACCENT[toast.tone];
            return (
              <motion.div
                key={toast.id}
                role={toast.tone === 'error' ? 'alert' : 'status'}
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto flex overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface shadow-paper-md"
              >
                <div className={cn('flex w-9 shrink-0 items-center justify-center', accent.bar)}>
                  {accent.icon}
                </div>
                <div className="min-w-0 flex-1 px-3 py-2.5">
                  <p className="text-sm font-semibold text-ink">{toast.title}</p>
                  {toast.description ? (
                    <p className="mt-0.5 text-xs text-ink-muted">{toast.description}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="flex items-start p-2 text-ink-muted hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
