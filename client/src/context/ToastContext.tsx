import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { IconAlert, IconCheck, IconClose, IconInfo } from '../components/Icons';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
  leaving: boolean;
}

interface ToastApi {
  notify: (message: string, tone?: ToastTone) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
}

const ToastContext = createContext<ToastApi | undefined>(undefined);

const ICONS = {
  success: IconCheck,
  error: IconClose,
  warning: IconAlert,
  info: IconInfo,
};

const VISIBLE_MS = 4000;
const EXIT_MS = 180;

/**
 * Global success / warning / error feedback (Usability requirement: Feedback).
 *
 * Exit is driven by a `leaving` flag rather than `<AnimatePresence>`: under
 * React StrictMode the presence-exit callback can fail to fire, which would
 * leave dismissed toasts stuck on screen forever.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<number[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current = [];
    },
    [],
  );

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, tone, message, leaving: false }]);

    timers.current.push(
      window.setTimeout(() => {
        setToasts((current) =>
          current.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)),
        );
      }, VISIBLE_MS),
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, VISIBLE_MS + EXIT_MS),
    );
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) =>
      current.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)),
    );
    timers.current.push(
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, EXIT_MS),
    );
  }, []);

  const value = useMemo<ToastApi>(
    () => ({
      notify,
      success: (message) => notify(message, 'success'),
      error: (message) => notify(message, 'error'),
      info: (message) => notify(message, 'info'),
      warning: (message) => notify(message, 'warning'),
    }),
    [notify],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((toast) => {
          const Glyph = ICONS[toast.tone];
          return (
            <button
              type="button"
              key={toast.id}
              className={`toast toast--${toast.tone}`}
              onClick={() => dismiss(toast.id)}
              style={{
                opacity: toast.leaving ? 0 : 1,
                transform: toast.leaving ? 'translateY(6px)' : 'none',
                transition: `opacity ${EXIT_MS}ms ease, transform ${EXIT_MS}ms ease`,
              }}
              title="Dismiss"
            >
              <span className="toast__icon">
                <Glyph size={15} />
              </span>
              <span className="toast__message">{toast.message}</span>
            </button>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside a <ToastProvider>');
  return context;
}
