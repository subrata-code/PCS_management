import { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { CheckCircle2, GripHorizontal, RotateCw, User } from 'lucide-react';
import { ROLE_LABELS, type Role } from '@office-pulse/shared';
import { cn } from '@/lib/cn';
import { RubberStamp } from '@/components/ui';

export type GateMode = 'signin' | 'join';
export type ReaderState = 'ready' | 'reading' | 'granted' | 'rejected';

export interface LanyardIdCardProps {
  name: string;
  department: string;
  role: Role;
  mode: GateMode;
  photoUrl: string | null;
  readerState: ReaderState;
  shakeCount: number;
  reduceMotion: boolean;
  onFlip: () => void;
  onDropAtPoint?: (clientX: number, clientY: number) => void;
  className?: string;
}

const BAND_STYLES: Record<Role, { band: string; strap: string }> = {
  employee: { band: 'bg-leaf text-leaf-on', strap: 'bg-leaf' },
  hr: { band: 'bg-peacock text-peacock-on', strap: 'bg-peacock' },
  admin: { band: 'bg-marigold text-marigold-on', strap: 'bg-marigold' },
};

function deriveBadgeCode(name: string, role: Role): string {
  const prefix = role === 'admin' ? 'ADM' : role === 'hr' ? 'HR' : 'EMP';
  const clean = name.replace(/[^a-zA-Z]/g, '').toUpperCase();
  if (!clean) return `OP-${prefix}-01`;
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 900;
  }
  return `OP-${prefix}-${String(100 + hash)}`;
}

/**
 * Interactive hanging lanyard ID card:
 * - Swings gently with damped physics (< 600 ms settle)
 * - Tilts subtly with pointer coordinates
 * - Supports 3D flip between "Sign in" and "Join"
 * - Draggable onto any of the three gate doors
 * - Live preview of name, role, department, and photo
 * - Stamps "CHECKED IN" on success, shakes on failure
 */
