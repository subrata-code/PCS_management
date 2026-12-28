import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Info, XCircle } from 'lucide-react';
import type { StatusTone } from '@office-pulse/shared';
import { cn } from '@/lib/cn';

export interface StatusPillProps {
  tone?: StatusTone;
  label: string;
  icon?: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-surface-sunk text-ink border-border-strong',
  primary: 'bg-peacock-soft text-peacock-text border-peacock-text',
  highlight: 'bg-marigold text-marigold-on border-border-strong',
  success: 'bg-leaf-soft text-leaf-text border-leaf-text',
  danger: 'bg-brick-soft text-brick-text border-brick-text',
};

const DEFAULT_ICONS: Record<StatusTone, ReactNode> = {
  neutral: <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  primary: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  highlight: <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  success: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  danger: <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
};

/**
 * Status badge that always renders an icon paired with text (never colour alone).
 */
export function StatusPill({ tone = 'neutral', label, icon, className }: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] border-[1.5px] px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {icon ?? DEFAULT_ICONS[tone]}
      <span>{label}</span>
    </span>
  );
}
