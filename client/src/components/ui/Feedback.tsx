import type { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  Info,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-[4px] border border-border-subtle bg-surface-sunk',
        className,
      )}
    />
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[6px] border-[1.5px] border-dashed border-border-strong bg-surface-sunk/60 px-5 py-8 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[6px] border-[1.5px] border-border-strong bg-surface text-ink-muted shadow-paper-xs">
        {icon ?? <FolderOpen className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="font-display text-base font-bold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Could not load data',
  message,
  onRetry,
  retryLabel = 'Try again',
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-[6px] border-[1.5px] border-brick bg-brick-soft px-5 py-8 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[6px] border-[1.5px] border-brick bg-surface text-brick-text shadow-paper-xs">
        <XCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-bold text-brick-text">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-ink">{message}</p>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          className="mt-4"
        >
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export type BannerTone = 'info' | 'success' | 'warning' | 'error';

export interface InlineBannerProps {
  tone: BannerTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const BANNER_STYLES: Record<BannerTone, { box: string; icon: ReactNode }> = {
  info: {
    box: 'border-peacock-text bg-peacock-soft text-ink',
    icon: <Info className="h-4 w-4 shrink-0 text-peacock-text" aria-hidden="true" />,
  },
  success: {
    box: 'border-leaf-text bg-leaf-soft text-ink',
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-leaf-text" aria-hidden="true" />,
  },
  warning: {
    box: 'border-border-strong bg-marigold-soft text-ink',
    icon: <AlertTriangle className="h-4 w-4 shrink-0 text-marigold-text" aria-hidden="true" />,
  },
  error: {
    box: 'border-brick bg-brick-soft text-ink',
    icon: <XCircle className="h-4 w-4 shrink-0 text-brick-text" aria-hidden="true" />,
  },
};

export function InlineBanner({ tone, title, children, className }: InlineBannerProps) {
  const style = BANNER_STYLES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-[4px] border-[1.5px] px-3.5 py-2.5 text-sm',
        style.box,
        className,
      )}
    >
      <span className="mt-0.5">{style.icon}</span>
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold text-ink">{title}</p> : null}
        <div className={cn(title && 'mt-0.5 text-xs sm:text-sm')}>{children}</div>
      </div>
    </div>
  );
}
