import type { ParticipantInfo } from '../types';

/**
 * Returns student participants who currently have their hand raised,
 * ordered earliest-first by `handRaisedAt` so teachers can assist in order.
 */
export function getRaisedHandStudents(
  participants: ParticipantInfo[]
): ParticipantInfo[] {
  return participants
    .filter((p) => p.role === 'student' && p.handRaisedAt != null)
    .sort((a, b) => (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0));
}

/**
 * Normalizes a trophy delta to an integer within [-10, 10] (defaults to +1).
 */
export function sanitizeTrophyDelta(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  const rounded = Math.trunc(raw);
  if (rounded === 0) return 0;
  return Math.max(-10, Math.min(10, rounded));
}

/**
 * Applies a trophy delta while ensuring trophy totals never drop below 0.
 */
export function applyTrophyDelta(currentCount: number, delta: number): number {
  const safeCurrent =
    Number.isFinite(currentCount) && currentCount > 0
      ? Math.trunc(currentCount)
      : 0;
  return Math.max(0, safeCurrent + Math.trunc(delta));
}

/**
 * Sorts students by trophies descending, then online status, then name.
 */
export function getStudentTrophyLeaderboard(
  participants: ParticipantInfo[]
): ParticipantInfo[] {
  return participants
    .filter((p) => p.role === 'student')
    .sort((a, b) => {
      const diff = (b.trophiesCount ?? 0) - (a.trophiesCount ?? 0);
      if (diff !== 0) return diff;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.name.localeCompare(b.name, 'vi');
    });
}

/**
 * Plays a short, pleasant Web Audio chime when a student receives a trophy.
 * Safe no-op in environments without Web Audio support or blocked autoplay.
 */
export function playTrophyChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 -> E5 -> G5 -> C6
    const startAt = ctx.currentTime + 0.02;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startAt + idx * 0.075);

      const t0 = startAt + idx * 0.075;
      const t1 = t0 + 0.22;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.14, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio restriction errors
  }
}
