import { motion } from 'motion/react';
import {
  CheckCircle2,
  DoorClosed,
  DoorOpen,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import type { Role } from '@office-pulse/shared';
import { cn } from '@/lib/cn';
import type { ReaderState } from './LanyardIdCard';

export interface DoorSpec {
  role: Role;
  title: string;
  subtitle: string;
  plateClass: string;
  activeRingClass: string;
  icon: React.ReactNode;
}

const DOORS: DoorSpec[] = [
  {
    role: 'employee',
    title: 'Employee',
    subtitle: 'My Desk & leave pass',
    plateClass: 'bg-leaf text-leaf-on',
    activeRingClass: 'ring-2 ring-leaf ring-offset-2 ring-offset-chalk',
    icon: <Users className="h-4 w-4" aria-hidden="true" />,
  },
  {
    role: 'hr',
    title: 'HR',
    subtitle: 'People Desk & hiring',
    plateClass: 'bg-peacock text-peacock-on',
    activeRingClass: 'ring-2 ring-peacock ring-offset-2 ring-offset-chalk',
    icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
  },
  {
    role: 'admin',
    title: 'Admin',
    subtitle: 'Control Room & audit',
    plateClass: 'bg-marigold text-marigold-on',
    activeRingClass: 'ring-2 ring-marigold ring-offset-2 ring-offset-chalk',
    icon: <ShieldAlert className="h-4 w-4" aria-hidden="true" />,
  },
];

function ReaderStatusBadge({ state }: { state: ReaderState }) {
  if (state === 'granted') {
    return (
      <span className="tabular-mono inline-flex items-center gap-1 rounded-[3px] border-[1.5px] border-leaf bg-leaf-soft px-2 py-0.5 text-[10px] font-bold text-leaf-text uppercase">
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Cleared</span>
      </span>
    );
  }
  if (state === 'rejected') {
    return (
      <span className="tabular-mono inline-flex items-center gap-1 rounded-[3px] border-[1.5px] border-brick bg-brick-soft px-2 py-0.5 text-[10px] font-bold text-brick-text uppercase animate-pulse">
        <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Denied</span>
      </span>
    );
  }
  if (state === 'reading') {
    return (
      <span className="tabular-mono inline-flex items-center gap-1 rounded-[3px] border-[1.5px] border-border-strong bg-marigold px-2 py-0.5 text-[10px] font-bold text-marigold-on uppercase">
        <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Swiping</span>
      </span>
    );
  }
  return (
    <span className="tabular-mono inline-flex items-center gap-1 rounded-[3px] border-[1.5px] border-border-subtle bg-surface-sunk px-2 py-0.5 text-[10px] font-semibold text-ink-muted uppercase">
      <DoorClosed className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>Ready</span>
    </span>
  );
}

export interface GateDoorsProps {
  selectedRole: Role | null;
  activeReaderState: ReaderState;
  reduceMotion: boolean;
  onSelectDoor: (role: Role) => void;
  registerDoorRef?: (role: Role, node: HTMLButtonElement | null) => void;
  className?: string;
}

/**
 * Three tactile paper gate doors: Employee, HR, and Admin.
 * Supports click, Enter/Space keyboard activation, and drag-and-drop card swiping.
 * Note: door choice is strictly visual — the real role always comes from the database.
 */
export function GateDoors({
  selectedRole,
  activeReaderState,
  reduceMotion,
  onSelectDoor,
  registerDoorRef,
  className,
}: GateDoorsProps) {
  return (
    <div
      role="group"
      aria-label="Choose a gate door"
      className={cn('grid grid-cols-1 gap-3 sm:grid-cols-3', className)}
    >
      {DOORS.map((door) => {
        const isOpen = selectedRole === door.role;
        const doorReaderState: ReaderState = isOpen ? activeReaderState : 'ready';

        return (
          <button
            key={door.role}
            ref={(el) => registerDoorRef?.(door.role, el)}
            type="button"
            data-gate-door={door.role}
            aria-pressed={isOpen}
            onClick={() => onSelectDoor(door.role)}
            className={cn(
              'group relative flex flex-col overflow-hidden rounded-[8px] border-[1.5px] border-border-strong bg-surface text-left shadow-paper-sm transition-[transform,box-shadow] duration-150',
              'hover:-translate-y-0.5 hover:shadow-paper-md active:translate-y-0',
              isOpen && door.activeRingClass,
            )}
          >
            {/* Door frame header */}
            <div
              className={cn(
                'flex items-center justify-between gap-2 border-b-[1.5px] border-border-strong px-3 py-2',
                door.plateClass,
              )}
            >
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold">
                {door.icon}
                <span>{door.title}</span>
              </span>
              {isOpen ? (
                <DoorOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <DoorClosed className="h-4 w-4 shrink-0 opacity-85" aria-hidden="true" />
              )}
            </div>

            {/* Reader strip + hinged door interior */}
            <div className="relative flex flex-1 flex-col gap-3 bg-surface-sunk p-3">
              <div className="flex items-center justify-between gap-2">
                <ReaderStatusBadge state={doorReaderState} />
                <span className="tabular-mono text-[10px] text-ink-muted uppercase">
                  {isOpen ? 'Open' : 'Tap / Drop'}
                </span>
              </div>

              {/* Door leaf swings slightly left/open when selected */}
              <div className="relative h-14 overflow-hidden rounded-[4px] border-[1.5px] border-border-strong bg-chalk">
                <div className="absolute inset-0 flex items-center justify-center px-2 text-center">
                  <span className="tabular-mono text-[11px] font-semibold text-peacock-text">
                    {isOpen ? 'Reader active' : door.subtitle}
                  </span>
                </div>
                <motion.div
                  aria-hidden="true"
                  initial={false}
                  animate={{
                    x: isOpen ? '-82%' : '0%',
                  }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
                  }
                  className="absolute inset-0 flex items-center justify-between border-r-[1.5px] border-border-strong bg-surface px-3"
                >
                  <span className="text-xs font-medium text-ink-muted">{door.subtitle}</span>
                  <span className="h-3.5 w-1.5 rounded-full border border-border-strong bg-marigold" />
                </motion.div>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

