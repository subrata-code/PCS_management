import { User } from 'lucide-react';
import { ROLE_LABELS, type Role } from '@office-pulse/shared';
import { cn } from '@/lib/cn';

export interface IdCardFrameProps {
  name: string;
  employeeCode: string;
  department: string;
  role: Role;
  companyName?: string;
  photoUrl?: string;
  footer?: React.ReactNode;
  className?: string;
}

const BAND_CLASS: Record<Role, string> = {
  admin: 'bg-marigold text-marigold-on',
  hr: 'bg-peacock text-peacock-on',
  employee: 'bg-leaf text-leaf-on',
};

/**
 * Reusable paper ID card frame — foundation for The Front Gate (Phase 3)
 * and the dashboard header badge.
 */
export function IdCardFrame({
  name,
  employeeCode,
  department,
  role,
  companyName = 'Office Pulse',
  photoUrl,
  footer,
  className,
}: IdCardFrameProps) {
  return (
    <div
      className={cn(
        'relative flex w-full max-w-[280px] flex-col overflow-hidden rounded-[10px] border-[1.5px] border-border-strong bg-surface shadow-paper-md',
        className,
      )}
    >
      {/* Lanyard slot */}
      <div className="flex justify-center bg-surface-sunk pt-2.5 pb-1.5">
        <span
          aria-hidden="true"
          className="h-2.5 w-12 rounded-full border-[1.5px] border-border-strong bg-chalk"
        />
      </div>

      {/* Role color band */}
      <div
        className={cn(
          'flex items-center justify-between border-y-[1.5px] border-border-strong px-4 py-2',
          BAND_CLASS[role],
        )}
      >
        <span className="font-display text-xs font-bold tracking-wide uppercase">
          {companyName}
        </span>
        <span className="tabular-mono rounded-[2px] border border-current px-1.5 py-0.5 text-[10px] font-semibold uppercase">
          {ROLE_LABELS[role]}
        </span>
      </div>

      {/* Card body */}
      <div className="flex flex-col items-center gap-3 px-4 py-5 text-center">
        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk">
          {photoUrl ? (
            <img src={photoUrl} alt={name} className="h-full w-full object-cover" />
          ) : (
            <User className="h-9 w-9 text-ink-muted" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0">
          <p className="truncate font-display text-lg font-bold text-ink">{name || 'Your Name'}</p>
          <p className="truncate text-xs font-medium text-ink-muted">
            {department || 'Department'}
          </p>
        </div>

        <div className="tabular-mono rounded-[3px] border-[1.5px] border-border-strong bg-surface-sunk px-2.5 py-1 text-xs font-semibold text-ink">
          {employeeCode || 'OP-0000'}
        </div>
      </div>

      {footer ? (
        <div className="border-t-[1.5px] border-dashed border-border-strong bg-surface-sunk px-4 py-2.5 text-center">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
