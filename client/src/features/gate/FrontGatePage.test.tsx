import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';
import { ApiClientError, authApi } from '@/lib/api';
import { dashboardApi } from '@/lib/dashboardApi';
import { FrontGatePage } from './FrontGatePage';
import { WorkspaceShellPage } from './WorkspaceShellPage';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      login: vi.fn(),
      registerEmployee: vi.fn(),
      registerHrRequest: vi.fn(),
      resendVerification: vi.fn(),
    },
  };
});

vi.mock('@/lib/dashboardApi', () => ({
  dashboardApi: {
    myDesk: vi.fn().mockResolvedValue({
      dateKey: '2026-12-28',
      hasProfile: false,
      role: 'employee',
      employee: null,
      todayAttendance: null,
      leaveBalances: [],
      journey: [],
      upcomingHolidays: [],
      orgTree: [],
    }),
  },
}));

function renderGate() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route path="/" element={<FrontGatePage />} />
                <Route path="/workspace" element={<WorkspaceShellPage />} />
                <Route path="/forgot-password" element={<p>Forgot page</p>} />
                <Route path="/verify-email" element={<p>Verify page</p>} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('The Front Gate (Phase 3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage?.clear();
  });

  it('renders three doors, flips card, updates live preview, and blocks public Admin registration', async () => {
    const user = userEvent.setup();
    renderGate();

    expect(screen.getByRole('button', { name: /Employee/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /HR/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Admin/i })).toBeInTheDocument();

    // Open Admin door and switch to Join -> no public Admin signup form!
    await user.click(screen.getByRole('button', { name: /Admin/i }));
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByText('No public Admin registration')).toBeInTheDocument();
    expect(screen.getByText(/npm run seed -w @office-pulse\/server/)).toBeInTheDocument();

    // Switch to HR door -> Admin approval notice shown.
    await user.click(screen.getByRole('button', { name: /^HR/i }));
    expect(
      screen.getByText(/HR account requests can ONLY be approved by an Admin/i),
    ).toBeInTheDocument();

    // Switch to Employee door -> live preview updates as user types name & dept.
    await user.click(screen.getByRole('button', { name: /Employee/i }));
    await user.type(screen.getByLabelText(/Full name/i), 'Diya Nair');
    await user.type(screen.getByLabelText(/Department/i), 'Product');
    expect(screen.getAllByText('Diya Nair').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Product').length).toBeGreaterThanOrEqual(1);

    // Toggle between Invite and HR approval request modes.
    expect(screen.getByLabelText(/Invite code/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Request HR approval/i }));
    expect(screen.queryByLabelText(/Invite code/i)).not.toBeInTheDocument();
  });

  it('shows Denied reader status and error text on wrong password', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockRejectedValueOnce(
      new ApiClientError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
    );

    renderGate();
    await user.click(screen.getByRole('button', { name: /Employee/i }));
    await user.type(screen.getByLabelText(/Work email/i), 'diya@company.in');
    await user.type(screen.getByLabelText(/^Password/i), 'WrongPass123');
    await user.click(screen.getByRole('button', { name: /Swipe card & sign in/i }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(screen.getByText('Denied')).toBeInTheDocument();
  });

  it('shows pending-approval ticket and email-verification states cleanly', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockRejectedValueOnce(
      new ApiClientError(
        403,
        'ACCOUNT_PENDING_APPROVAL',
        'Your HR account request is awaiting Admin approval.',
      ),
    );

    renderGate();
    await user.click(screen.getByRole('button', { name: /^HR/i }));
    await user.type(screen.getByLabelText(/Work email/i), 'hr.new@company.in');
    await user.type(screen.getByLabelText(/^Password/i), 'ValidPass123');
    await user.click(screen.getByRole('button', { name: /Swipe card & sign in/i }));

    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument();
    expect(
      screen.getByText('Your HR account request is awaiting Admin approval.'),
    ).toBeInTheDocument();
  });

  it('skips animation into plain form and docks verified DB role inside workspace header on login', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockResolvedValueOnce({
      user: {
        id: 'u-1',
        name: 'Karan Mehta',
        email: 'karan@company.in',
        role: 'employee', // Real DB role wins even though Admin door was picked!
        status: 'active',
        department: 'Finance',
        emailVerified: true,
        twoFactorEnabled: false,
        twoFactorRequired: false,
        twoFactorSetupRequired: false,
        reportingManagerId: null,
        lastLoginAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      accessToken: 'fake-access-token',
      expiresInSeconds: 900,
      csrfToken: 'fake-csrf',
    });

    renderGate();
    await user.click(screen.getByRole('button', { name: /Skip animation/i }));
    await user.click(screen.getByRole('button', { name: 'Admin' }));
    await user.type(screen.getByLabelText(/Work email/i), 'karan@company.in');
    await user.type(screen.getByLabelText(/^Password/i), 'PulseValid123');
    await user.click(screen.getByRole('button', { name: /Swipe card & sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('My Desk')).toBeInTheDocument();
    });
    expect(screen.getByText('Karan Mehta')).toBeInTheDocument();
    expect(screen.getByText('Employee')).toBeInTheDocument();
    expect(dashboardApi.myDesk).toHaveBeenCalled();
  });
});
