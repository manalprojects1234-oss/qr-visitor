import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { IconArrowLeft, IconCalendar, IconDot } from '../components/Icons';
import { Alert, Card, DetailItem, EmptyState, Spinner, StatusBadge } from '../components/ui';
import type { Invitation } from '../types';
import { formatDate, formatDateTime, formatDuration, formatTime } from '../utils/format';
import '../styles/pages/logs.css';

interface VisitorRecord {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  organization: string | null;
  createdAt: string;
}

export function VisitorDetails() {
  const { id } = useParams<{ id: string }>();
  const [visitor, setVisitor] = useState<VisitorRecord | null>(null);
  const [history, setHistory] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    api
      .get<{ visitor: VisitorRecord; history: Invitation[] }>(`/visitors/${id}`, controller.signal)
      .then((data) => {
        setVisitor(data.visitor);
        setHistory(data.history);
      })
      .catch((err: Error) => {
        if (err.name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'This visitor could not be loaded.');
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [id]);

  if (loading) return <Spinner label="Loading visitor history…" />;
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!visitor) return null;

  const completed = history.filter((item) => item.status === 'checked_out').length;
  const onSite = history.some((item) => item.status === 'checked_in');

  return (
    <>
      <div className="stack">
        <Link className="btn btn--ghost btn--sm" to="/visitors" style={{ alignSelf: 'flex-start' }}>
          <IconArrowLeft size={15} />
          Visitor directory
        </Link>

        <Card>
          <div className="detail-list">
            <DetailItem label="Visitor">
              {onSite && (
                <span className="presence-dot" title="Currently on site">
                  <IconDot size={6} />
                </span>
              )}
              {visitor.name}
            </DetailItem>
            <DetailItem label="Phone">{visitor.phone}</DetailItem>
            <DetailItem label="Email">{visitor.email ?? '—'}</DetailItem>
            <DetailItem label="Organization">{visitor.organization ?? '—'}</DetailItem>
            <DetailItem label="First registered">{formatDateTime(visitor.createdAt)}</DetailItem>
            <DetailItem label="Visit summary">
              {history.length} invitation{history.length === 1 ? '' : 's'} · {completed} completed
            </DetailItem>
          </div>
        </Card>

        <Card title="Visit history" subtitle="Newest first" flush>
          {history.length === 0 ? (
            <EmptyState icon={<IconCalendar size={20} />} title="No invitations for this visitor yet" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Visit date</th>
                    <th>Purpose</th>
                    <th>Host</th>
                    <th>Check-in</th>
                    <th>Check-out</th>
                    <th>Duration</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td className="cell-primary">{formatDate(item.visitDate)}</td>
                      <td>
                        <div className="truncate" style={{ maxWidth: 240 }}>
                          {item.purpose}
                        </div>
                      </td>
                      <td>{item.hostName ?? '—'}</td>
                      <td>{formatTime(item.visit.checkInTime)}</td>
                      <td>{formatTime(item.visit.checkOutTime)}</td>
                      <td>{formatDuration(item.visit.durationMinutes)}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="cell-actions">
                        <Link className="btn btn--sm btn--ghost" to={`/invitations/${item.id}`}>
                          View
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