export function LanyardIdCard({
  name,
  department,
  role,
  mode,
  photoUrl,
  readerState,
  shakeCount,
  reduceMotion,
  onFlip,
  onDropAtPoint,
  className,
}: LanyardIdCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springConfig = { stiffness: 260, damping: 24, mass: 0.6 };
  const tiltX = useSpring(useTransform(pointerY, [-0.5, 0.5], [7, -7]), springConfig);
  const tiltY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-9, 9]), springConfig);

  const styles = BAND_STYLES[role];
  const badgeCode = deriveBadgeCode(name, role);
  const isFlipped = mode === 'join';
  const stamped = readerState === 'granted';

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || isDragging || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(nx);
    pointerY.set(ny);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div
      className={cn(
        'relative flex flex-col items-center select-none',
        '[perspective:1100px]',
        className,
      )}
    >
      {/* Ceiling rail + lanyard strap */}
      <div className="flex flex-col items-center" aria-hidden="true">
        <div className="h-2.5 w-24 rounded-full border-[1.5px] border-border-strong bg-surface shadow-paper-xs" />
        <div className={cn('h-9 w-3.5 border-x-[1.5px] border-border-strong', styles.strap)} />
        <div className="h-3.5 w-6 rounded-t-[3px] border-[1.5px] border-border-strong bg-surface-sunk" />
      </div>

      {/* Swing / shake / drag wrapper */}
      <motion.div
        ref={cardRef}
        layoutId="active-id-badge"
        drag={!reduceMotion}
        dragSnapToOrigin
        dragElastic={0.22}
        onDragStart={() => setIsDragging(true)}
        onDragEnd={(_event, info) => {
          setIsDragging(false);
          if (onDropAtPoint) {
            onDropAtPoint(info.point.x, info.point.y);
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        initial={reduceMotion ? false : { rotate: -5, y: -8 }}
        animate={
          reduceMotion
            ? { rotate: 0, y: 0, x: 0 }
            : shakeCount > 0
              ? {
                  rotate: 0,
                  y: 0,
                  x: [0, -10, 9, -6, 4, 0],
                }
              : { rotate: 0, y: 0, x: 0 }
        }
        key={shakeCount}
        transition={
          shakeCount > 0
            ? { duration: 0.36, ease: 'easeOut' }
            : { type: 'spring', stiffness: 190, damping: 14, mass: 0.9 }
        }
        style={
          reduceMotion
            ? undefined
            : {
                rotateX: tiltX,
                rotateY: tiltY,
                transformStyle: 'preserve-3d',
              }
        }
        className={cn(
          'relative w-[276px] touch-none',
          !reduceMotion && (isDragging ? 'cursor-grabbing z-40' : 'cursor-grab z-20'),
        )}
      >
        {/* 3D Flip Container */}
        <motion.div
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { duration: 0.42, ease: [0.22, 1, 0.36, 1] }
          }
          style={{ transformStyle: 'preserve-3d' }}
          className="relative h-[346px] w-full"
        >
          {/* FRONT FACE — SIGN IN */}
          <div
            style={{ backfaceVisibility: 'hidden' }}
            className="absolute inset-0 flex flex-col overflow-hidden rounded-[10px] border-[1.5px] border-border-strong bg-surface shadow-paper-md"
          >
            {/* Lanyard slot */}
            <div className="flex items-center justify-between bg-surface-sunk px-3 pt-2 pb-1.5">
              <span className="tabular-mono inline-flex items-center gap-1 text-[10px] font-semibold text-ink-muted uppercase">
                <GripHorizontal className="h-3 w-3" aria-hidden="true" />
                Drag to door
              </span>
              <span
                aria-hidden="true"
                className="h-2.5 w-11 rounded-full border-[1.5px] border-border-strong bg-chalk"
              />
              <span className="tabular-mono text-[10px] font-semibold text-ink-muted uppercase">
                Sign in
              </span>
            </div>

            {/* Role color band */}
            <div
              className={cn(
                'flex items-center justify-between border-y-[1.5px] border-border-strong px-4 py-2',
                styles.band,
              )}
            >
              <span className="font-display text-xs font-bold tracking-wide uppercase">
                Office Pulse
              </span>
              <span className="tabular-mono rounded-[2px] border border-current px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                {ROLE_LABELS[role]}
              </span>
            </div>

            {/* Live preview body */}
            <div className="relative flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-4 text-center">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk shadow-paper-xs">
                {photoUrl ? (
                  <img src={photoUrl} alt={name || 'Badge preview'} className="h-full w-full object-cover" />
                ) : (
                  <User className="h-9 w-9 text-ink-muted" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 w-full">
                <p className="truncate font-display text-lg font-bold text-ink">
                  {name.trim() || 'Your Name'}
                </p>
                <p className="truncate text-xs font-medium text-ink-muted">
                  {department.trim() || `${ROLE_LABELS[role]} Gate Pass`}
                </p>
              </div>

              <div className="tabular-mono rounded-[3px] border-[1.5px] border-border-strong bg-surface-sunk px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                {badgeCode}
              </div>

              {/* Rubber Stamp overlay on success */}
              {stamped ? (
                <div className="absolute inset-0 flex items-center justify-center bg-surface/60">
                  <RubberStamp
                    label="Checked In"
                    sublabel="Gate cleared"
                    tone="leaf"
                    angle={-9}
                    animateIn={!reduceMotion}
                    icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  />
                </div>
              ) : null}
            </div>

            {/* Flip action footer */}
            <div className="flex items-center justify-between border-t-[1.5px] border-dashed border-border-strong bg-surface-sunk px-3.5 py-2">
              <span className="tabular-mono text-[10px] font-medium text-ink-muted">
                PASS · FRONT
              </span>
              <button
                type="button"
                onClick={onFlip}
                className="inline-flex items-center gap-1 rounded-[3px] border-[1.5px] border-border-strong bg-surface px-2 py-1 text-[11px] font-semibold text-ink hover:bg-marigold hover:text-marigold-on"
              >
                <RotateCw className="h-3 w-3" aria-hidden="true" />
                <span>Flip to Join</span>
              </button>
            </div>
          </div>

          {/* BACK FACE — JOIN / NEW PASS */}
          <div
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
            className="absolute inset-0 flex flex-col overflow-hidden rounded-[10px] border-[1.5px] border-border-strong bg-surface shadow-paper-md"
          >
            {/* Magnetic stripe bar */}
            <div className="h-7 w-full border-b-[1.5px] border-border-strong bg-ink" aria-hidden="true" />

            <div
              className={cn(
                'flex items-center justify-between border-b-[1.5px] border-border-strong px-4 py-2',
                styles.band,
              )}
            >
              <span className="font-display text-xs font-bold tracking-wide uppercase">
                New Visitor Pass
              </span>
              <span className="tabular-mono rounded-[2px] border border-current px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                {ROLE_LABELS[role]}
              </span>
            </div>

            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk shadow-paper-xs">
                {photoUrl ? (
                  <img src={photoUrl} alt={name || 'Badge preview'} className="h-full w-full object-cover" />
                ) : (
                  <User className="h-7 w-7 text-ink-muted" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 w-full">
                <p className="truncate font-display text-lg font-bold text-ink">
                  {name.trim() || 'New Member'}
                </p>
                <p className="truncate text-xs font-medium text-ink-muted">
                  {department.trim() || (role === 'hr' ? 'Human Resources' : 'Department')}
                </p>
              </div>

              <p className="max-w-[210px] text-[11px] leading-snug text-ink-muted">
                {role === 'admin'
                  ? 'Admin accounts are created strictly by the server seed script.'
                  : role === 'hr'
                    ? 'HR join requests require Admin approval after email verification.'
                    : 'Join with an invite code or submit a request for HR approval.'}
              </p>

              {/* Paper barcode */}
              <div
                aria-hidden="true"
                className="flex h-6 items-end gap-[2px] pt-1"
              >
                {[3, 1, 2, 1, 3, 2, 1, 2, 1, 3, 1, 2, 2, 1, 3, 1, 2].map((w, i) => (
                  <span
                    key={i}
                    style={{ width: `${w * 2}px` }}
                    className="h-full bg-ink"
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between border-t-[1.5px] border-dashed border-border-strong bg-surface-sunk px-3.5 py-2">
              <span className="tabular-mono text-[10px] font-medium text-ink-muted">
                PASS · BACK
              </span>
              <button
                type="button"
                onClick={onFlip}
                className="inline-flex items-center gap-1 rounded-[3px] border-[1.5px] border-border-strong bg-surface px-2 py-1 text-[11px] font-semibold text-ink hover:bg-marigold hover:text-marigold-on"
              >
                <RotateCw className="h-3 w-3" aria-hidden="true" />
                <span>Flip to Sign in</span>
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

