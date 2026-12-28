import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/cn';

export type StampTone = 'leaf' | 'brick' | 'peacock' | 'marigold' | 'ink';

export interface RubberStampProps {
  label: string;
  sublabel?: string;
  tone?: StampTone;
  angle?: number;
  animateIn?: boolean;
  className?: string;
  icon?: ReactNode;
}

const TONE_MAP: Record<StampTone, string> = {
  leaf: 'border-leaf-text text-leaf-text bg-leaf-soft/70',
  brick: 'border-brick-text text-brick-text bg-brick-soft/70',
  peacock: 'border-peacock-text text-peacock-text bg-peacock-soft/70',
  marigold: 'border-border-strong text-marigold-on bg-marigold',
  ink: 'border-border-strong text-ink bg-surface-sunk',
};

/**
 * Tactile inked rubber-stamp badge (e.g., CHECKED IN, APPROVED, DRAFT, LOCKED).
 */
export function RubberStamp({
  label,
  sublabel,
  tone = 'leaf',
  angle = -4,
  animateIn = false,
  className,
  icon,
}: RubberStampProps) {
  const base = (
    <span
      style={{ transform: `rotate(${angle}deg)` }}
      className={cn(
        'tabular-mono inline-flex flex-col items-center justify-center rounded-[4px] border-2 px-3 py-1 font-semibold tracking-[0.12em] uppercase select-none',
        'outline-1 outline-offset-[-4px] outline-current',
        TONE_MAP[tone],
        className,
      )}
    >
      <span className="inline-flex items-center gap-1.5 text-xs leading-tight">
        {icon}
        <span>{label}</span>
      </span>
      {sublabel ? (
        <span className="mt-0.5 text-[10px] leading-none font-medium tracking-[0.08em] opacity-90">
          {sublabel}
        </span>
      ) : null}
    </span>
  );

  if (!animateIn) {
    return base;
  }

  return (
    <motion.span
      className="inline-flex"
      initial={{ scale: 1.55, opacity: 0, rotate: angle - 10 }}
      animate={{ scale: 1, opacity: 1, rotate: angle }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      <span
        className={cn(
          'tabular-mono inline-flex flex-col items-center justify-center rounded-[4px] border-2 px-3 py-1 font-semibold tracking-[0.12em] uppercase select-none',
          'outline-1 outline-offset-[-4px] outline-current',
          TONE_MAP[tone],
          className,
        )}
      >
        <span className="inline-flex items-center gap-1.5 text-xs leading-tight">
          {icon}
          <span>{label}</span>
        </span>
        {sublabel ? (
          <span className="mt-0.5 text-[10px] leading-none font-medium tracking-[0.08em] opacity-90">
            {sublabel}
          </span>
        ) : null}
      </span>
    </motion.span>
  );
}
