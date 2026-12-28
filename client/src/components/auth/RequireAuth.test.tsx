import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import { RequireAuth } from './RequireAuth';

describe('RequireAuth guard', () => {
  it('shows sign-in fallback when unauthenticated', async () => {
    render(
      <AuthProvider>
        <RequireAuth permission="audit:read">
          <p>Secret audit logs</p>
        </RequireAuth>
      </AuthProvider>,
    );

    expect(await screen.findByText('Sign in required')).toBeInTheDocument();
    expect(screen.queryByText('Secret audit logs')).not.toBeInTheDocument();
  });
});
