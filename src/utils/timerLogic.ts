import type { ClassroomTimerState, TimerMode } from '../types';

export const DEFAULT_TIMER_DURATION_MS = 5 * 60 * 1000; // 5 minutes

export const DEFAULT_TIMER_STATE: ClassroomTimerState = {
  visible: false,
  mode: 'countdown',
  running: false,
  durationMs: DEFAULT_TIMER_DURATION_MS,
  accumulatedMs: 0,
  startedAt: null,
  autoLockOnExpire: false,
  runId: 0,
};

export type TimerUrgency = 'normal' | 'warning' | 'critical' | 'expired';

export interface TimerDisplayMetrics {
  elapsedMs: number;
  displayMs: number;
  formatted: string;
  progressFraction: number;
  isExpired: boolean;
  urgency: TimerUrgency;
}

/**
 * Formats milliseconds into `MM:SS` (or `H:MM:SS` when >= 1 hour).
 * Countdown rounds up fractional seconds so `5:00` doesn't flash `4:59` immediately,
 * while stopwatch floors elapsed milliseconds cleanly.
 */
export function formatTimerMs(ms: number, mode: TimerMode): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds =
    mode === 'countdown'
      ? Math.ceil(safeMs / 1000)
      : Math.floor(safeMs / 1000);

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Computes deterministic elapsed/remaining display values at `nowMs`.
 */
export function computeTimerDisplay(
  timer: ClassroomTimerState,
  nowMs: number
): TimerDisplayMetrics {
  const activeDelta =
    timer.running && timer.startedAt !== null
      ? Math.max(0, nowMs - timer.startedAt)
      : 0;
  const elapsedMs = Math.max(0, timer.accumulatedMs + activeDelta);

  if (timer.mode === 'countup') {
    return {
      elapsedMs,
      displayMs: elapsedMs,
      formatted: formatTimerMs(elapsedMs, 'countup'),
      progressFraction: 1,
      isExpired: false,
      urgency: 'normal',
    };
  }

  const targetMs = Math.max(1000, timer.durationMs);
  const remainingMs = Math.max(0, targetMs - elapsedMs);
  const isExpired = remainingMs === 0;
  const urgency: TimerUrgency = isExpired
    ? 'expired'
    : remainingMs <= 10_000
      ? 'critical'
      : remainingMs <= 30_000
        ? 'warning'
        : 'normal';

  return {
    elapsedMs,
    displayMs: remainingMs,
    formatted: formatTimerMs(remainingMs, 'countdown'),
    progressFraction: Math.max(0, Math.min(1, remainingMs / targetMs)),
    isExpired,
    urgency,
  };
}

/**
 * Produces the next state when switching play/pause.
 */
export function toggleTimerRunning(
  timer: ClassroomTimerState,
  nowMs: number
): ClassroomTimerState {
  if (timer.running) {
    const activeDelta =
      timer.startedAt !== null ? Math.max(0, nowMs - timer.startedAt) : 0;
    return {
      ...timer,
      running: false,
      accumulatedMs: timer.accumulatedMs + activeDelta,
      startedAt: null,
    };
  }

  // Starting an already-expired countdown automatically resets it to full duration
  const shouldRestartExpired =
    timer.mode === 'countdown' && timer.accumulatedMs >= timer.durationMs;

  return {
    ...timer,
    visible: true,
    running: true,
    accumulatedMs: shouldRestartExpired ? 0 : timer.accumulatedMs,
    startedAt: nowMs,
    runId: shouldRestartExpired || timer.accumulatedMs === 0
      ? timer.runId + 1
      : timer.runId,
  };
}

/**
 * Validates and fills defaults for an incoming ClassroomTimerState patch/payload.
 */
export function sanitizeTimerState(
  raw: unknown,
  fallback: ClassroomTimerState = DEFAULT_TIMER_STATE
): ClassroomTimerState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;
  const mode: TimerMode =
    obj.mode === 'countup' || obj.mode === 'countdown'
      ? obj.mode
      : fallback.mode;
  const durationMs =
    typeof obj.durationMs === 'number' && Number.isFinite(obj.durationMs)
      ? Math.max(1000, Math.min(12 * 3600 * 1000, Math.round(obj.durationMs)))
      : fallback.durationMs;
  const accumulatedMs =
    typeof obj.accumulatedMs === 'number' && Number.isFinite(obj.accumulatedMs)
      ? Math.max(0, Math.round(obj.accumulatedMs))
      : fallback.accumulatedMs;
  const running =
    typeof obj.running === 'boolean' ? obj.running : fallback.running;
  const startedAt =
    running && typeof obj.startedAt === 'number' && Number.isFinite(obj.startedAt)
      ? obj.startedAt
      : running
        ? Date.now()
        : null;

  return {
    visible: typeof obj.visible === 'boolean' ? obj.visible : fallback.visible,
    mode,
    running,
    durationMs,
    accumulatedMs,
    startedAt,
    autoLockOnExpire:
      typeof obj.autoLockOnExpire === 'boolean'
        ? obj.autoLockOnExpire
        : fallback.autoLockOnExpire,
    runId:
      typeof obj.runId === 'number' && Number.isFinite(obj.runId)
        ? Math.max(0, Math.round(obj.runId))
        : fallback.runId,
  };
}

/**
 * Plays a gentle two-tone chime via Web Audio API when countdown reaches 00:00.
 */
export function playTimerChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq: number, startOffset: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.18, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur);
    };

    playNote(880, 0, 0.28);
    playNote(1174.66, 0.18, 0.42);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore Web Audio blocks when page lacks user gesture
  }
}
