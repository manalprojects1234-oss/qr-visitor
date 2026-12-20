import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { IconQr } from '../components/Icons';
import { QrCode } from '../components/QrCode';
import { StatusBadge } from '../components/ui';
import type { VisitorPass as VisitorPassType } from '../types';
import { formatDate, formatDateTime } from '../utils/format';
import '../styles/pages/invitation.css';

/**
 * The visitor's own pass - the only screen a visitor ever sees.
 * It is deliberately public (no login) because a visitor is not a system user;
 * the unguessable 128-bit token in the URL is what authorises the view.
 */
export function VisitorPass() {
  const { token } = useParams<{ token: string }>();
  const [pass, setPass] = useState<VisitorPassType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    api
      .get<{ pass: VisitorPassType }>(`/public/pass/${token}`, controller.signal)
      .then((data) => setPass(data.pass))
      .catch((err: Error) => {
        if (err.name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'This invitation link is not valid.');
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [token]);

  return (
    <div className="pass-page">
      <div className="pass-wrap">
        <div className="pass">
          <header className="pass__header">
            <IconQr size={20} />
            <div>
              <p className="pass__title">Visitor pass</p>
            </div>
          </header>

          <div className="pass__body">
            {loading && <p className="text-muted text-small">Loading your invitation…</p>}

            {error && (
              <>
                <p className="pass__name">Pass not found</p>
                <p className="pass__sub">{error}</p>
                <p className="text-small text-muted">
                  Contact the person who invited you for a new pass link.
                </p>
              </>
            )}

            {pass && (
              <>
                <p className="pass__name">{pass.visitorName}</p>
                <p className="pass__sub">{pass.organization ?? 'Guest'}</p>

                <div className="pass__qr">
                  <QrCode value={pass.qrPayload} size={176} />
                </div>

                <p className="pass__note">Show this code to security at the entrance.</p>

                <div style={{ marginTop: 'var(--space-3)' }}>
                  <StatusBadge status={pass.status} />
                </div>
              </>
            )}
          </div>

          {pass && (
            <dl className="pass__facts">
              <div className="pass__fact">
                <dt>Visit date</dt>
                <dd>{formatDate(pass.visitDate)}</dd>
              </div>
              <div className="pass__fact">
                <dt>Valid until</dt>
                <dd>{formatDateTime(pass.validUntil)}</dd>
              </div>
              <div className="pass__fact">
                <dt>Purpose</dt>
                <dd>{pass.purpose}</dd>
              </div>
              <div className="pass__fact">
                <dt>Host</dt>
                <dd>{pass.hostName ?? '—'}</dd>
              </div>
              {pass.checkInTime && (
                <div className="pass__fact">
                  <dt>Checked in</dt>
                  <dd>{formatDateTime(pass.checkInTime)}</dd>
                </div>
              )}
              {pass.checkOutTime && (
                <div className="pass__fact">
                  <dt>Checked out</dt>
                  <dd>{formatDateTime(pass.checkOutTime)}</dd>
                </div>
              )}
            </dl>
          )}

          <footer className="pass__footer">
            This pass is personal. Please do not forward it.
          </footer>
        </div>
      </div>
    </div>
  );
}
