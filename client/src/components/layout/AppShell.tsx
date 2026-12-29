import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  CalendarCheck2,
  FileText,
  Home,
  IndianRupee,
  Laptop,
  Layers,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  Sun,
  Target,
  Ticket,
  User,
  Users,
  X,
} from 'lucide-react';
import { ROLE_LABELS, type Role } from '@office-pulse/shared';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { IdCardFrame, Modal, StatusPill } from '@/components/ui';
import { CommandBar } from '@/features/ai/CommandBar';

interface NavEntry {
  to: string;
  label: string;
  icon: typeof Home;
  roles: ReadonlyArray<Role>;
}

// Strictly role-scoped sidebar items — users only see tools they actually need & have access to.
const SIDEBAR_ITEMS: NavEntry[] = [
  { to: '/workspace', label: 'Dashboard', icon: Home, roles: ['admin', 'hr', 'employee'] },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck2, roles: ['admin', 'hr', 'employee'] },
  { to: '/leave', label: 'Leave', icon: Ticket, roles: ['admin', 'hr', 'employee'] },
  { to: '/payroll', label: 'Payroll', icon: IndianRupee, roles: ['admin', 'hr'] },
  { to: '/payroll', label: 'Payslips', icon: IndianRupee, roles: ['employee'] },
  { to: '/employees', label: 'Directory', icon: Users, roles: ['admin', 'hr'] },
  { to: '/recruitment', label: 'Hiring', icon: Briefcase, roles: ['admin', 'hr'] },
  { to: '/performance', label: 'Reviews', icon: Target, roles: ['admin', 'hr'] },
  { to: '/performance', label: 'My Tasks', icon: Target, roles: ['employee'] },
  { to: '/documents', label: 'Documents', icon: FileText, roles: ['admin', 'hr', 'employee'] },
  { to: '/assets', label: 'Assets', icon: Laptop, roles: ['admin', 'hr', 'employee'] },
  { to: '/helpdesk', label: 'Helpdesk', icon: LifeBuoy, roles: ['admin', 'hr', 'employee'] },
  { to: '/announcements', label: 'Notices', icon: Megaphone, roles: ['admin', 'hr', 'employee'] },
  { to: '/assistant', label: 'AI Assistant', icon: Sparkles, roles: ['admin', 'hr'] },
  { to: '/assistant', label: 'Ask HR', icon: Sparkles, roles: ['employee'] },
  { to: '/company-setup', label: 'Setup', icon: Building2, roles: ['admin', 'hr'] },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [idCardOpen, setIdCardOpen] = useState(false);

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

  const visibleItems = user
    ? SIDEBAR_ITEMS.filter((item) => item.roles.includes(user.role))
    : [];

  const handleSignOut = async () => {
    setIdCardOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

  const isAdmin = user?.role === 'admin';
  const isHr = user?.role === 'hr';

  const shellBg = isAdmin
    ? 'bg-[#0E1212] text-[#F2F4F3]'
    : isHr
      ? 'bg-[#FAF9F6] text-[#18181B] dark:bg-[#141312] dark:text-[#F4F4F5]'
      : 'bg-[#FFFFFF] text-[#16201F] dark:bg-[#0F1614] dark:text-[#F2F4F3]';

  const sidebarTheme = isAdmin
    ? 'border-white/[0.07] bg-[#090D0D] text-[#F2F4F3]'
    : isHr
      ? 'border-[#E6E0D6] bg-[#F3EFE8] text-[#1C1917] dark:border-white/[0.08] dark:bg-[#1B1816] dark:text-[#F5F5F4]'
      : 'border-[#DCE8E2] bg-[#EFF5F2] text-[#16201F] dark:border-white/[0.08] dark:bg-[#121D19] dark:text-[#F2F4F3]';

  const headerTheme = isAdmin
    ? 'border-white/[0.07] bg-[#0E1212]/95 text-[#F2F4F3]'
    : isHr
      ? 'border-[#E6E0D6] bg-[#FAF9F6]/95 text-[#18181B] dark:border-white/[0.08] dark:bg-[#141312]/95 dark:text-[#F4F4F5]'
      : 'border-[#DCE8E2] bg-white/95 text-[#16201F] dark:border-white/[0.08] dark:bg-[#0F1614]/95 dark:text-[#F2F4F3]';

  const activeNavClass = isAdmin
    ? 'bg-white/[0.12] text-white'
    : isHr
      ? 'bg-[#B83A20]/12 text-[#9F3018] dark:bg-[#B83A20]/25 dark:text-[#F39C89]'
      : 'bg-[#2E6B3F]/14 text-[#1E522D] dark:bg-[#2E6B3F]/30 dark:text-[#7CD494]';

  const inactiveNavClass = isAdmin
    ? 'text-[#8B9A97] hover:bg-white/[0.06] hover:text-white'
    : isHr
      ? 'text-[#57534E] hover:bg-black/[0.05] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:bg-white/[0.06] dark:hover:text-white'
      : 'text-[#425951] hover:bg-black/[0.05] hover:text-[#16201F] dark:text-[#9DB3AB] dark:hover:bg-white/[0.06] dark:hover:text-white';

  const brandBadgeClass = isAdmin
    ? 'bg-[#2A9D8F] text-[#0B1413]'
    : isHr
      ? 'bg-[#B83A20] text-white'
      : 'bg-[#2E6B3F] text-white';

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      {/* Sidebar top brand */}
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b px-3',
          isAdmin ? 'border-white/[0.07]' : isHr ? 'border-[#E6E0D6] dark:border-white/[0.08]' : 'border-[#DCE8E2] dark:border-white/[0.08]',
          !isMobile && collapsed ? 'justify-center' : 'justify-between',
        )}
      >
        <Link
          to="/workspace"
          onClick={() => isMobile && setMobileOpen(false)}
          className="flex min-w-0 items-center gap-2.5"
        >
          <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', brandBadgeClass)}>
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          {(isMobile || !collapsed) && (
            <span className="truncate font-display text-sm font-semibold">
              {isAdmin ? 'Control' : isHr ? 'People Studio' : 'My Day'}
            </span>
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/[0.05] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((prev) => !prev)}
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/[0.05] md:inline-flex dark:hover:bg-white/10"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Role-scoped navigation */}
      <nav aria-label="Workspace sidebar" className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {visibleItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={`${to}-${label}`}
            to={to}
            onClick={() => isMobile && setMobileOpen(false)}
            title={!isMobile && collapsed ? label : undefined}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150',
                !isMobile && collapsed && 'justify-center px-0',
                isActive ? activeNavClass : inactiveNavClass,
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {(isMobile || !collapsed) && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>

      {/* Bottom utilities */}
      <div className="shrink-0 space-y-0.5 border-t border-black/[0.06] p-2 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-[#4B5563] transition-colors hover:bg-black/[0.04] hover:text-[#111827] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-white',
            !isMobile && collapsed && 'justify-center px-0',
          )}
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {(isMobile || !collapsed) && (
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          )}
        </button>

        {user ? (
          <button
            type="button"
            onClick={() => void handleSignOut()}
            title="Sign out"
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-[#B83A20] transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10',
              !isMobile && collapsed && 'justify-center px-0',
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {(isMobile || !collapsed) && <span>Sign out</span>}
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className={cn('flex min-h-dvh w-full', shellBg)}>
      <a href="#app-main" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop ChatGPT-style collapsible left sidebar */}
      {user ? (
        <aside
          className={cn(
            'sticky top-0 hidden h-dvh shrink-0 border-r transition-[width] duration-200 md:block',
            sidebarTheme,
            collapsed ? 'w-[60px]' : 'w-56',
          )}
        >
          {sidebarContent(false)}
        </aside>
      ) : null}

      {/* Mobile slide-over sidebar */}
      {user && mobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className={cn('relative z-10 h-full w-64 max-w-[82vw] border-r shadow-xl', sidebarTheme)}>
            {sidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Right column: minimal top bar + full-screen main canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean minimal navbar: menu toggle | ONE centered search bar | profile ID card trigger */}
        <header
          className={cn(
            'sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between gap-3 border-b px-3 backdrop-blur-sm sm:px-5',
            headerTheme,
          )}
        >
          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-black/[0.05] md:hidden dark:hover:bg-white/10"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <Link to="/" className="flex items-center gap-2 text-ink">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F4C4A] text-white">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="font-display text-sm font-semibold">Office Pulse</span>
              </Link>
            )}
          </div>

          {/* Single centered search bar */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Search or run a command"
            className="mx-auto flex w-full max-w-md items-center gap-2.5 rounded-xl border border-black/[0.08] bg-[#F5F6F6] px-3.5 py-2 text-left text-sm text-[#6B7280] transition-colors hover:border-black/20 hover:bg-[#EFEFEF] dark:border-white/10 dark:bg-white/[0.05] dark:text-[#9CA3AF] dark:hover:bg-white/[0.08]"
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 truncate">Search…</span>
            <kbd className="tabular-mono hidden rounded border border-black/[0.1] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280] sm:inline dark:border-white/10 dark:bg-white/10 dark:text-[#A1A1AA]">
              Ctrl K
            </kbd>
          </button>

          {/* Profile card trigger (tap/click -> view ID Card) */}
          <div className="flex shrink-0 items-center">
            {user ? (
              <button
                type="button"
                onClick={() => setIdCardOpen(true)}
                aria-label={`View ID card for ${user.name}`}
                className="flex items-center gap-2.5 rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-left transition-colors hover:border-black/20 hover:bg-[#F9FAFB] dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F4C4A]/10 text-[#0F4C4A] dark:bg-white/10 dark:text-white">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="hidden min-w-0 leading-tight sm:block">
                  <span className="block max-w-[130px] truncate text-xs font-semibold text-ink">
                    {user.name}
                  </span>
                  <span className="block truncate text-[10px] text-ink-muted">
                    {ROLE_LABELS[user.role]}
                  </span>
                </span>
              </button>
            ) : (
              <Link
                to="/"
                className="rounded-xl bg-[#0F4C4A] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
              >
                Sign in
              </Link>
            )}
          </div>
        </header>

        {/* Full-screen workspace area */}
        <main id="app-main" className="flex w-full flex-1 flex-col p-4 sm:p-6">
          {children}
        </main>
      </div>

      {/* Tap profile -> View ID Card Modal */}
      <Modal
        open={idCardOpen && Boolean(user)}
        onClose={() => setIdCardOpen(false)}
        title="Digital ID Card"
        description="Verified workspace identity"
      >
        {user ? (
          <div className="flex flex-col items-center space-y-4">
            <IdCardFrame
              name={user.name}
              role={user.role}
              department={user.department || 'General'}
              employeeCode={user.email}
              footer={
                <div className="flex items-center justify-center gap-2">
                  <StatusPill tone="success" label="Active" />
                </div>
              }
            />
            <div className="flex w-full justify-end gap-2">
              <button
                type="button"
                onClick={() => setIdCardOpen(false)}
                className="rounded-lg border border-black/[0.1] px-3.5 py-2 text-xs font-medium text-ink hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/10"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B83A20] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <CommandBar open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}
