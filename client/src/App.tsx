import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import {
  ForgotPasswordPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from '@/features/gate/AuthTokenPages';
import { AttendancePage } from '@/features/attendance/AttendancePage';
import { DocumentsPage } from '@/features/documents/DocumentsPage';
import { EmployeeProfilePage } from '@/features/employees/EmployeeProfilePage';
import { EmployeesPage } from '@/features/employees/EmployeesPage';
import { FrontGatePage } from '@/features/gate/FrontGatePage';
import { WorkspaceShellPage } from '@/features/gate/WorkspaceShellPage';
import { LeavePage } from '@/features/leave/LeavePage';
import { CompanySetupPage } from '@/features/org/CompanySetupPage';
import { PayrollPage } from '@/features/payroll/PayrollPage';
import { AuthProvider } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';
import { DesignSystemPage } from '@/pages/DesignSystemPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ToastProvider>
              <BrowserRouter>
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
                  <Route path="/company-setup" element={<CompanySetupPage />} />
                  <Route path="/employees" element={<EmployeesPage />} />
                  <Route path="/employees/:id" element={<EmployeeProfilePage />} />
                  <Route path="/design-system" element={<DesignSystemPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </ToastProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
