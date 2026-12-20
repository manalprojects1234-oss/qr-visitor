import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { IconQr } from '../components/Icons';
import { Alert, Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import '../styles/pages/login.css';

const DEMO_ACCOUNTS = [{ role: 'Administrator', email: 'admin', password: 'admin' }];

export function Login() {
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  if (user) return <Navigate to={user.role === 'admin' ? '/dashboard' : '/scanner'} replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const signedIn = await login(email.trim(), password);
      toast.success(`Signed in as ${signedIn.name}.`);

      const from = (location.state as { from?: string } | null)?.from;
      const fallback = signedIn.role === 'admin' ? '/dashboard' : '/scanner';
      navigate(from && from !== '/login' ? from : fallback, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err : new ApiError(0, 'error', 'Sign in failed. Please try again.'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  function useDemoAccount(account: (typeof DEMO_ACCOUNTS)[number]) {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
  }

  return (
    <div className="login">
      <header className="login__topbar">
        <span className="login__topbar-mark">
          <IconQr size={15} />
        </span>
        <span className="login__topbar-name">Visitor Invitation Portal</span>
        <div className="spacer" />
        <Link className="text-small text-muted" to="/">
          Back to home
        </Link>
      </header>

      <main className="login__main">
        <div style={{ display: 'grid', justifyItems: 'center', width: '100%' }}>
          <form className="login__card" onSubmit={handleSubmit} noValidate>
            <div className="login__card-body">
              <h1 className="login__title">Sign in</h1>
              <p className="login__subtitle">
                Administrator and Security Personnel accounts only.
              </p>

              {error && (
                <div style={{ marginBottom: 'var(--space-4)' }}>
                  <Alert tone="error">{error.message}</Alert>
                </div>
              )}

              <div className="stack stack--tight">
                <div className="field">
                  <label className="field__label" htmlFor="email">
                    Username
                  </label>
                  <input
                    id="email"
                    className={`input ${error?.fieldError('email') ? 'has-error' : ''}`}
                    type="text"
                    autoComplete="username"
                    placeholder="admin"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                  {error?.fieldError('email') && (
                    <span className="field__error">{error.fieldError('email')}</span>
                  )}
                </div>

                <div className="field">
                  <label className="field__label" htmlFor="password">
                    Password
                  </label>
                  <div className="login__password-wrap">
                    <input
                      id="password"
                      className={`input ${error?.fieldError('password') ? 'has-error' : ''}`}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      style={{ paddingRight: 58 }}
                    />
                    <button
                      type="button"
                      className="login__reveal"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  {error?.fieldError('password') && (
                    <span className="field__error">{error.fieldError('password')}</span>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  loading={submitting}
                  block
                  style={{ marginTop: 'var(--space-2)' }}
                >
                  {submitting ? 'Signing in…' : 'Sign in'}
                </Button>
              </div>
            </div>

            <div className="login__demo">
              <p className="login__demo-title">Demonstration accounts</p>
              {DEMO_ACCOUNTS.map((account) => (
                <div className="login__demo-row" key={account.email}>
                  <div>
                    <p className="login__demo-label">{account.role}</p>
                    <p className="login__demo-creds mono">
                      {account.email} · {account.password}
                    </p>
                  </div>
                  <Button size="sm" type="button" onClick={() => useDemoAccount(account)}>
                    Fill
                  </Button>
                </div>
              ))}
            </div>
          </form>

        </div>
      </main>
    </div>
  );
}
