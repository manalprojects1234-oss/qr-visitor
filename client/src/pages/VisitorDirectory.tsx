import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { IconDot, IconSearch, IconUsers } from '../components/Icons';
import { Alert, Card, EmptyState, Spinner } from '../components/ui';
import { useDebounced } from '../hooks/useDebounced';
import type { VisitorSummary } from '../types';
import { formatDateTime } from '../utils/format';
import '../styles/pages/logs.css';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function VisitorDirectory() {
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput, 350);
  const [visitors, setVisitors] = useState<VisitorSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
        const data = await api.get<{ items: VisitorSummary[] }>(`/visitors${query}`, signal);
        setVisitors(data.items);
        setError(null);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'The visitor directory could not be loaded.');
      } finally {
        setLoading(false);
      }
    },
    [search],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <>
      <div className="stack">
        <header className="page__header">
          <h1>Visitor directory</h1>
          <p className="page__description">
            Everyone who has ever been invited, with their visit counts and whether they are on site
            right now.
          </p>
        </header>

        {error && <Alert tone="error">{error}</Alert>}

        <Card>
          <div className="field">
            <label className="field__label" htmlFor="visitor-search">
              Search visitors
            </label>
            <div className="search">
              <span className="search__icon">
                <IconSearch size={15} />
              </span>
              <input
                id="visitor-search"
                className="input"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Name, phone, email or organization"
              />
            </div>
          </div>
        </Card>

        <Card flush>
          {loading && visitors.length === 0 ? (
            <Spinner label="Loading visitors…" />
          ) : visitors.length === 0 ? (
            <EmptyState
              icon={<IconUsers size={20} />}
              title={search ? 'No visitors match this search' : 'No visitors recorded yet'}
              description={
                search ? 'Try a different name, phone number or organization.' : undefined
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Visitor</th>
                    <th>Contact</th>
                    <th>Organization</th>
                    <th>Invitations</th>
                    <th>Completed visits</th>
                    <th>Last arrival</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visitors.map((visitor) => (
                    <tr key={visitor.id}>
                      <td>
                        <div className="visitor-cell">
                          <span className="visitor-cell__avatar" aria-hidden="true">
                            {initials(visitor.name)}
                          </span>
                          <span className="visitor-cell__name">
                            {visitor.currentlyInside && (
                              <span className="presence-dot" title="Currently on site">
                                <IconDot size={6} />
                              </span>
                            )}
                            {visitor.name}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div>{visitor.phone}</div>
                        <div className="visitor-cell__meta truncate">{visitor.email ?? '—'}</div>
                      </td>
                      <td>{visitor.organization ?? '—'}</td>
                      <td>{visitor.totalInvitations}</td>
                      <td>{visitor.completedVisits}</td>
                      <td>{formatDateTime(visitor.lastVisit)}</td>
                      <td className="cell-actions">
                        <Link className="btn btn--sm btn--ghost" to={`/visitors/${visitor.id}`}>
                          History
                        </Link>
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
