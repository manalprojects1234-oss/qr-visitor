import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api, downloadCsv } from '../api/client';
import { IconClose, IconDot, IconDownload, IconSearch, IconUserPlus } from '../components/Icons';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Pagination,
  Spinner,
  StatusBadge,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebounced } from '../hooks/useDebounced';
import type { Invitation, InvitationPage, InvitationStatus } from '../types';
import { formatDate, formatDuration, formatTime } from '../utils/format';
import '../styles/pages/logs.css';

type SortColumn = 'created_at' | 'visit_date' | 'visitor_name' | 'status' | 'check_in_time';

const STATUS_OPTIONS: { value: InvitationStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'checked_in', label: 'On site' },
  { value: 'checked_out', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
];

const COLUMNS: { key: SortColumn | null; label: string; srOnly?: boolean }[] = [
  { key: 'visitor_name', label: 'Visitor' },
  { key: null, label: 'Purpose / host' },
  { key: 'visit_date', label: 'Visit date' },
  { key: 'check_in_time', label: 'In' },
  { key: null, label: 'Out' },
  { key: null, label: 'Stay' },
  { key: 'status', label: 'Status' },
  { key: null, label: 'Actions', srOnly: true },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function VisitorsLogs() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput, 350);
  const [status, setStatus] = useState<InvitationStatus | 'all'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sortBy, setSortBy] = useState<SortColumn>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [data, setData] = useState<InvitationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status !== 'all') params.set('status', status);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    params.set('sortBy', sortBy);
    params.set('sortDir', sortDir);
    params.set('page', String(page));
    params.set('pageSize', String(pageSize));
    return params.toString();
  }, [search, status, from, to, sortBy, sortDir, page, pageSize]);

  // Filter changes always return the user to the first page.
  useEffect(() => {
    setPage(1);
  }, [search, status, from, to, pageSize]);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const result = await api.get<InvitationPage>(`/invitations?${queryString}`, signal);
        setData(result);
        setError(null);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'The visitor records could not be loaded.');
      } finally {
        setLoading(false);
      }
    },
    [queryString],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function toggleSort(column: SortColumn) {
    if (sortBy === column) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir('asc');
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      const params = new URLSearchParams(queryString);
      params.delete('page');
      params.delete('pageSize');
      await downloadCsv(
        `/invitations/export.csv?${params.toString()}`,
        `visitor-records-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      toast.success('Records exported.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'The export failed.');
    } finally {
      setExporting(false);
    }
  }

  function clearFilters() {
    setSearchInput('');
    setStatus('all');
    setFrom('');
    setTo('');
  }

  const hasFilters = Boolean(searchInput || status !== 'all' || from || to);

  return (
    <div className="stack">
      <header className="page__header">
        <h1>Visitors &amp; logs</h1>
        <p className="page__description">
          {isAdmin
            ? 'Every invitation and completed visit. Filter the list, then export exactly what you are looking at.'
            : 'Visitors expected today and those currently on site. Open a record to check someone in or out.'}
        </p>
      </header>

      {data?.scopedToActive && (
        <Alert tone="info">
          Security accounts see pending and on-site visitors only. Administrators hold the full
          history.
        </Alert>
      )}

      {error && <Alert tone="error">{error}</Alert>}

      <Card>
        <div className="logs__filters">
          <div className="field">
            <label className="field__label" htmlFor="search">
              Search
            </label>
            <div className="search">
              <span className="search__icon">
                <IconSearch size={15} />
              </span>
              <input
                id="search"
                className="input"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Name, phone, email, organization, purpose"
              />
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="status">
              Status
            </label>
            <select
              id="status"
              className="select"
              value={status}
              onChange={(event) => setStatus(event.target.value as InvitationStatus | 'all')}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="from">
              From
            </label>
            <input
              id="from"
              type="date"
              className="input"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="to">
              To
            </label>
            <input
              id="to"
              type="date"
              className="input"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>

          {isAdmin && (
            <Button
              variant="primary"
              onClick={handleExport}
              loading={exporting}
              icon={<IconDownload size={15} />}
            >
              Export CSV
            </Button>
          )}
        </div>

        {hasFilters && (
          <div className="logs__chips">
            {searchInput && (
              <span className="chip">
                “{searchInput}”
                <button className="chip__clear" onClick={() => setSearchInput('')} aria-label="Clear search">
                  <IconClose size={12} />
                </button>
              </span>
            )}
            {status !== 'all' && (
              <span className="chip">
                {STATUS_OPTIONS.find((option) => option.value === status)?.label}
                <button className="chip__clear" onClick={() => setStatus('all')} aria-label="Clear status filter">
                  <IconClose size={12} />
                </button>
              </span>
            )}
            {from && (
              <span className="chip">
                From {formatDate(from)}
                <button className="chip__clear" onClick={() => setFrom('')} aria-label="Clear start date">
                  <IconClose size={12} />
                </button>
              </span>
            )}
            {to && (
              <span className="chip">
                To {formatDate(to)}
                <button className="chip__clear" onClick={() => setTo('')} aria-label="Clear end date">
                  <IconClose size={12} />
                </button>
              </span>
            )}
            <button className="btn btn--sm btn--ghost" onClick={clearFilters}>
              Clear all
            </button>
          </div>
        )}
      </Card>

      <Card
        flush
        footer={
          data && data.total > 0 ? (
            <div className="row row--between row--wrap" style={{ gap: 'var(--space-3)' }}>
              <div className="row">
                <label className="text-small text-muted" htmlFor="pageSize">
                  Rows
                </label>
                <select
                  id="pageSize"
                  className="select"
                  style={{ width: 74 }}
                  value={pageSize}
                  onChange={(event) => setPageSize(Number(event.target.value))}
                >
                  {[10, 25, 50, 100].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                total={data.total}
                pageSize={data.pageSize}
                onChange={setPage}
              />
            </div>
          ) : undefined
        }
      >
        {loading && !data ? (
          <Spinner label="Loading visitor records…" />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<IconSearch size={20} />}
            title={hasFilters ? 'Nothing matches these filters' : 'No visitor records yet'}
            description={
              hasFilters
                ? 'Try widening the date range or clearing the search.'
                : 'Invitations you create will appear here with their visit history.'
            }
            action={
              hasFilters ? (
                <Button onClick={clearFilters}>Clear filters</Button>
              ) : isAdmin ? (
                <Link className="btn btn--primary" to="/invitations/new">
                  <IconUserPlus size={15} />
                  New invitation
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div
            className="table-wrap"
            style={{ opacity: loading ? 0.55 : 1, transition: 'opacity .12s' }}
          >
            <table className="table">
              <thead>
                <tr>
                  {COLUMNS.map((column) => (
                    <th
                      key={column.label || 'actions'}
                      className={[
                        column.key ? 'is-sortable' : '',
                        column.key && sortBy === column.key ? 'is-sorted' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={column.key ? () => toggleSort(column.key as SortColumn) : undefined}
                      aria-sort={
                        column.key && sortBy === column.key
                          ? sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                    >
                      {column.srOnly ? (
                        <span className="sr-only">{column.label}</span>
                      ) : (
                        column.label
                      )}
                      {column.key && (
                        <span className="sort-arrow" aria-hidden="true">
                          {sortBy === column.key ? (sortDir === 'asc' ? '▲' : '▼') : '▼'}
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((invitation: Invitation) => (
                  <tr key={invitation.id}>
                    <td>
                      <div className="visitor-cell">
                        <span className="visitor-cell__avatar">
                          {initials(invitation.visitor.name)}
                        </span>
                        <span className="visitor-cell__name">
                          {invitation.status === 'checked_in' && (
                            <span className="presence-dot" title="Currently on site">
                              <IconDot size={6} />
                            </span>
                          )}
                          {invitation.visitor.name}
                        </span>
                        <span className="visitor-cell__meta">
                          {invitation.visitor.organization ?? invitation.visitor.phone}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="truncate" style={{ maxWidth: 230 }}>
                        {invitation.purpose}
                      </div>
                      <div className="visitor-cell__meta truncate">
                        {invitation.hostName ?? '—'}
                        {invitation.department ? ` · ${invitation.department}` : ''}
                      </div>
                    </td>
                    <td>{formatDate(invitation.visitDate)}</td>
                    <td>{formatTime(invitation.visit.checkInTime)}</td>
                    <td>{formatTime(invitation.visit.checkOutTime)}</td>
                    <td>{formatDuration(invitation.visit.durationMinutes)}</td>
                    <td>
                      <StatusBadge status={invitation.status} />
                    </td>
                    <td className="cell-actions">
                      <Link className="btn btn--sm btn--ghost" to={`/invitations/${invitation.id}`}>
                        Open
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
  );
}
