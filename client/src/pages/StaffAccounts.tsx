import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api } from '../api/client';
import { Alert, Button, Card, RolePill, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { StaffUser, UserRole } from '../types';
import { formatDate } from '../utils/format';
import '../styles/pages/logs.css';

const EMPTY = { name: '', email: '', role: 'security' as UserRole, password: '' };

export function StaffAccounts() {
  const { user } = useAuth();
  const toast = useToast();

  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ items: StaffUser[] }>('/users');
      setStaff(data.items);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Staff accounts could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      await api.post('/users', form);
      toast.success(`Account created for ${form.email}.`);
      setForm(EMPTY);
      await load();
    } catch (err) {
      const apiError =
        err instanceof ApiError ? err : new ApiError(0, 'error', 'The account could not be created.');
      setFormError(apiError);
      toast.error(apiError.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(target: StaffUser) {
    try {
      await api.post(`/users/${target.id}/toggle-active`);
      toast.success(`${target.name} ${target.isActive ? 'deactivated' : 'reactivated'}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'The account could not be updated.');
    }
  }

  const err = (field: string) => formError?.fieldError(field);

  return (
    <>
      <div className="stack">
        <header className="page__header">
          <h1>Staff accounts</h1>
          <p className="page__description">
            Administrator and Security Personnel accounts that can sign in to the portal. Visitors
            never receive an account.
          </p>
        </header>

        {error && <Alert tone="error">{error}</Alert>}

        <Card title="Create a staff account">
          <form onSubmit={handleCreate} noValidate>
            <div className="form-grid">
              <div className="field">
                <label className="field__label" htmlFor="staff-name">
                  Full name<span className="field__required">*</span>
                </label>
                <input
                  id="staff-name"
                  className={`input ${err('name') ? 'has-error' : ''}`}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  required
                />
                {err('name') && <span className="field__error">{err('name')}</span>}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="staff-email">
                  Email<span className="field__required">*</span>
                </label>
                <input
                  id="staff-email"
                  type="email"
                  className={`input ${err('email') ? 'has-error' : ''}`}
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  required
                />
                {err('email') && <span className="field__error">{err('email')}</span>}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="staff-role">
                  Role<span className="field__required">*</span>
                </label>
                <select
                  id="staff-role"
                  className="select"
                  value={form.role}
                  onChange={(event) => setForm({ ...form, role: event.target.value as UserRole })}
                >
                  <option value="security">Security Personnel</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              <div className="field">
                <label className="field__label" htmlFor="staff-password">
                  Temporary password<span className="field__required">*</span>
                </label>
                <input
                  id="staff-password"
                  type="text"
                  className={`input ${err('password') ? 'has-error' : ''}`}
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                  placeholder="At least 8 characters, letters and numbers"
                  required
                />
                {err('password') ? (
                  <span className="field__error">{err('password')}</span>
                ) : (
                  <span className="field__hint">The user can change it after their first sign-in.</span>
                )}
              </div>
            </div>

            <div className="form-actions" style={{ marginTop: 'var(--space-4)' }}>
              <Button type="submit" variant="primary" loading={submitting}>
                Create account
              </Button>
            </div>
          </form>
        </Card>

        <Card flush title="Existing accounts">
          {loading ? (
            <Spinner label="Loading accounts…" />
          ) : (
            <div className="table-wrap">
              <table className="table" style={{ minWidth: 700 }}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((member) => (
                    <tr key={member.id}>
                      <td className="cell-primary">
                        {member.name}
                        {member.id === user?.id && (
                          <span className="text-tiny text-muted"> (you)</span>
                        )}
                      </td>
                      <td>{member.email}</td>
                      <td>
                        <RolePill role={member.role} />
                      </td>
                      <td>
                        <span className={`badge badge--${member.isActive ? 'checked_in' : 'expired'}`}>
                          {member.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td>{formatDate(member.createdAt)}</td>
                      <td className="cell-actions">
                        <Button
                          size="sm"
                          variant={member.isActive ? 'danger-ghost' : 'ghost'}
                          onClick={() => toggleActive(member)}
                          disabled={member.id === user?.id}
                          title={
                            member.id === user?.id
                              ? 'You cannot deactivate your own account'
                              : undefined
                          }
                        >
                          {member.isActive ? 'Deactivate' : 'Reactivate'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
