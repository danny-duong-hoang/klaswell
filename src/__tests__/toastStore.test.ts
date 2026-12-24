import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_VISIBLE_TOASTS,
  clearAllToasts,
  dismissToast,
  getDefaultToastDurationSec,
  getToastsSnapshot,
  normalizeToastDurationSec,
  pushToast,
  setDefaultToastDurationSec,
} from '../utils/toastStore';

describe('toastStore', () => {
  beforeEach(() => {
    clearAllToasts();
    setDefaultToastDurationSec(3);
  });

  it('normalizes toast duration seconds safely including sticky mode (0)', () => {
    expect(normalizeToastDurationSec(undefined)).toBe(3);
    expect(normalizeToastDurationSec(0)).toBe(0);
    expect(normalizeToastDurationSec(-2)).toBe(0);
    expect(normalizeToastDurationSec(5.4)).toBe(5);
    expect(normalizeToastDurationSec(99)).toBe(30);
  });

  it('pushes toasts using configured default duration and deduplicates active identical messages', () => {
    setDefaultToastDurationSec(8);
    expect(getDefaultToastDurationSec()).toBe(8);

    const id1 = pushToast({ message: 'Đã đồng bộ', variant: 'success' });
    const id2 = pushToast({ message: 'Đã đồng bộ', variant: 'success' });
    expect(id1).toBe(id2);
    expect(getToastsSnapshot()).toHaveLength(1);
    expect(getToastsSnapshot()[0]).toMatchObject({
      message: 'Đã đồng bộ',
      variant: 'success',
      durationSec: 8,
    });

    dismissToast(id1);
    expect(getToastsSnapshot()).toHaveLength(0);
  });

  it('caps visible toasts to MAX_VISIBLE_TOASTS', () => {
    for (let i = 1; i <= MAX_VISIBLE_TOASTS + 3; i++) {
      pushToast({ message: `Toast ${i}`, variant: 'info' });
    }
    const items = getToastsSnapshot();
    expect(items).toHaveLength(MAX_VISIBLE_TOASTS);
    expect(items[0].message).toBe('Toast 4');
    expect(items[items.length - 1].message).toBe(`Toast ${MAX_VISIBLE_TOASTS + 3}`);
  });
});
