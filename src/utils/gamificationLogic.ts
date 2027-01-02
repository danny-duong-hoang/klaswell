import type { ParticipantInfo } from '../types';
import { getStudentTrophyLeaderboard } from './classroomFeedbackLogic';

export interface MascotEvolution {
  tier: 0 | 1 | 2 | 3;
  title: string;
  hasGradCap: boolean;
  hasStarGlasses: boolean;
  hasGoldenCrown: boolean;
  nextMilestone: number | null;
}

/**
 * Resolves the student mascot's evolution stage and unlocked accessories
 * from their current trophy count.
 */
export function getMascotEvolution(rawTrophies: number): MascotEvolution {
  const trophies =
    Number.isFinite(rawTrophies) && rawTrophies > 0 ? Math.trunc(rawTrophies) : 0;

  if (trophies >= 10) {
    return {
      tier: 3,
      title: 'Cú Hoàng Kim',
      hasGradCap: true,
      hasStarGlasses: true,
      hasGoldenCrown: true,
      nextMilestone: null,
    };
  }
  if (trophies >= 5) {
    return {
      tier: 2,
      title: 'Cú Siêu Sao',
      hasGradCap: true,
      hasStarGlasses: true,
      hasGoldenCrown: false,
      nextMilestone: 10,
    };
  }
  if (trophies >= 3) {
    return {
      tier: 1,
      title: 'Cú Học Giả',
      hasGradCap: true,
      hasStarGlasses: false,
      hasGoldenCrown: false,
      nextMilestone: 5,
    };
  }
  return {
    tier: 0,
    title: 'Cú Tập Sự',
    hasGradCap: false,
    hasStarGlasses: false,
    hasGoldenCrown: false,
    nextMilestone: 3,
  };
}

export interface PodiumEntry {
  rank: 1 | 2 | 3;
  student: ParticipantInfo;
}

/**
 * Returns the Top 3 students ordered by trophy count descending for the Class Podium.
 */
export function buildPodiumEntries(
  participants: ParticipantInfo[]
): PodiumEntry[] {
  const ranked = getStudentTrophyLeaderboard(participants).slice(0, 3);
  return ranked.map((student, idx) => ({
    rank: (idx + 1) as 1 | 2 | 3,
    student,
  }));
}

/**
 * Computes the clockwise target rotation (in degrees) so the top pointer (0 deg)
 * lands squarely on the center of slice `winnerIndex`.
 */
export function computeWheelTargetAngle(
  winnerIndex: number,
  totalSlices: number,
  currentAngleDeg = 0,
  extraSpins = 5
): number {
  const safeTotal = Math.max(1, Math.trunc(totalSlices));
  const safeIdx =
    ((Math.trunc(winnerIndex) % safeTotal) + safeTotal) % safeTotal;
  const sliceDeg = 360 / safeTotal;
  const centerAngle = (safeIdx + 0.5) * sliceDeg;
  const desiredMod = (360 - centerAngle) % 360;
  const currentMod = ((currentAngleDeg % 360) + 360) % 360;
  const deltaMod = (desiredMod - currentMod + 360) % 360;
  const spins = Math.max(1, Math.trunc(extraSpins));
  return currentAngleDeg + spins * 360 + deltaMod;
}

/**
 * Maps a die value (1..6) to the Euler angles (radians) that rotate a BoxGeometry
 * whose faces are mapped as (+X=2, -X=5, +Y=3, -Y=4, +Z=1, -Z=6) so that the
 * target face points straight at the +Z camera.
 */
export function getDiceFaceRotation(rawValue: number): { x: number; y: number } {
  const clamped = Number.isFinite(rawValue)
    ? Math.max(1, Math.min(6, Math.trunc(rawValue)))
    : 1;
  const halfPi = Math.PI / 2;

  switch (clamped) {
    case 1:
      return { x: 0, y: 0 };
    case 2:
      return { x: 0, y: -halfPi };
    case 3:
      return { x: halfPi, y: 0 };
    case 4:
      return { x: -halfPi, y: 0 };
    case 5:
      return { x: 0, y: halfPi };
    case 6:
      return { x: 0, y: Math.PI };
    default:
      return { x: 0, y: 0 };
  }
}

/**
 * Lazily loads `canvas-confetti` and fires celebratory bursts.
 * Safely no-ops when disabled, in SSR/jsdom, or when user prefers reduced motion.
 */
export function fireCelebrationConfetti(
  style: 'trophy' | 'podium' | 'winner',
  enabled: boolean
): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
  } catch {
    // Ignore matchMedia issues
  }

  void import('canvas-confetti')
    .then((mod) => {
      const confetti = mod.default;
      if (typeof confetti !== 'function') return;

      if (style === 'trophy') {
        confetti({
          particleCount: 55,
          spread: 68,
          origin: { x: 0.5, y: 0.32 },
          colors: ['#facc15', '#f59e0b', '#38bdf8', '#4ade80', '#f472b6'],
          disableForReducedMotion: true,
        });
        return;
      }

      if (style === 'winner') {
        confetti({
          particleCount: 70,
          spread: 80,
          origin: { x: 0.5, y: 0.45 },
          colors: ['#f59e0b', '#2563eb', '#10b981', '#ec4899', '#8b5cf6'],
          disableForReducedMotion: true,
        });
        return;
      }

      // Podium dual-cannon celebration
      confetti({
        particleCount: 65,
        angle: 60,
        spread: 65,
        origin: { x: 0.12, y: 0.65 },
        colors: ['#facc15', '#f59e0b', '#3b82f6', '#10b981'],
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: 65,
        angle: 120,
        spread: 65,
        origin: { x: 0.88, y: 0.65 },
        colors: ['#facc15', '#f59e0b', '#ec4899', '#8b5cf6'],
        disableForReducedMotion: true,
      });
    })
    .catch(() => {
      // Ignore dynamic import failures
    });
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}

export function playDiceRollSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + 0.01;
    const taps = [0, 0.09, 0.19, 0.31, 0.45, 0.62];
    taps.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(180 + (idx % 3) * 70, t0 + offset);
      gain.gain.setValueAtTime(0.0001, t0 + offset);
      gain.gain.exponentialRampToValueAtTime(0.06, t0 + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + offset);
      osc.stop(t0 + offset + 0.07);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 950);
  } catch {
    // Ignore audio errors
  }
}

export function playFanfareSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51]; // C5 E5 G5 C6 E6
    const startAt = ctx.currentTime + 0.02;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = startAt + idx * 0.08;
      const t1 = t0 + 0.34;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.14, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.03);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1100);
  } catch {
    // Ignore audio errors
  }
}
