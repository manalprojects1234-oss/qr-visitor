import { motion } from 'framer-motion';
import { useEffect } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import {
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconDot,
  IconInfo,
  IconList,
} from './Icons';
import type { InvitationStatus } from '../types';

/* -------------------------------------------------------------------------- */
/* Button                                                                      */
/* -------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'accent' | 'ghost' | 'danger' | 'danger-ghost' | 'neutral';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
  icon?: ReactNode;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'btn--primary',
  accent: 'btn--accent',
  ghost: 'btn--ghost',
  danger: 'btn--danger',
  'danger-ghost': 'btn--danger-ghost',
  neutral: '',
};

export function Button({
  variant = 'neutral',
  size = 'md',
  loading = false,
  block = false,
  icon,
  children,
  className = '',
  disabled,
  ...rest
}: ButtonProps) {
  const classes = [
    'btn',
    VARIANT_CLASS[variant],
    size === 'sm' ? 'btn--sm' : size === 'lg' ? 'btn--lg' : '',
    block ? 'btn--block' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button className={classes} disabled={disabled || loading} {...rest}>
      {loading ? <span className="btn__spinner" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Card                                                                        */
/* -------------------------------------------------------------------------- */

interface CardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  flush?: boolean;
  className?: string;
  children: ReactNode;
}

export function Card({ title, subtitle, actions, footer, flush, className = '', children }: CardProps) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card__header">
          <div>
            {title && <h2 className="card__title">{title}</h2>}
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="row">{actions}</div>}
        </header>
      )}
      <div className={`card__body ${flush ? 'card__body--flush' : ''}`}>{children}</div>
      {footer && <footer className="card__footer">{footer}</footer>}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Status badge                                                                */
/* -------------------------------------------------------------------------- */

const STATUS_LABEL: Record<InvitationStatus, string> = {
  pending: 'Pending',
  checked_in: 'On site',
  checked_out: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export function StatusBadge({ status }: { status: InvitationStatus | string }) {
  const key = (status in STATUS_LABEL ? status : 'expired') as InvitationStatus;
  return (
    <span className={`badge badge--${key}`}>
      <IconDot size={6} />
      {STATUS_LABEL[key]}
    </span>
  );
}

export function RolePill({ role }: { role: 'admin' | 'security' }) {
  return (
    <span className={`role-pill role-pill--${role}`}>{role === 'admin' ? 'Admin' : 'Security'}</span>
  );
}

/* -------------------------------------------------------------------------- */
/* Stat tile                                                                   */
/* -------------------------------------------------------------------------- */

interface StatProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  live?: boolean;
}

export function Stat({ label, value, hint, icon, live = false }: StatProps) {
  return (
    <article className={`stat ${live ? 'stat--live' : ''}`}>
      <p className="stat__label">
        {icon}
        {label}
      </p>
      <p className="stat__value">{value}</p>
      {hint && <p className="stat__hint">{hint}</p>}
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* Feedback states                                                             */
/* -------------------------------------------------------------------------- */

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="spinner-block">
      <span className="spinner" aria-hidden="true" />
      <span className="text-small">{label}</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon">{icon ?? <IconList size={20} />}</div>
      <p className="empty-state__title">{title}</p>
      {description && <p className="text-small">{description}</p>}
      {action && <div style={{ marginTop: 'var(--space-4)' }}>{action}</div>}
    </div>
  );
}

const ALERT_ICON = {
  info: IconInfo,
  error: IconAlert,
  success: IconCheck,
  warning: IconAlert,
};

export function Alert({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error' | 'success' | 'warning';
  children: ReactNode;
}) {
  const Glyph = ALERT_ICON[tone];
  return (
    <div className={`alert alert--${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <span className="alert__icon">
        <Glyph size={16} />
      </span>
      <div>{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Confirmation dialog                                                         */
/* -------------------------------------------------------------------------- */

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  // Escape closes the dialog, matching the click-outside affordance below.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="dialog-backdrop">
      {/* A real button rather than a click handler on the overlay div, so the
          dismiss affordance is reachable by keyboard and screen readers. */}
      <button
        type="button"
        className="dialog-backdrop__dismiss"
        aria-label={cancelLabel}
        onClick={onCancel}
      />

      {/* Motion is used sparingly and only where it carries meaning - here it
          ties the dialog to the control that opened it. */}
      <motion.div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, y: -6, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.13, ease: 'easeOut' }}
      >
        <div className="dialog__header">
          <h2>{title}</h2>
        </div>
        <div className="dialog__body">{message}</div>
        <div className="dialog__footer">
          <Button onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Pagination                                                                  */
/* -------------------------------------------------------------------------- */

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, totalPages, total, pageSize, onChange }: PaginationProps) {
  if (total === 0) return null;

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <div className="pagination">
      <p className="text-small text-muted tabular">
        {first}–{last} of {total}
      </p>
      <div className="pagination__pages">
        <Button
          size="sm"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          icon={<IconArrowLeft size={14} />}
          aria-label="Previous page"
        >
          Prev
        </Button>
        <span className="text-small text-muted tabular">
          {page} / {totalPages}
        </span>
        <Button size="sm" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>
          Next
          <IconArrowRight size={14} />
        </Button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Detail list                                                                 */
/* -------------------------------------------------------------------------- */

export function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="detail-item">
      <p className="detail-item__label">{label}</p>
      <div className="detail-item__value">{children ?? '—'}</div>
    </div>
  );
}

/** Kept as a plain wrapper: page-level entrance animation was removed on
 *  purpose — it delays content on every navigation for no informational gain. */
export function PageTransition({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
