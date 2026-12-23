import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMER_STATE,
  computeTimerDisplay,
  formatTimerMs,
  sanitizeTimerState,
  toggleTimerRunning,
} from '../utils/timerLogic';
import type { ClassroomTimerState } from '../types';

describe('Classroom Timer math, formatting & state transitions', () => {
  it('formats countdown (ceil) and countup (floor) into MM:SS and H:MM:SS', () => {
    expect(formatTimerMs(300_000, 'countdown')).toBe('05:00');
    expect(formatTimerMs(299_100, 'countdown')).toBe('05:00');
    expect(formatTimerMs(9_001, 'countdown')).toBe('00:10');
    expect(formatTimerMs(0, 'countdown')).toBe('00:00');

    expect(formatTimerMs(0, 'countup')).toBe('00:00');
    expect(formatTimerMs(65_900, 'countup')).toBe('01:05');
    expect(formatTimerMs(3_665_000, 'countup')).toBe('1:01:05');
  });

  it('computes countdown remaining time, urgency thresholds, and expiry accurately', () => {
    const runningTimer: ClassroomTimerState = {
      ...DEFAULT_TIMER_STATE,
      visible: true,
      mode: 'countdown',
      running: true,
      durationMs: 60_000,
      accumulatedMs: 10_000,
      startedAt: 1_000_000,
      runId: 1,
    };

    // At +10s (total elapsed 20s -> 40s left): normal
    const normal = computeTimerDisplay(runningTimer, 1_010_000);
    expect(normal.displayMs).toBe(40_000);
    expect(normal.formatted).toBe('00:40');
    expect(normal.urgency).toBe('normal');
    expect(normal.isExpired).toBe(false);

    // At +25s (total elapsed 35s -> 25s left): warning (<= 30s)
    const warning = computeTimerDisplay(runningTimer, 1_025_000);
    expect(warning.displayMs).toBe(25_000);
    expect(warning.urgency).toBe('warning');

    // At +45s (total elapsed 55s -> 5s left): critical (<= 10s)
    const critical = computeTimerDisplay(runningTimer, 1_045_000);
    expect(critical.displayMs).toBe(5_000);
    expect(critical.urgency).toBe('critical');

    // At +55s (total elapsed 65s -> clamped to 0): expired
    const expired = computeTimerDisplay(runningTimer, 1_055_000);
    expect(expired.displayMs).toBe(0);
    expect(expired.formatted).toBe('00:00');
    expect(expired.urgency).toBe('expired');
    expect(expired.isExpired).toBe(true);
  });

  it('computes countup elapsed time smoothly without expiration', () => {
    const stopwatch: ClassroomTimerState = {
      ...DEFAULT_TIMER_STATE,
      visible: true,
      mode: 'countup',
      running: true,
      accumulatedMs: 30_000,
      startedAt: 500_000,
      runId: 1,
    };

    const res = computeTimerDisplay(stopwatch, 545_500);
    expect(res.elapsedMs).toBe(75_500);
    expect(res.formatted).toBe('01:15');
    expect(res.isExpired).toBe(false);
    expect(res.urgency).toBe('normal');
  });

  it('toggles play -> pause -> resume and restarts cleanly if expired', () => {
    const started = toggleTimerRunning(
      { ...DEFAULT_TIMER_STATE, durationMs: 60_000 },
      10_000
    );
    expect(started.running).toBe(true);
    expect(started.startedAt).toBe(10_000);
    expect(started.runId).toBe(1);

    const paused = toggleTimerRunning(started, 25_000);
    expect(paused.running).toBe(false);
    expect(paused.accumulatedMs).toBe(15_000);
    expect(paused.startedAt).toBeNull();

    const resumed = toggleTimerRunning(paused, 40_000);
    expect(resumed.running).toBe(true);
    expect(resumed.accumulatedMs).toBe(15_000);
    expect(resumed.startedAt).toBe(40_000);
    expect(resumed.runId).toBe(1);

    // Expired countdown restarts accumulatedMs back to 0 with a new runId
    const restarted = toggleTimerRunning(
      { ...paused, accumulatedMs: 60_000 },
      50_000
    );
    expect(restarted.accumulatedMs).toBe(0);
    expect(restarted.runId).toBe(2);
  });

  it('sanitizes incoming timer objects defensively', () => {
    const clean = sanitizeTimerState({
      visible: true,
      mode: 'countup',
      running: false,
      durationMs: 200, // clamped up to 1000
      accumulatedMs: -50, // clamped up to 0
      autoLockOnExpire: true,
      runId: 4,
    });
    expect(clean).toEqual({
      visible: true,
      mode: 'countup',
      running: false,
      durationMs: 1000,
      accumulatedMs: 0,
      startedAt: null,
      autoLockOnExpire: true,
      runId: 4,
    });
  });
});
