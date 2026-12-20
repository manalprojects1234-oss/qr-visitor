import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, setCsrfToken } from '../api/client';
import type { AuthUser } from '../types';

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  isAdmin: boolean;
  isSecurity: boolean;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

interface SessionResponse {
  user: AuthUser | null;
  csrfToken: string;
}

/**
 * Holds the authenticated-user state for the whole SPA.
 *
 * The session itself lives in an HttpOnly cookie the browser sends
 * automatically — this context only mirrors *who* is signed in so the
 * interface can adapt, and keeps the CSRF token in sync.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore the session on first paint (and pick up a pre-session CSRF token).
  useEffect(() => {
    let cancelled = false;

    api
      .get<SessionResponse>('/auth/me')
      .then((data) => {
        if (cancelled) return;
        setCsrfToken(data.csrfToken);
        setUser(data.user);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api.post<{ user: AuthUser; csrfToken: string }>('/auth/login', {
      email,
      password,
    });
    setCsrfToken(data.csrfToken);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      const fresh = await api.get<SessionResponse>('/auth/me').catch(() => null);
      setCsrfToken(fresh?.csrfToken ?? null);
    }
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      login,
      logout,
      isAdmin: user?.role === 'admin',
      isSecurity: user?.role === 'security',
    }),
    [user, loading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside an <AuthProvider>');
  return context;
}
