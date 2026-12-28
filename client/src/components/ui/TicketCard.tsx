import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TicketCardProps {
  title: string;
  value: string | number;
  unit?: string;
  code?: string;
  accent?: 'peacock' | 'marigold' | 'leaf' | 'brick';
  footer?: ReactNode;
  className?: string;
}

const ACCENT_MAP = {
  peacock: 'bg-peacock text-peacock-on',
  marigold: 'bg-marigold text-marigold-on',
  leaf: 'bg-leaf text-leaf-on',
  brick: 'bg-brick text-brick-on',
};

/**
 * Perforated paper ticket card with side notches (used for leave balances, tokens, stubs).
 */
export function TicketCard({
  title,
  value,
  unit,
  code,
  accent = 'peacock',
  footer,
  className,
}: TicketCardProps) {
  return (
    <article
      className={cn(
        'ticket-notch-left ticket-notch-right overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface shadow-paper-sm',
        className,
      )}
    >
      <div className={cn('flex items-center justify-between gap-2 px-4 py-2', ACCENT_MAP[accent])}>
        <span className="text-xs font-semibold tracking-wider uppercase">{title}</span>
        {code ? <span className="tabular-mono text-[11px] font-medium opacity-90">{code}</span> : null}
      </div>
      <div className="px-4 py-3.5">
        <div className="flex items-baseline gap-1.5">
          <span className="tabular-mono text-2xl font-semibold text-ink">{value}</span>
          {unit ? <span className="text-xs font-medium text-ink-muted">{unit}</span> : null}
        </div>
      </div>
      {footer ? (
        <div className="border-t-[1.5px] border-dashed border-border-strong bg-surface-sunk px-4 py-2 text-xs text-ink-muted">
          {footer}
        </div>
      ) : null}
    </article>
  );
}
