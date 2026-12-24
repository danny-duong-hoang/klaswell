import type { ToastItem, ToastVariant } from '../types';

export const MAX_VISIBLE_TOASTS = 4;

export const TOAST_DURATION_OPTIONS: Array<{ label: string; value: number }> = [
  { label: '2s', value: 2 },
  { label: '3s', value: 3 },
  { label: '5s', value: 5 },
  { label: '8s', value: 8 },
  { label: 'Giữ luôn', value: 0 },
];

export function normalizeToastDurationSec(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return 3;
  }
  const rounded = Math.round(raw);
  if (rounded <= 0) return 0;
  return Math.min(30, Math.max(1, rounded));
}

let defaultToastDurationSec = 3;
let toasts: ToastItem[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((cb) => cb());
}

export function setDefaultToastDurationSec(seconds: number): void {
  defaultToastDurationSec = normalizeToastDurationSec(seconds);
}

export function getDefaultToastDurationSec(): number {
  return defaultToastDurationSec;
}

export function subscribeToasts(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getToastsSnapshot(): ToastItem[] {
  return toasts;
}

export function dismissToast(id: string): void {
  const next = toasts.filter((t) => t.id !== id);
  if (next.length !== toasts.length) {
    toasts = next;
    emit();
  }
}

export function clearAllToasts(): void {
  if (toasts.length === 0) return;
  toasts = [];
  emit();
}

export function pushToast(params: {
  message: string;
  variant?: ToastVariant;
  durationSec?: number;
}): string {
  const cleanMessage = params.message.trim();
  if (!cleanMessage) return '';

  const variant: ToastVariant = params.variant ?? 'info';
  const durationSec =
    params.durationSec !== undefined
      ? normalizeToastDurationSec(params.durationSec)
      : defaultToastDurationSec;

  // Deduplicate identical active message so rapid clicks refresh it cleanly instead of stacking duplicates
  const existing = toasts.find(
    (t) => t.message === cleanMessage && t.variant === variant
  );
  const id = existing?.id ?? `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const item: ToastItem = {
    id,
    message: cleanMessage,
    variant,
    durationSec,
    createdAt: Date.now(),
  };

  const withoutExisting = toasts.filter((t) => t.id !== id);
  toasts = [...withoutExisting, item].slice(-MAX_VISIBLE_TOASTS);
  emit();
  return id;
}
