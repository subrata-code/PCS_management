import { forwardRef, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  hasError?: boolean;
}

/**
 * Password field with a mechanical shutter reveal button and Caps Lock warning.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput({ className, hasError, onKeyDown, onKeyUp, onBlur, ...props }, ref) {
    const [revealed, setRevealed] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);

    const checkCapsLock = (event: KeyboardEvent<HTMLInputElement>) => {
      if (typeof event.getModifierState === 'function') {
        setCapsLockOn(event.getModifierState('CapsLock'));
      }
    };

    return (
      <div className="flex flex-col gap-1.5">
        <div className="relative flex items-center">
          <input
            ref={ref}
            type={revealed ? 'text' : 'password'}
            aria-invalid={hasError || undefined}
            onKeyDown={(e) => {
              checkCapsLock(e);
              onKeyDown?.(e);
            }}
            onKeyUp={(e) => {
              checkCapsLock(e);
              onKeyUp?.(e);
            }}
            onBlur={(e) => {
              setCapsLockOn(false);
              onBlur?.(e);
            }}
            className={cn(
              'h-10 w-full rounded-[4px] border-[1.5px] border-border-strong bg-surface pr-22 pl-3 text-sm text-ink placeholder:text-ink-muted/80',
              'disabled:cursor-not-allowed disabled:bg-surface-sunk disabled:opacity-65',
              hasError && 'border-brick focus-visible:outline-brick',
              !revealed && 'tabular-mono tracking-wider',
              className,
            )}
            {...props}
          />
          <button
            type="button"
            onClick={() => setRevealed((prev) => !prev)}
            aria-label={revealed ? 'Hide password' : 'Show password'}
            aria-pressed={revealed}
            className={cn(
              'absolute right-1.5 inline-flex h-7 items-center gap-1 rounded-[3px] border-[1.5px] border-border-strong px-2 text-xs font-semibold transition-colors',
              revealed
                ? 'bg-marigold text-marigold-on'
                : 'bg-surface-sunk text-ink hover:bg-surface-hover',
            )}
          >
            {revealed ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show</span>
              </>
            )}
          </button>
        </div>

        {capsLockOn ? (
          <p
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-marigold-text"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Caps Lock is on</span>
          </p>
        ) : null}
      </div>
    );
  },
);
