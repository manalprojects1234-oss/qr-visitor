import { motion } from 'framer-motion';
import { Html5Qrcode } from 'html5-qrcode';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import {
  IconAlert,
  IconArrowRight,
  IconCamera,
  IconCheck,
  IconClose,
  IconDot,
  IconScan,
} from '../components/Icons';
import { Alert, Button, Card, DetailItem, StatusBadge } from '../components/ui';
import { useToast } from '../context/ToastContext';
import type { Invitation, ScanOutcome, ScanResult } from '../types';
import { formatDate, formatDateTime, formatTime } from '../utils/format';
import '../styles/pages/scanner.css';

const READER_ID = 'qr-reader-viewport';

const OUTCOME: Record<
  ScanOutcome,
  { tone: 'ok' | 'out' | 'bad' | 'warn'; headline: string }
> = {
  valid_for_check_in: { tone: 'ok', headline: 'Invitation valid' },
  valid_for_check_out: { tone: 'out', headline: 'Visitor is on site' },
  not_found: { tone: 'bad', headline: 'Code not recognised' },
  cancelled: { tone: 'bad', headline: 'Invitation cancelled' },
  expired: { tone: 'warn', headline: 'Invitation expired' },
  not_yet_valid: { tone: 'warn', headline: 'Not valid yet' },
  already_completed: { tone: 'warn', headline: 'Visit already completed' },
};

const TONE_ICON = {
  ok: IconCheck,
  out: IconArrowRight,
  bad: IconClose,
  warn: IconAlert,
};

const TONE_COLOR: Record<string, string> = {
  ok: 'var(--success-600)',
  out: 'var(--status-out-dot)',
  bad: 'var(--danger-600)',
  warn: 'var(--warning-600)',
};

interface HistoryEntry {
  id: string;
  name: string;
  outcome: ScanOutcome;
  at: string;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function Scanner() {
  const toast = useToast();

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false); // guards against duplicate reads of the same code
  const lastCodeRef = useRef<string>('');

