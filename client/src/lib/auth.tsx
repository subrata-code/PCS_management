import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { hasPermission, type AuthUserDto, type Permission, type Role } from '@office-pulse/shared';
import { authApi, setAccessToken } from './api';

interface AuthContextValue {
  user: AuthUserDto | null;
  isLoading: boolean;
  setSession: (user: AuthUserDto, accessToken: string) => void;
  clearSession: () => void;
  logout: () => Promise<void>;
  can: (permission: Permission) => boolean;
  hasRole: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const setSession = useCallback((nextUser: AuthUserDto, accessToken: string) => {
    setAccessToken(accessToken);
    setUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    // Silent refresh only when CSRF cookie suggests a session exists.
    const hasSessionCookie =
      typeof document !== 'undefined' && document.cookie.includes('op_csrf=');
    if (!hasSessionCookie) {
      setIsLoading(false);
      return;
    }

    authApi
      .refresh()
      .then((session) => {
        if (!active) return;
        setSession(session.user, session.accessToken);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clearSession, setSession]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session regardless of server response.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const can = useCallback(
    (permission: Permission) => (user ? hasPermission(user.role, permission) : false),
    [user],
  );

  const hasRole = useCallback(
    (...roles: Role[]) => (user ? roles.includes(user.role) : false),
    [user],
  );

  const value = useMemo(
    () => ({ user, isLoading, setSession, clearSession, logout, can, hasRole }),
    [user, isLoading, setSession, clearSession, logout, can, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
