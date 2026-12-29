import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Briefcase,
  Building2,
  CalendarCheck2,
  Command,
  FileText,
  Home,
  IndianRupee,
  Laptop,
  Layers,
  LifeBuoy,
  LogOut,
  Megaphone,
  Palette,
  Sparkles,
  Target,
  Ticket,
  User,
  Users,
} from 'lucide-react';
import { ROLE_LABELS } from '@office-pulse/shared';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { Button, ClockBadge, StatusPill, ThemeToggle } from '@/components/ui';
import { CommandBar } from '@/features/ai/CommandBar';

const NAV_ITEMS = [
  { to: '/workspace', label: 'Workspace', icon: Home },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck2 },
  { to: '/leave', label: 'Leave', icon: Ticket },
  { to: '/payroll', label: 'Payroll', icon: IndianRupee },
  { to: '/documents', label: 'Documents', icon: FileText },
  { to: '/recruitment', label: 'Hiring', icon: Briefcase },
  { to: '/performance', label: 'Reviews', icon: Target },
  { to: '/assets', label: 'Assets', icon: Laptop },
  { to: '/helpdesk', label: 'Helpdesk', icon: LifeBuoy },
  { to: '/announcements', label: 'Notices', icon: Megaphone },
  { to: '/assistant', label: 'Ask HR', icon: Sparkles },
  { to: '/employees', label: 'Directory', icon: Users },
  { to: '/company-setup', label: 'Setup', icon: Building2 },
  { to: '/design-system', label: 'Specimen', icon: Palette },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSignOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#app-main" className="skip-link">
        Skip to main content
      </a>

      <header className="border-b-[1.5px] border-border-strong bg-peacock text-peacock-on">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/workspace" className="flex items-center gap-2 text-peacock-on">
              <div className="flex h-9 w-9 items-center justify-center rounded-[4px] border-[1.5px] border-border-strong bg-marigold text-marigold-on shadow-paper-xs">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="font-display text-sm font-bold sm:text-base">Office Pulse</span>
            </Link>

            {user ? (
              <motion.div
                layoutId="active-id-badge"
                className="flex items-center gap-2 rounded-[6px] border-[1.5px] border-border-strong bg-surface px-2.5 py-1 text-ink shadow-paper-xs"
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] border-border-strong bg-surface-sunk">
                  <User className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="max-w-[120px] truncate font-display text-xs font-bold sm:max-w-[160px]">
                    {user.name}
                  </p>
                  <p className="tabular-mono truncate text-[10px] text-ink-muted">
                    {ROLE_LABELS[user.role]}
                  </p>
                </div>
                <StatusPill
                  tone="success"
                  label="Checked in"
                  className="hidden md:inline-flex"
                />
              </motion.div>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="hidden sm:inline-flex"
              leftIcon={<Command className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setCommandOpen(true)}
            >
              Ctrl+K
            </Button>
            <ClockBadge className="text-ink hidden lg:inline-flex" />
            <ThemeToggle />
            {user ? (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void handleSignOut()}
              >
                Sign out
              </Button>
            ) : (
              <Link to="/">
                <Button variant="highlight" size="sm">
                  Sign in
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Navigation strip */}
        <nav
          aria-label="Workspace navigation"
          className="border-t border-white/15 bg-peacock-hover"
        >
          <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-1.5 sm:px-6">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border-[1.5px] px-3 py-1.5 text-xs font-semibold transition-colors',
                    isActive
                      ? 'border-border-strong bg-marigold text-marigold-on shadow-paper-xs'
                      : 'border-transparent text-peacock-on/90 hover:bg-white/10',
                  )
                }
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <main
        id="app-main"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
      >
        {children}
      </main>

      <CommandBar open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}
