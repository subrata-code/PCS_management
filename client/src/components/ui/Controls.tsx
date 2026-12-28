import { useEffect, useState } from 'react';
import { Clock, Moon, Sun } from 'lucide-react';
import { formatDateIst, formatTimeIst } from '@office-pulse/shared';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/cn';

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      aria-pressed={isDark}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-[4px] border-[1.5px] border-border-strong bg-surface px-3 text-xs font-semibold text-ink shadow-paper-xs transition-colors hover:bg-marigold hover:text-marigold-on',
        className,
      )}
    >
      {isDark ? (
        <>
          <Sun className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Light</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Dark</span>
        </>
      )}
    </button>
  );
}

export function ClockBadge({ className }: { className?: string }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      className={cn(
        'tabular-mono inline-flex items-center gap-2 rounded-[4px] border-[1.5px] border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-paper-xs',
        className,
      )}
      aria-label={`Current IST time ${formatDateIst(now)} ${formatTimeIst(now)}`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0 text-peacock-text" aria-hidden="true" />
      <span className="hidden sm:inline">{formatDateIst(now)}</span>
      <span className="text-border-subtle hidden sm:inline" aria-hidden="true">
        |
      </span>
      <span className="font-semibold">{formatTimeIst(now, true)}</span>
    </div>
  );
}
