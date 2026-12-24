import React, { useEffect, useState, useSyncExternalStore } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import type { ToastItem, ToastVariant } from '../types';
import {
  dismissToast,
  getToastsSnapshot,
  subscribeToasts,
} from '../utils/toastStore';

function renderToastIcon(variant: ToastVariant) {
  switch (variant) {
    case 'success':
      return <CheckCircle2 size={18} />;
    case 'warning':
      return <AlertTriangle size={18} />;
    case 'error':
      return <AlertCircle size={18} />;
    case 'info':
    default:
      return <Info size={18} />;
  }
}

const ToastCard: React.FC<{ item: ToastItem }> = ({ item }) => {
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (item.durationSec <= 0 || isPaused) return;
    const timer = window.setTimeout(() => {
      dismissToast(item.id);
    }, item.durationSec * 1000);
    return () => window.clearTimeout(timer);
  }, [item.id, item.createdAt, item.durationSec, isPaused]);

  return (
    <div
      className={`toast-card is-${item.variant} ${isPaused ? 'is-paused' : ''}`}
      role={item.variant === 'error' ? 'alert' : 'status'}
      data-testid={`toast-${item.variant}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <span className="toast-card-icon">{renderToastIcon(item.variant)}</span>
      <span className="toast-card-message">{item.message}</span>
      <button
        type="button"
        className="toast-card-close"
        onClick={() => dismissToast(item.id)}
        aria-label="Đóng thông báo"
        title="Đóng"
      >
        <X size={14} />
      </button>

      {item.durationSec > 0 && (
        <span
          key={`${item.id}-${item.createdAt}`}
          className="toast-card-progress"
          style={{
            animationDuration: `${item.durationSec}s`,
            animationPlayState: isPaused ? 'paused' : 'running',
          }}
        />
      )}
    </div>
  );
};

export const ToastViewport: React.FC = () => {
  const items = useSyncExternalStore(subscribeToasts, getToastsSnapshot);

  if (items.length === 0) return null;

  return (
    <div
      className="toast-viewport"
      data-testid="toast-viewport"
      aria-live="polite"
    >
      {items.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </div>
  );
};