  const [cameraOn, setCameraOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const verify = useCallback(
    async (code: string) => {
      setVerifying(true);
      try {
        const data = await api.post<ScanResult>('/scan/verify', { code });
        setResult(data);
        setHistory((current) =>
          [
            {
              id: `${Date.now()}-${Math.random()}`,
              name: data.invitation?.visitor.name ?? 'Unrecognised code',
              outcome: data.outcome,
              at: new Date().toISOString(),
            },
            ...current,
          ].slice(0, 8),
        );

        if (data.outcome === 'valid_for_check_in' || data.outcome === 'valid_for_check_out') {
          toast.success(data.message);
        } else {
          toast.warning(data.message);
        }
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : 'The code could not be verified.');
        setResult(null);
      } finally {
        setVerifying(false);
      }
    },
    [toast],
  );

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraOn(false);
    if (!instance) return;
    try {
      await instance.stop();
      instance.clear();
    } catch {
      /* the camera was already released */
    }
  }, []);

  async function startCamera() {
    if (scannerRef.current || starting) return;
    setStarting(true);
    setCameraError(null);

    try {
      const instance = new Html5Qrcode(READER_ID, { verbose: false });
      scannerRef.current = instance;

      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          // Ignore repeats of the code currently on screen.
          if (busyRef.current || decodedText === lastCodeRef.current) return;
          busyRef.current = true;
          lastCodeRef.current = decodedText;

          void verify(decodedText).finally(() => {
            busyRef.current = false;
            // Allow the same badge again after a pause, so one pass can be used
            // for the check-in and then the check-out.
            window.setTimeout(() => {
              lastCodeRef.current = '';
            }, 2500);
          });
        },
        () => {
          /* per-frame decode misses are expected; ignore them */
        },
      );

      setCameraOn(true);
    } catch (err) {
      scannerRef.current = null;
      const raw =
        err instanceof Error ? err.message : 'the camera could not be started on this device';
      const message = raw.replace(/\.\s*$/, ''); // avoid "device.." when joining sentences
      setCameraError(
        /permission|notallowed|denied/i.test(message)
          ? 'Camera permission was denied. Allow camera access in the browser, or use manual entry below.'
          : `Camera unavailable: ${message}. Manual entry below still works.`,
      );
    } finally {
      setStarting(false);
    }
  }

  // Always release the camera when leaving the page.
  useEffect(() => () => void stopCamera(), [stopCamera]);

  async function handleManualSubmit(event: FormEvent) {
    event.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    await verify(code);
    setManualCode('');
  }

  async function runAction(action: 'check-in' | 'check-out') {
    const invitation = result?.invitation;
    if (!invitation) return;

    setActionBusy(true);
    try {
      const data = await api.post<{ invitation: Invitation; message: string }>(`/scan/${action}`, {
        invitationId: invitation.id,
      });
      toast.success(data.message);
      setResult({
        outcome: action === 'check-in' ? 'valid_for_check_out' : 'already_completed',
        message:
          action === 'check-in'
            ? 'Checked in. Scan the same pass again on departure.'
            : 'Visit complete.',
        invitation: data.invitation,
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'The action could not be completed.');
    } finally {
      setActionBusy(false);
    }
  }

  const invitation = result?.invitation ?? null;
  const meta = result ? OUTCOME[result.outcome] : null;
  const ToneIcon = meta ? TONE_ICON[meta.tone] : null;

  return (
    <div className="stack">
      <header className="page__header">
        <h1>Entrance scanner</h1>
        <p className="page__description">
          Hold the visitor's QR pass inside the frame. The portal confirms whether the invitation is
          valid before you record an arrival or departure.
        </p>
      </header>

      <div className="scanner-layout">
        <Card
          title="Camera"
          subtitle={cameraOn ? 'Reading codes' : 'Stopped'}
          actions={
            cameraOn ? (
              <Button size="sm" onClick={() => void stopCamera()}>
                Stop
              </Button>
            ) : (
              <Button
                size="sm"
                variant="accent"
                loading={starting}
                onClick={startCamera}
                icon={<IconCamera size={15} />}
              >
                Start camera
              </Button>
            )
          }
        >
          <div className="scanner__viewport">
            <div id={READER_ID} style={{ width: '100%', height: '100%' }} />

            {!cameraOn && !starting && (
              <div className="scanner__idle">
                <div className="scanner__idle-icon">
                  <IconScan size={20} />
                </div>
                <p>Camera is off.</p>
                <p style={{ marginTop: 6, opacity: 0.7 }}>
                  Browsers allow camera access on HTTPS or localhost only.
                </p>
              </div>
            )}

            {cameraOn && (
              <div className="scanner__reticle" aria-hidden="true">
                <div className="scanner__reticle-box">
                  <span className="scanner__corner scanner__corner--tl" />
                  <span className="scanner__corner scanner__corner--tr" />
                  <span className="scanner__corner scanner__corner--bl" />
                  <span className="scanner__corner scanner__corner--br" />
                </div>
              </div>
            )}
          </div>

          {cameraOn && (
            <p className="scanner__status">
              <span className="scanner__live-dot">
                <IconDot size={7} />
              </span>
              Live — codes are read automatically
            </p>
          )}

          {cameraError && (
            <div style={{ marginTop: 'var(--space-3)' }}>
              <Alert tone="warning">{cameraError}</Alert>
            </div>
          )}

          <form onSubmit={handleManualSubmit} style={{ marginTop: 'var(--space-4)' }}>
            <div className="field">
              <label className="field__label" htmlFor="manualCode">
                Manual entry
              </label>
              <div className="row">
                <input
                  id="manualCode"
                  className="input"
                  value={manualCode}
                  onChange={(event) => setManualCode(event.target.value)}
                  placeholder="Invitation token or pass link"
                />
                <Button
                  type="submit"
                  variant="primary"
                  loading={verifying}
                  disabled={!manualCode.trim()}
                >
                  Verify
                </Button>
              </div>
              <span className="field__hint">
                For when the camera is unavailable or the code will not read.
              </span>
            </div>
          </form>
        </Card>

        <div className="stack stack--tight">
          <Card title="Verification">
            {!result || !meta ? (
              <div className="empty-state">
                <div className="empty-state__icon">
                  <IconScan size={20} />
                </div>
                <p className="empty-state__title">Waiting for a scan</p>
                <p className="text-small">Visitor details appear here once a code is read.</p>
              </div>
            ) : (
              <div className="verify">
                {/* The banner is the one place a security officer must notice a
                    change from across the desk, so it is the one place that
                    animates - keyed on the outcome so every scan replays it. */}
                <motion.div
                  key={`${result.outcome}-${invitation?.status ?? ''}`}
                  className={`verify__banner verify__banner--${meta.tone}`}
                  initial={{ opacity: 0.4, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                >
                  <span className="verify__icon">{ToneIcon && <ToneIcon size={16} />}</span>
                  <div>
                    <p className="verify__headline">{meta.headline}</p>
                    <p className="verify__sub">{result.message}</p>
                  </div>
                </motion.div>

                {invitation ? (
                  <div className="verify__body">
                    <div className="verify__visitor">
                      <span className="verify__avatar">{initials(invitation.visitor.name)}</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <p className="verify__name">{invitation.visitor.name}</p>
                        <p className="verify__org">
                          {invitation.visitor.organization ?? invitation.visitor.phone}
                        </p>
                      </div>
                      <StatusBadge status={invitation.status} />
                    </div>

                    <div className="detail-list">
                      <DetailItem label="Purpose">{invitation.purpose}</DetailItem>
                      <DetailItem label="Host">{invitation.hostName ?? '—'}</DetailItem>
                      <DetailItem label="Visit date">{formatDate(invitation.visitDate)}</DetailItem>
                      <DetailItem label="Valid until">
                        {formatDateTime(invitation.validUntil)}
                      </DetailItem>
                      <DetailItem label="Checked in">
                        {formatDateTime(invitation.visit.checkInTime)}
                      </DetailItem>
                      <DetailItem label="Checked out">
                        {formatDateTime(invitation.visit.checkOutTime)}
                      </DetailItem>
                    </div>

                    <div className="verify__actions">
                      {result.outcome === 'valid_for_check_in' && (
                        <Button
                          variant="accent"
                          loading={actionBusy}
                          onClick={() => runAction('check-in')}
                        >
                          Record check-in
                        </Button>
                      )}
                      {result.outcome === 'valid_for_check_out' && (
                        <Button
                          variant="primary"
                          loading={actionBusy}
                          onClick={() => runAction('check-out')}
                        >
                          Record check-out
                        </Button>
                      )}
                      <Link className="btn btn--ghost" to={`/invitations/${invitation.id}`}>
                        Open record
                      </Link>
                      <div className="spacer" />
                      <Button variant="ghost" onClick={() => setResult(null)}>
                        Clear
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="verify__body">
                    <p className="text-small text-muted">
                      No invitation matches this code. Ask the visitor for the pass link that was
                      sent to them, or contact the administrator to issue a new invitation.
                    </p>
                    <div className="verify__actions">
                      <Button variant="ghost" onClick={() => setResult(null)}>
                        Clear
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>

          {history.length > 0 && (
            <Card title="This session" subtitle={`${history.length} scan${history.length === 1 ? '' : 's'}`}>
              {history.map((entry) => (
                <div className="scan-history__item" key={entry.id}>
                  <span
                    className="scan-history__dot"
                    style={{ color: TONE_COLOR[OUTCOME[entry.outcome].tone] }}
                  >
                    <IconDot size={7} />
                  </span>
                  <span className="truncate" style={{ flex: 1 }}>
                    {entry.name}
                  </span>
                  <span className="text-tiny text-muted">{OUTCOME[entry.outcome].headline}</span>
                  <span className="text-tiny scan-history__time">{formatTime(entry.at)}</span>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
