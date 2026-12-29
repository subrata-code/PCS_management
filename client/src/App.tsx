import { Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import { FrontGatePage } from '@/features/gate/FrontGatePage';
import { AuthProvider } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';

// Route-level code splitting keeps The Front Gate initial load fast.
const VerifyEmailPage = lazy(() =>
  import('@/features/gate/AuthTokenPages').then((m) => ({ default: m.VerifyEmailPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('@/features/gate/AuthTokenPages').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import('@/features/gate/AuthTokenPages').then((m) => ({ default: m.ResetPasswordPage })),
);
const WorkspaceShellPage = lazy(() =>
  import('@/features/gate/WorkspaceShellPage').then((m) => ({ default: m.WorkspaceShellPage })),
);
const AttendancePage = lazy(() =>
  import('@/features/attendance/AttendancePage').then((m) => ({ default: m.AttendancePage })),
);
const LeavePage = lazy(() =>
  import('@/features/leave/LeavePage').then((m) => ({ default: m.LeavePage })),
);
const PayrollPage = lazy(() =>
  import('@/features/payroll/PayrollPage').then((m) => ({ default: m.PayrollPage })),
);
const DocumentsPage = lazy(() =>
  import('@/features/documents/DocumentsPage').then((m) => ({ default: m.DocumentsPage })),
);
const RecruitmentPage = lazy(() =>
  import('@/features/recruitment/RecruitmentPage').then((m) => ({ default: m.RecruitmentPage })),
);
const PerformancePage = lazy(() =>
  import('@/features/performance/PerformancePage').then((m) => ({ default: m.PerformancePage })),
);
const AssetsPage = lazy(() =>
  import('@/features/assets/AssetsPage').then((m) => ({ default: m.AssetsPage })),
);
const HelpdeskPage = lazy(() =>
  import('@/features/helpdesk/HelpdeskPage').then((m) => ({ default: m.HelpdeskPage })),
);
const AnnouncementsPage = lazy(() =>
  import('@/features/announcements/AnnouncementsPage').then((m) => ({
    default: m.AnnouncementsPage,
  })),
);
const AssistantPage = lazy(() =>
  import('@/features/ai/AssistantPage').then((m) => ({ default: m.AssistantPage })),
);
const CompanySetupPage = lazy(() =>
  import('@/features/org/CompanySetupPage').then((m) => ({ default: m.CompanySetupPage })),
);
const EmployeesPage = lazy(() =>
  import('@/features/employees/EmployeesPage').then((m) => ({ default: m.EmployeesPage })),
);
const EmployeeProfilePage = lazy(() =>
  import('@/features/employees/EmployeeProfilePage').then((m) => ({
    default: m.EmployeeProfilePage,
  })),
);
const DesignSystemPage = lazy(() =>
  import('@/pages/DesignSystemPage').then((m) => ({ default: m.DesignSystemPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-dvh items-center justify-center bg-chalk p-6 text-ink"
    >
      <div className="rounded-[6px] border-[1.5px] border-border-strong bg-surface px-5 py-3 font-display text-sm font-bold shadow-paper-sm">
        Loading workspace…
      </div>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ToastProvider>
              <BrowserRouter>
                <Suspense fallback={<RouteLoader />}>
                  <Routes>
                    <Route path="/" element={<FrontGatePage />} />
                    <Route path="/verify-email" element={<VerifyEmailPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route path="/workspace" element={<WorkspaceShellPage />} />
                    <Route path="/attendance" element={<AttendancePage />} />
                    <Route path="/leave" element={<LeavePage />} />
                    <Route path="/payroll" element={<PayrollPage />} />
                    <Route path="/documents" element={<DocumentsPage />} />
                    <Route path="/recruitment" element={<RecruitmentPage />} />
                    <Route path="/performance" element={<PerformancePage />} />
                    <Route path="/assets" element={<AssetsPage />} />
                    <Route path="/helpdesk" element={<HelpdeskPage />} />
                    <Route path="/announcements" element={<AnnouncementsPage />} />
                    <Route path="/assistant" element={<AssistantPage />} />
                    <Route path="/company-setup" element={<CompanySetupPage />} />
                    <Route path="/employees" element={<EmployeesPage />} />
                    <Route path="/employees/:id" element={<EmployeeProfilePage />} />
                    <Route path="/design-system" element={<DesignSystemPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </ToastProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
