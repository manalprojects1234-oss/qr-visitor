import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import {
  IconArrowLeft,
  IconBan,
  IconCheck,
  IconCopy,
  IconDownload,
  IconExternal,
  IconPrinter,
  IconTrash,
} from '../components/Icons';
import { QrCode, downloadQrCanvas } from '../components/QrCode';
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  DetailItem,
  Spinner,
  StatusBadge,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Invitation } from '../types';
import { formatDate, formatDateTime, formatDuration } from '../utils/format';
import '../styles/pages/invitation.css';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function InvitationDetails() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const qrWrapRef = useRef<HTMLDivElement>(null);

  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ invitation: Invitation }>(`/invitations/${id}`);
      setInvitation(data.invitation);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The invitation could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(action: 'check-in' | 'check-out') {
    setBusy(true);
    try {
      const data = await api.post<{ invitation: Invitation; message: string }>(`/scan/${action}`, {
        invitationId: Number(id),
      });
      setInvitation(data.invitation);
      toast.success(data.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'The action could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    try {
      const data = await api.post<{ invitation: Invitation }>(`/invitations/${id}/cancel`);
      setInvitation(data.invitation);
      toast.success('Invitation cancelled.');
      setConfirm(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'The invitation could not be cancelled.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await api.del(`/invitations/${id}`);
      toast.success('Invitation deleted.');
      navigate('/invitations', { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'The invitation could not be deleted.');
      setBusy(false);
      setConfirm(null);
    }
  }

  function copyLink() {
    if (!invitation) return;
    navigator.clipboard
      .writeText(invitation.qrPayload)
      .then(() => toast.success('Invitation link copied.'))
      .catch(() => toast.error('The link could not be copied.'));
  }

  function downloadQr() {
    const canvas = qrWrapRef.current?.querySelector('canvas');
    if (!invitation || !canvas) return;
    const safeName = invitation.visitor.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    downloadQrCanvas(canvas, `invitation-${invitation.id}-${safeName}.png`);
  }

  if (loading) return <Spinner label="Loading invitation…" />;
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!invitation) return null;

  const { visitor, visit } = invitation;
  const canCheckIn = invitation.status === 'pending';
  const canCheckOut = invitation.status === 'checked_in';

  return (
    <>
      <div className="stack">
        <div className="row row--between row--wrap no-print">
          <Link className="btn btn--ghost btn--sm" to="/invitations">
            <IconArrowLeft size={15} />
            Visitors &amp; logs
          </Link>
          <div className="record-actions">
            {canCheckIn && (
              <Button
                variant="accent"
                size="sm"
                loading={busy}
                onClick={() => runAction('check-in')}
                icon={<IconCheck size={15} />}
              >
                Record check-in
              </Button>
            )}
            {canCheckOut && (
              <Button
                variant="primary"
                size="sm"
                loading={busy}
                onClick={() => runAction('check-out')}
                icon={<IconCheck size={15} />}
              >
                Record check-out
              </Button>
            )}
            <Button size="sm" onClick={() => window.print()} icon={<IconPrinter size={15} />}>
              Print
            </Button>
            {isAdmin && invitation.status !== 'cancelled' && (
              <Button
                variant="danger-ghost"
                size="sm"
                onClick={() => setConfirm('cancel')}
                icon={<IconBan size={15} />}
              >
                Cancel
              </Button>
            )}
            {isAdmin && (
              <Button
                variant="danger-ghost"
                size="sm"
                onClick={() => setConfirm('delete')}
                icon={<IconTrash size={15} />}
              >
                Delete
              </Button>
            )}
          </div>
        </div>

        <div className="detail-layout">
          <div className="stack stack--tight">
            <Card>
              <div className="record-head">
                <span className="record-head__avatar" aria-hidden="true">
                  {initials(visitor.name)}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p className="record-head__name">{visitor.name}</p>
                  <p className="record-head__meta">
                    {visitor.organization ?? 'No organization recorded'} · Invitation #{invitation.id}
                  </p>
                </div>
                <StatusBadge status={invitation.status} />
              </div>
            </Card>

            <Card title="Visitor details">
              <div className="detail-list">
                <DetailItem label="Full name">{visitor.name}</DetailItem>
                <DetailItem label="Phone">{visitor.phone}</DetailItem>
                <DetailItem label="Email">{visitor.email ?? '—'}</DetailItem>
                <DetailItem label="Organization">{visitor.organization ?? '—'}</DetailItem>
              </div>
            </Card>

            <Card title="Visit details">
              <div className="detail-list">
                <DetailItem label="Purpose">{invitation.purpose}</DetailItem>
                <DetailItem label="Host">{invitation.hostName ?? '—'}</DetailItem>
                <DetailItem label="Department">{invitation.department ?? '—'}</DetailItem>
                <DetailItem label="Visit date">{formatDate(invitation.visitDate)}</DetailItem>
                <DetailItem label="Valid from">{formatDateTime(invitation.validFrom)}</DetailItem>
                <DetailItem label="Expires at">{formatDateTime(invitation.validUntil)}</DetailItem>
                <DetailItem label="Created by">{invitation.createdBy}</DetailItem>
                <DetailItem label="Created at">{formatDateTime(invitation.createdAt)}</DetailItem>
              </div>
              {invitation.notes && (
                <div style={{ marginTop: 'var(--space-5)' }}>
                  <p className="detail-item__label">Internal notes</p>
                  <p>{invitation.notes}</p>
                </div>
              )}
            </Card>

            <Card title="Visit timeline">
              <div className="timeline">
                <div className="timeline__item">
                  <span className="timeline__dot timeline__dot--done" aria-hidden="true">
                    <IconCheck size={13} />
                  </span>
                  <div>
                    <p className="timeline__title">Invitation created</p>
                    <p className="timeline__meta">
                      {formatDateTime(invitation.createdAt)} by {invitation.createdBy}
                    </p>
                  </div>
                </div>

                <div className="timeline__item">
                  <span
                    className={`timeline__dot ${visit.checkInTime ? 'timeline__dot--done' : ''}`}
                    aria-hidden="true"
                  >
                    {visit.checkInTime ? <IconCheck size={13} /> : '2'}
                  </span>
                  <div>
                    <p className="timeline__title">Checked in</p>
                    <p className="timeline__meta">
                      {visit.checkInTime
                        ? `${formatDateTime(visit.checkInTime)}${visit.checkedInBy ? ` by ${visit.checkedInBy}` : ''}`
                        : 'The visitor has not arrived yet.'}
                    </p>
                  </div>
                </div>

                <div className="timeline__item">
                  <span
                    className={`timeline__dot ${visit.checkOutTime ? 'timeline__dot--done' : ''}`}
                    aria-hidden="true"
                  >
                    {visit.checkOutTime ? <IconCheck size={13} /> : '3'}
                  </span>
                  <div>
                    <p className="timeline__title">Checked out</p>
                    <p className="timeline__meta">
                      {visit.checkOutTime
                        ? `${formatDateTime(visit.checkOutTime)}${visit.checkedOutBy ? ` by ${visit.checkedOutBy}` : ''} · stayed ${formatDuration(visit.durationMinutes)}`
                        : 'The visit has not been completed.'}
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <Card title="Visitor pass" subtitle="Presented at the entrance">
            <div className="qr-panel" ref={qrWrapRef}>
              <div className="qr-panel__frame">
                <QrCode value={invitation.qrPayload} size={190} />
              </div>
              <p className="qr-panel__token mono">{invitation.qrToken}</p>

              <div className="qr-panel__actions no-print">
                <Button size="sm" onClick={downloadQr} icon={<IconDownload size={15} />}>
                  PNG
                </Button>
                <Button size="sm" onClick={copyLink} icon={<IconCopy size={15} />}>
                  Copy link
                </Button>
                <a
                  className="btn btn--sm"
                  href={`/pass/${invitation.qrToken}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <IconExternal size={15} />
                  Preview
                </a>
              </div>

              <p className="text-tiny text-muted" style={{ marginTop: 'var(--space-4)' }}>
                The code carries a link tied to this one invitation. Anyone holding it will pass
                verification, so send it only to the invited visitor.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirm === 'cancel'}
        title="Cancel this invitation?"
        message={`The QR code for ${visitor.name} will stop being accepted at the entrance. The record stays in the log.`}
        confirmLabel="Cancel invitation"
        cancelLabel="Keep it"
        danger
        loading={busy}
        onConfirm={handleCancel}
        onCancel={() => setConfirm(null)}
      />

      <ConfirmDialog
        open={confirm === 'delete'}
        title="Delete this invitation?"
        message={`The invitation for ${visitor.name} and its visit log will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete permanently"
        danger
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}
