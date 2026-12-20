import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { IconCopy, IconDownload, IconExternal, IconQr } from '../components/Icons';
import { QrCode, downloadQrCanvas } from '../components/QrCode';
import { Alert, Button, Card, DetailItem } from '../components/ui';
import { useToast } from '../context/ToastContext';
import type { Invitation } from '../types';
import { formatDate, todayInputValue } from '../utils/format';
import '../styles/pages/invitation.css';

interface FormState {
  visitorName: string;
  visitorPhone: string;
  visitorEmail: string;
  visitorOrganization: string;
  purpose: string;
  hostName: string;
  department: string;
  visitDate: string;
  validFrom: string;
  validUntil: string;
  notes: string;
}

const EMPTY_FORM: FormState = {
  visitorName: '',
  visitorPhone: '',
  visitorEmail: '',
  visitorOrganization: '',
  purpose: '',
  hostName: '',
  department: '',
  visitDate: todayInputValue(),
  validFrom: '',
  validUntil: '',
  notes: '',
};

/** `datetime-local` gives a value without a timezone; treat it as local time. */
function toIso(localValue: string): string {
  if (!localValue) return '';
  const date = new Date(localValue);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

export function CreateInvitation() {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [created, setCreated] = useState<Invitation | null>(null);
  const qrWrapRef = useRef<HTMLDivElement>(null);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        ...form,
        validFrom: toIso(form.validFrom),
        validUntil: toIso(form.validUntil),
      };
      const data = await api.post<{ invitation: Invitation }>('/invitations', payload);
      setCreated(data.invitation);
      setForm(EMPTY_FORM);
      toast.success(`Invitation created for ${data.invitation.visitor.name}.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const apiError =
        err instanceof ApiError
          ? err
          : new ApiError(0, 'error', 'The invitation could not be created.');
      setError(apiError);
      toast.error(apiError.message);
    } finally {
      setSubmitting(false);
    }
  }

  function copyLink() {
    if (!created) return;
    navigator.clipboard
      .writeText(created.qrPayload)
      .then(() => toast.success('Invitation link copied to the clipboard.'))
      .catch(() => toast.error('The link could not be copied.'));
  }

  function downloadQr() {
    const canvas = qrWrapRef.current?.querySelector('canvas');
    if (!created || !canvas) return;
    const safeName = created.visitor.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    downloadQrCanvas(canvas, `invitation-${created.id}-${safeName}.png`);
    toast.success('QR code image downloaded.');
  }

  const err = (field: string) => error?.fieldError(field);

  return (
    <>
      <div className="stack">
        <header className="page__header">
          <h1>New invitation</h1>
          <p className="page__description">
            Register the visitor and the visit. The pass is generated on save and can be sent to the
            visitor before they arrive.
          </p>
        </header>

        {created && (
          <Alert tone="success">
            Invitation <strong>#{created.id}</strong> created for{' '}
            <strong>{created.visitor.name}</strong> on {formatDate(created.visitDate)}.{' '}
            <Link to={`/invitations/${created.id}`}>Open the full record →</Link>
          </Alert>
        )}

        {error && error.fields.length === 0 && <Alert tone="error">{error.message}</Alert>}

        <div className="invite-layout">
          <Card title="Visit information" subtitle="Fields marked with * are required">
            <form onSubmit={handleSubmit} noValidate>
              <div className="form-section">
                <p className="form-section__title">Visitor</p>
                <div className="form-grid">
                  <div className="field">
                    <label className="field__label" htmlFor="visitorName">
                      Full name<span className="field__required">*</span>
                    </label>
                    <input
                      id="visitorName"
                      className={`input ${err('visitorName') ? 'has-error' : ''}`}
                      value={form.visitorName}
                      onChange={(e) => update('visitorName', e.target.value)}
                      placeholder="e.g. Ahmed Al Rashdi"
                      required
                    />
                    {err('visitorName') && <span className="field__error">{err('visitorName')}</span>}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="visitorPhone">
                      Phone number<span className="field__required">*</span>
                    </label>
                    <input
                      id="visitorPhone"
                      className={`input ${err('visitorPhone') ? 'has-error' : ''}`}
                      value={form.visitorPhone}
                      onChange={(e) => update('visitorPhone', e.target.value)}
                      placeholder="+1 555 123 4567"
                      required
                    />
                    {err('visitorPhone') ? (
                      <span className="field__error">{err('visitorPhone')}</span>
                    ) : (
                      <span className="field__hint">
                        Used to recognise returning visitors automatically.
                      </span>
                    )}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="visitorEmail">
                      Email address
                    </label>
                    <input
                      id="visitorEmail"
                      type="email"
                      className={`input ${err('visitorEmail') ? 'has-error' : ''}`}
                      value={form.visitorEmail}
                      onChange={(e) => update('visitorEmail', e.target.value)}
                      placeholder="visitor@example.com"
                    />
                    {err('visitorEmail') && (
                      <span className="field__error">{err('visitorEmail')}</span>
                    )}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="visitorOrganization">
                      Organization
                    </label>
                    <input
                      id="visitorOrganization"
                      className="input"
                      value={form.visitorOrganization}
                      onChange={(e) => update('visitorOrganization', e.target.value)}
                      placeholder="e.g. Acme Corp"
                    />
                  </div>
                </div>
              </div>

              <div className="form-section">
                <p className="form-section__title">Visit</p>
                <div className="form-grid">
                  <div className="field field--full">
                    <label className="field__label" htmlFor="purpose">
                      Purpose of visit<span className="field__required">*</span>
                    </label>
                    <input
                      id="purpose"
                      className={`input ${err('purpose') ? 'has-error' : ''}`}
                      value={form.purpose}
                      onChange={(e) => update('purpose', e.target.value)}
                      placeholder="e.g. Quarterly supplier review meeting"
                      required
                    />
                    {err('purpose') && <span className="field__error">{err('purpose')}</span>}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="hostName">
                      Host / person being visited
                    </label>
                    <input
                      id="hostName"
                      className="input"
                      value={form.hostName}
                      onChange={(e) => update('hostName', e.target.value)}
                      placeholder="e.g. Dr. Salma Al Riyami"
                    />
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="department">
                      Department
                    </label>
                    <input
                      id="department"
                      className="input"
                      value={form.department}
                      onChange={(e) => update('department', e.target.value)}
                      placeholder="e.g. IT Department"
                    />
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="visitDate">
                      Visit date<span className="field__required">*</span>
                    </label>
                    <input
                      id="visitDate"
                      type="date"
                      className={`input ${err('visitDate') ? 'has-error' : ''}`}
                      value={form.visitDate}
                      onChange={(e) => update('visitDate', e.target.value)}
                      required
                    />
                    {err('visitDate') && <span className="field__error">{err('visitDate')}</span>}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="validFrom">
                      Valid from
                    </label>
                    <input
                      id="validFrom"
                      type="datetime-local"
                      className="input"
                      value={form.validFrom}
                      onChange={(e) => update('validFrom', e.target.value)}
                    />
                    <span className="field__hint">Leave empty for the whole visit day.</span>
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="validUntil">
                      Expires at
                    </label>
                    <input
                      id="validUntil"
                      type="datetime-local"
                      className="input"
                      value={form.validUntil}
                      onChange={(e) => update('validUntil', e.target.value)}
                    />
                    <span className="field__hint">
                      After this moment the QR code stops being accepted.
                    </span>
                  </div>

                  <div className="field field--full">
                    <label className="field__label" htmlFor="notes">
                      Internal notes
                    </label>
                    <textarea
                      id="notes"
                      className="textarea"
                      value={form.notes}
                      onChange={(e) => update('notes', e.target.value)}
                      placeholder="Optional — visible to staff only, never printed on the visitor pass."
                    />
                  </div>
                </div>
              </div>

              <div className="form-actions" style={{ marginTop: 'var(--space-5)' }}>
                <Button type="submit" variant="primary" loading={submitting}>
                  {submitting ? 'Saving…' : 'Create invitation'}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setForm(EMPTY_FORM);
                    setError(null);
                  }}
                  disabled={submitting}
                >
                  Clear
                </Button>
              </div>
            </form>
          </Card>

          <Card title="Visitor pass" subtitle={created ? `Invitation #${created.id}` : undefined}>
            {created ? (
              <div className="qr-panel" ref={qrWrapRef}>
                <div className="qr-panel__frame">
                  <QrCode value={created.qrPayload} size={196} />
                </div>
                <p className="qr-panel__token mono">{created.qrToken}</p>

                <div className="qr-panel__actions">
                  <Button size="sm" onClick={downloadQr} icon={<IconDownload size={15} />}>
                    PNG
                  </Button>
                  <Button size="sm" onClick={copyLink} icon={<IconCopy size={15} />}>
                    Copy link
                  </Button>
                  <Link className="btn btn--sm" to={`/invitations/${created.id}`}>
                    <IconExternal size={15} />
                    Record
                  </Link>
                </div>

                <div
                  className="detail-list"
                  style={{ marginTop: 'var(--space-5)', textAlign: 'left' }}
                >
                  <DetailItem label="Visitor">{created.visitor.name}</DetailItem>
                  <DetailItem label="Visit date">{formatDate(created.visitDate)}</DetailItem>
                </div>
              </div>
            ) : (
              <div className="qr-placeholder">
                <IconQr size={30} />
                <p className="text-small">
                  The pass appears here once the invitation has been saved.
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
