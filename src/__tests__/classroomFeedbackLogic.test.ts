import { describe, expect, it } from 'vitest';
import type { ParticipantInfo } from '../types';
import {
  applyTrophyDelta,
  getRaisedHandStudents,
  getStudentTrophyLeaderboard,
  sanitizeTrophyDelta,
} from '../utils/classroomFeedbackLogic';

const PARTICIPANTS: ParticipantInfo[] = [
  {
    id: 'teacher',
    name: 'Cô Trà My',
    role: 'teacher',
    online: true,
    currentPageIndex: 0,
    submittedAt: null,
    handRaisedAt: 100, // Teachers are ignored by getRaisedHandStudents
    trophiesCount: 0,
    updatedAt: 1,
  },
  {
    id: 's1',
    name: 'An',
    role: 'student',
    online: true,
    currentPageIndex: 0,
    submittedAt: null,
    handRaisedAt: 300,
    trophiesCount: 2,
    updatedAt: 2,
  },
  {
    id: 's2',
    name: 'Bình',
    role: 'student',
    online: true,
    currentPageIndex: 1,
    submittedAt: null,
    handRaisedAt: 150,
    trophiesCount: 5,
    updatedAt: 3,
  },
  {
    id: 's3',
    name: 'Chi',
    role: 'student',
    online: false,
    currentPageIndex: 0,
    submittedAt: null,
    handRaisedAt: null,
    trophiesCount: 5,
    updatedAt: 4,
  },
];

describe('Classroom Raise Hand & Trophy feedback logic', () => {
  it('returns only students with raised hands ordered earliest-first', () => {
    const raised = getRaisedHandStudents(PARTICIPANTS);
    expect(raised.map((p) => p.id)).toEqual(['s2', 's1']);
  });

  it('sanitizes trophy deltas and prevents negative trophy totals', () => {
    expect(sanitizeTrophyDelta(undefined)).toBe(1);
    expect(sanitizeTrophyDelta(15)).toBe(10);
    expect(sanitizeTrophyDelta(-20)).toBe(-10);
    expect(sanitizeTrophyDelta(0)).toBe(0);

    expect(applyTrophyDelta(2, 1)).toBe(3);
    expect(applyTrophyDelta(1, -5)).toBe(0);
    expect(applyTrophyDelta(0, 3)).toBe(3);
  });

  it('sorts student trophy leaderboard by trophies desc, online status, and name', () => {
    const sorted = getStudentTrophyLeaderboard(PARTICIPANTS);
    expect(sorted.map((s) => s.id)).toEqual(['s2', 's3', 's1']);
  });
});
