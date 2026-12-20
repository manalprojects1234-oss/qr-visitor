import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api } from '../api/client';
import { Alert, Button, Card, DetailItem, RolePill } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

export function Account() {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  if (!user) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setDone(false);
    setSubmitting(true);

    try {
      await api.post('/auth/change-password', form);
      setForm(EMPTY);
      setDone(true);
      toast.success('Your password has been changed.');
    } catch (err) {
      const apiError =
        err instanceof ApiError ? err : new ApiError(0, 'error', 'The password could not be changed.');
      setError(apiError);
    } finally {
      setSubmitting(false);
    }
  }

  const err = (field: string) => error?.fieldError(field);

  return (
    <>
      <div className="stack" style={{ maxWidth: 680 }}>
        <header className="page__header">
          <h1>My account</h1>
          <p className="page__description">Your profile and sign-in credentials.</p>
        </header>

        <Card title="Profile">
          <div className="detail-list">
            <DetailItem label="Name">{user.name}</DetailItem>
            <DetailItem label="Email">{user.email}</DetailItem>
            <DetailItem label="Role">
              <RolePill role={user.role} />
            </DetailItem>
          </div>
        </Card>

        <Card title="Change password" subtitle="Use at least 8 characters, with letters and numbers">
          {done && <Alert tone="success">Your password was updated successfully.</Alert>}
          {error && error.fields.length === 0 && <Alert tone="error">{error.message}</Alert>}

          <form onSubmit={handleSubmit} noValidate style={{ marginTop: done || error ? 'var(--space-4)' : 0 }}>
            <div className="stack">
              <div className="field">
                <label className="field__label" htmlFor="currentPassword">
                  Current password<span className="field__required">*</span>
                </label>
                <input
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  className={`input ${err('currentPassword') ? 'has-error' : ''}`}
                  value={form.currentPassword}
                  onChange={(event) => setForm({ ...form, currentPassword: event.target.value })}
                  required
                />
                {err('currentPassword') && (
                  <span className="field__error">{err('currentPassword')}</span>
                )}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="newPassword">
                  New password<span className="field__required">*</span>
                </label>
                <input
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  className={`input ${err('newPassword') ? 'has-error' : ''}`}
                  value={form.newPassword}
                  onChange={(event) => setForm({ ...form, newPassword: event.target.value })}
                  required
                />
                {err('newPassword') && <span className="field__error">{err('newPassword')}</span>}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="confirmPassword">
                  Confirm new password<span className="field__required">*</span>
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  className={`input ${err('confirmPassword') ? 'has-error' : ''}`}
                  value={form.confirmPassword}
                  onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })}
                  required
                />
                {err('confirmPassword') && (
                  <span className="field__error">{err('confirmPassword')}</span>
                )}
              </div>

              <div className="form-actions">
                <Button type="submit" variant="primary" loading={submitting}>
                  Change password
                </Button>
              </div>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
