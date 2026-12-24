import { describe, expect, it } from 'vitest';
import type { ParticipantInfo, WorkSnapshot } from '../types';
import {
  buildStudentProgressSummaries,
  selectDefaultGridStudentIds,
} from '../utils/classOverviewLogic';

const EMPTY_SNAP: WorkSnapshot = {
  strokes: [],
  lines: [],
  stamps: [],
  texts: [],
};

const WORKED_SNAP: WorkSnapshot = {
  strokes: [],
  lines: [{ id: 'l1', x1: 0, y1: 0, x2: 10, y2: 10, color: '#000', strokeWidth: 2 }],
  stamps: [],
  texts: [],
};

const STUDENTS: ParticipantInfo[] = [
  {
    id: 's1',
    name: 'An',
    role: 'student',
    online: false,
    currentPageIndex: 0,
    submittedAt: null,
    updatedAt: 1,
  },
  {
    id: 's2',
    name: 'Bình',
    role: 'student',
    online: true,
    currentPageIndex: 1,
    submittedAt: null,
    updatedAt: 2,
  },
  {
    id: 's3',
    name: 'Chi',
    role: 'student',
    online: true,
    currentPageIndex: 0,
    submittedAt: 1000,
    updatedAt: 3,
  },
];

describe('Class progress matrix & parallel grid helpers', () => {
  it('computes worked pages and completion counts per student', () => {
    const pages = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }];
    const boards: Record<string, Record<string, WorkSnapshot>> = {
      s1: { p1: EMPTY_SNAP },
      s2: { p1: WORKED_SNAP, p3: WORKED_SNAP },
      s3: { p2: WORKED_SNAP },
    };

    const summaries = buildStudentProgressSummaries(
      STUDENTS,
      pages,
      (k) => boards[k] ?? {},
      'individual'
    );

    expect(summaries[0].workedCount).toBe(0);
    expect(summaries[1].workedCount).toBe(2);
    expect(summaries[1].workedPageIds.has('p1')).toBe(true);
    expect(summaries[1].workedPageIds.has('p3')).toBe(true);
    expect(summaries[2].workedCount).toBe(1);
    expect(summaries[2].workedPageIds.has('p2')).toBe(true);
  });

  it('prioritizes currently inspected student and online students for default grid', () => {
    expect(selectDefaultGridStudentIds(STUDENTS, 's1', 2)).toEqual(['s1', 's2']);
    expect(selectDefaultGridStudentIds(STUDENTS, 'teacher', 4)).toEqual([
      's2',
      's3',
      's1',
    ]);
  });
});
