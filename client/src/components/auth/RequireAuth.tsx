import type { ReactNode } from 'react';
import type { Permission, Role } from '@office-pulse/shared';
import { Lock } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { EmptyState, Skeleton } from '@/components/ui';

export interface RequireAuthProps {
  children: ReactNode;
  roles?: Role[];
  permission?: Permission;
  fallback?: ReactNode;
}

/**
 * UI convenience guard — real authorization is always enforced on the API
 * middleware AND database queries (Phase 2).
 */
export function RequireAuth({ children, roles, permission, fallback }: RequireAuthProps) {
  const { user, isLoading, can, hasRole } = useAuth();

  if (isLoading) {
    return (
      <div className="space-y-2 p-4" aria-busy="true">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      fallback ?? (
        <EmptyState
          icon={<Lock className="h-5 w-5" aria-hidden="true" />}
          title="Sign in required"
          description="Use The Front Gate (Phase 3) to sign in and access this workspace."
        />
      )
    );
  }

  if ((roles && !hasRole(...roles)) || (permission && !can(permission))) {
    return (
      fallback ?? (
        <EmptyState
          icon={<Lock className="h-5 w-5" aria-hidden="true" />}
          title="Access restricted"
          description="Your role does not have permission to view this section."
        />
      )
    );
  }

  return <>{children}</>;
}
