import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface PaperCardProps extends HTMLAttributes<HTMLDivElement> {
  shadow?: 'none' | 'xs' | 'sm' | 'md';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  header?: ReactNode;
  accent?: 'none' | 'peacock' | 'marigold' | 'brick' | 'leaf';
}

const SHADOW_MAP = {
  none: 'shadow-none',
  xs: 'shadow-paper-xs',
  sm: 'shadow-paper-sm',
  md: 'shadow-paper-md',
};

const PAD_MAP = {
  none: 'p-0',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6',
};

const ACCENT_TOP_MAP = {
  none: '',
  peacock: 'border-t-[5px] border-t-peacock',
  marigold: 'border-t-[5px] border-t-marigold',
  brick: 'border-t-[5px] border-t-brick',
  leaf: 'border-t-[5px] border-t-leaf',
};

export function PaperCard({
  className,
  shadow = 'sm',
  padding = 'md',
  header,
  accent = 'none',
  children,
  ...props
}: PaperCardProps) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface text-ink',
        SHADOW_MAP[shadow],
        ACCENT_TOP_MAP[accent],
        className,
      )}
      {...props}
    >
      {header ? (
        <div className="border-b-[1.5px] border-border-strong bg-surface-sunk px-4 py-2.5">
          {header}
        </div>
      ) : null}
      <div className={PAD_MAP[padding]}>{children}</div>
    </div>
  );
}
