import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Account } from './pages/Account';
import { ActivityLog } from './pages/ActivityLog';
import { CreateInvitation } from './pages/CreateInvitation';
import { Dashboard } from './pages/Dashboard';
import { InvitationDetails } from './pages/InvitationDetails';
import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { NotFound } from './pages/NotFound';
import { Scanner } from './pages/Scanner';
import { StaffAccounts } from './pages/StaffAccounts';
import { VisitorDetails } from './pages/VisitorDetails';
import { VisitorDirectory } from './pages/VisitorDirectory';
import { VisitorPass } from './pages/VisitorPass';
import { VisitorsLogs } from './pages/VisitorsLogs';

/**
 * Route map of the Single Page Application.
 *
 *  Public   : /, /login, /pass/:token   (the visitor never signs in)
 *  Protected: everything inside <AppLayout>, gated by <ProtectedRoute>
 *  Admin    : dashboard, create invitation, directory, activity, staff
 *  Security : scanner and the active-visitor list (shared with admin)
 */
export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          {/* ---------------------------------------------------- public */}
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/pass/:token" element={<VisitorPass />} />

          {/* ------------------------------------------------- protected */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute roles={['admin']}>
                  <Dashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/invitations/new"
              element={
                <ProtectedRoute roles={['admin']}>
                  <CreateInvitation />
                </ProtectedRoute>
              }
            />

            <Route path="/invitations" element={<VisitorsLogs />} />
            <Route path="/invitations/:id" element={<InvitationDetails />} />

            <Route
              path="/visitors"
              element={
                <ProtectedRoute roles={['admin']}>
                  <VisitorDirectory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/visitors/:id"
              element={
                <ProtectedRoute roles={['admin']}>
                  <VisitorDetails />
                </ProtectedRoute>
              }
            />

            <Route path="/scanner" element={<Scanner />} />

            <Route
              path="/activity"
              element={
                <ProtectedRoute roles={['admin']}>
                  <ActivityLog />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff"
              element={
                <ProtectedRoute roles={['admin']}>
                  <StaffAccounts />
                </ProtectedRoute>
              }
            />

            <Route path="/account" element={<Account />} />
            <Route path="/home" element={<Navigate to="/dashboard" replace />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
