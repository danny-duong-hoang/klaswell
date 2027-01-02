import { describe, expect, it } from 'vitest';
import type { ParticipantInfo } from '../types';
import {
  buildPodiumEntries,
  computeWheelTargetAngle,
  getDiceFaceRotation,
  getMascotEvolution,
} from '../utils/gamificationLogic';

function makeStudent(
  id: string,
  name: string,
  trophiesCount: number,
  online = true
): ParticipantInfo {
  return {
    id,
    name,
    role: 'student',
    online,
    currentPageIndex: 0,
    submittedAt: null,
    trophiesCount,
    updatedAt: 1000,
  };
}

describe('Gamification logic helpers', () => {
  it('evolves student mascot tiers and accessories across trophy milestones', () => {
    expect(getMascotEvolution(-2)).toMatchObject({
      tier: 0,
      hasGradCap: false,
      hasStarGlasses: false,
      hasGoldenCrown: false,
      nextMilestone: 3,
    });
    expect(getMascotEvolution(0).tier).toBe(0);
    expect(getMascotEvolution(2).tier).toBe(0);

    expect(getMascotEvolution(3)).toMatchObject({
      tier: 1,
      hasGradCap: true,
      hasStarGlasses: false,
      hasGoldenCrown: false,
      nextMilestone: 5,
    });
    expect(getMascotEvolution(5)).toMatchObject({
      tier: 2,
      hasGradCap: true,
      hasStarGlasses: true,
      hasGoldenCrown: false,
      nextMilestone: 10,
    });
    expect(getMascotEvolution(10)).toMatchObject({
      tier: 3,
      hasGradCap: true,
      hasStarGlasses: true,
      hasGoldenCrown: true,
      nextMilestone: null,
    });
  });

  it('builds top-3 podium entries sorted by trophies descending', () => {
    const participants: ParticipantInfo[] = [
      { ...makeStudent('t1', 'Teacher', 99), role: 'teacher' },
      makeStudent('s1', 'An', 4),
      makeStudent('s2', 'Bình', 9),
      makeStudent('s3', 'Chi', 6),
      makeStudent('s4', 'Dũng', 2),
    ];

    const podium = buildPodiumEntries(participants);
    expect(podium).toHaveLength(3);
    expect(podium.map((p) => [p.rank, p.student.id])).toEqual([
      [1, 's2'],
      [2, 's3'],
      [3, 's1'],
    ]);
  });

  it('computes clockwise lucky wheel target angle landing on winner slice center', () => {
    // 4 slices -> each 90deg. Slice 0 center = 45deg -> rotate 315deg to reach top (0deg)
    const angle0 = computeWheelTargetAngle(0, 4, 0, 5);
    expect(angle0).toBe(5 * 360 + 315);
    expect(((angle0 + 45) % 360 + 360) % 360).toBe(0);

    // Slice 2 center = 225deg -> rotate 135deg mod 360 from currentAngle
    const angle2 = computeWheelTargetAngle(2, 4, angle0, 4);
    expect(angle2).toBeGreaterThan(angle0 + 4 * 360 - 1);
    expect(((angle2 + 225) % 360 + 360) % 360).toBe(0);
  });

  it('returns deterministic Euler rotations for all 6 dice faces and clamps out-of-range values', () => {
    const halfPi = Math.PI / 2;
    expect(getDiceFaceRotation(1)).toEqual({ x: 0, y: 0 });
    expect(getDiceFaceRotation(2)).toEqual({ x: 0, y: -halfPi });
    expect(getDiceFaceRotation(3)).toEqual({ x: halfPi, y: 0 });
    expect(getDiceFaceRotation(4)).toEqual({ x: -halfPi, y: 0 });
    expect(getDiceFaceRotation(5)).toEqual({ x: 0, y: halfPi });
    expect(getDiceFaceRotation(6)).toEqual({ x: 0, y: Math.PI });

    expect(getDiceFaceRotation(0)).toEqual({ x: 0, y: 0 });
    expect(getDiceFaceRotation(99)).toEqual({ x: 0, y: Math.PI });
  });
});
