import { useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import { IconHistory } from '../components/Icons';
import { Alert, Card, EmptyState, Spinner } from '../components/ui';
import type { ActivityEntry } from '../types';
import { formatDateTime, humanAction } from '../utils/format';
import '../styles/pages/logs.css';

function tagClass(action: string): string {
  if (action.startsWith('LOGIN') || action.startsWith('LOGOUT')) return 'activity-tag--login';
  if (action === 'QR_SCAN') return 'activity-tag--scan';
  if (action === 'CHECK_IN') return 'activity-tag--in';
  if (action === 'CHECK_OUT') return 'activity-tag--out';
  if (action.includes('DELETE') || action.includes('CANCEL') || action.includes('FAILED')) {
    return 'activity-tag--danger';
  }
  return '';
}

export function ActivityLog() {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [limit, setLimit] = useState(100);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    api
      .get<{ items: ActivityEntry[] }>(`/users/activity/log?limit=${limit}`, controller.signal)
      .then((data) => {
        setEntries(data.items);
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'The activity log could not be loaded.');
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [limit]);

  return (
    <>
      <div className="stack">
        <header className="page__header">
          <h1>Activity log</h1>
          <p className="page__description">
            Audit trail of authentication, QR scans, visitor status changes and administrative
            actions.
          </p>
        </header>

        {error && <Alert tone="error">{error}</Alert>}

        <Card
          flush
          title="Recorded activity"
          subtitle={`${entries.length} most recent entries`}
          actions={
            <select
              className="select"
              style={{ width: 130 }}
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
              aria-label="Number of entries"
            >
              {[50, 100, 250, 500].map((value) => (
                <option key={value} value={value}>
                  Last {value}
                </option>
              ))}
            </select>
          }
        >
          {loading && entries.length === 0 ? (
            <Spinner label="Loading activity…" />
          ) : entries.length === 0 ? (
            <EmptyState icon={<IconHistory size={20} />} title="No activity recorded yet" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Details</th>
                    <th>IP address</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="text-small">{formatDateTime(entry.createdAt)}</td>
                      <td className="cell-primary">{entry.actor ?? '—'}</td>
                      <td>
                        <span className={`activity-tag ${tagClass(entry.action)}`}>
                          {humanAction(entry.action)}
                        </span>
                      </td>
                      <td className="text-small">
                        {entry.entity ?? '—'}
                        {entry.entityId ? ` #${entry.entityId}` : ''}
                      </td>
                      <td className="text-small">{entry.details ?? '—'}</td>
                      <td className="text-small mono">{entry.ipAddress ?? '—'}</td>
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
