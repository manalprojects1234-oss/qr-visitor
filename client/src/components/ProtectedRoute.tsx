import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';
import { Spinner } from './ui';

interface ProtectedRouteProps {
  children: ReactNode;
  /** When present, the signed-in user must hold one of these roles. */
  roles?: UserRole[];
}

/**
 * Route guard implementing the Role-Based Access Control requirement.
 *
 *  1. No session          → redirect to /login (remembering where they wanted to go)
 *  2. Session, wrong role → redirect to that role's own landing page
 *  3. Session, right role → render the protected screen
 */
export function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <Spinner label="Checking your session…" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={user.role === 'admin' ? '/dashboard' : '/scanner'} replace />;
  }

  return <>{children}</>;
}
