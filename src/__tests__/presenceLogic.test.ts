import { describe, expect, it } from 'vitest';
import type {
  ParticipantInfo,
  RemoteCursorItem,
  ViewPresenceItem,
} from '../types';
import {
  CURSOR_STALE_MS,
  MAX_VISIBLE_CURSORS,
  buildGroupedViewersSummary,
  getParticipantAccentColor,
  getTargetStudentActivePageInfo,
  getTeacherViewingMyBoardInfo,
  resolveViewersForBoard,
  selectVisibleRemoteCursors,
} from '../utils/presenceLogic';

function makeViewer(
  overrides: Partial<ViewPresenceItem> & { participantId: string; boardKey: string }
): ViewPresenceItem {
  return {
    name: overrides.name ?? overrides.participantId,
    role: overrides.role ?? 'student',
    pageIndex: overrides.pageIndex ?? 0,
    secondaryPageIndex: overrides.secondaryPageIndex ?? null,
    updatedAt: overrides.updatedAt ?? 1000,
    ...overrides,
  };
}

describe('presenceLogic', () => {
  it('assigns teacher blue accent and deterministic student colours', () => {
    expect(getParticipantAccentColor('teacher', 'teacher')).toBe('#2563eb');
    const c1 = getParticipantAccentColor('stu-1', 'student');
    const c2 = getParticipantAccentColor('stu-1', 'student');
    expect(c1).toBe(c2);
    expect(c1).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('filters viewers on the target board excluding self and sorts teacher first', () => {
    const viewers: ViewPresenceItem[] = [
      makeViewer({ participantId: 'stu-2', name: 'Bình', boardKey: 'stu-1', pageIndex: 2 }),
      makeViewer({ participantId: 'stu-1', name: 'An', boardKey: 'stu-1', pageIndex: 1 }),
      makeViewer({ participantId: 'teacher', name: 'Giáo viên', role: 'teacher', boardKey: 'stu-1', pageIndex: 2 }),
      makeViewer({ participantId: 'stu-3', name: 'Chi', boardKey: 'stu-3', pageIndex: 0 }),
    ];

    const result = resolveViewersForBoard(viewers, 'stu-1', 'stu-1');
    expect(result.map((v) => v.participantId)).toEqual(['teacher', 'stu-2']);
  });

  it('groups large viewer counts cleanly with page breakdown', () => {
    const manyViewers: ViewPresenceItem[] = [
      makeViewer({ participantId: 'teacher', name: 'Cô Mai', role: 'teacher', boardKey: 'shared', pageIndex: 3 }),
      makeViewer({ participantId: 's1', name: 'An', boardKey: 'shared', pageIndex: 3 }),
      makeViewer({ participantId: 's2', name: 'Bình', boardKey: 'shared', pageIndex: 3 }),
      makeViewer({ participantId: 's3', name: 'Chi', boardKey: 'shared', pageIndex: 4 }),
      makeViewer({ participantId: 's4', name: 'Dũng', boardKey: 'shared', pageIndex: 4 }),
    ];

    const summary = buildGroupedViewersSummary(manyViewers, 3);
    expect(summary.visibleChips).toHaveLength(2);
    expect(summary.overflowCount).toBe(3);
    expect(summary.pageBreakdown).toEqual([
      { pageIndex: 3, count: 3, names: ['GV Cô Mai', 'An', 'Bình'] },
      { pageIndex: 4, count: 2, names: ['Chi', 'Dũng'] },
    ]);
  });

  it('resolves target student active page info using live viewer first then participant fallback', () => {
    const participants: ParticipantInfo[] = [
      {
        id: 'stu-1',
        name: 'Lợi',
        role: 'student',
        online: true,
        currentPageIndex: 2,
        submittedAt: null,
        updatedAt: 1000,
      },
    ];
    const viewers: ViewPresenceItem[] = [
      makeViewer({
        participantId: 'stu-1',
        name: 'Lợi',
        boardKey: 'stu-1',
        pageIndex: 6,
        secondaryPageIndex: 7,
      }),
    ];

    const diffPage = getTargetStudentActivePageInfo({
      role: 'teacher',
      activeBoardKey: 'stu-1',
      teacherPageIndex: 1,
      teacherSecondaryPageIndex: null,
      participants,
      viewers,
    });
    expect(diffPage).toEqual({
      studentId: 'stu-1',
      studentName: 'Lợi',
      online: true,
      pageIndex: 6,
      secondaryPageIndex: 7,
      isSamePage: false,
    });

    const sameViaSplit = getTargetStudentActivePageInfo({
      role: 'teacher',
      activeBoardKey: 'stu-1',
      teacherPageIndex: 0,
      teacherSecondaryPageIndex: 6,
      participants,
      viewers,
    });
    expect(sameViaSplit?.isSamePage).toBe(true);
  });

  it('detects when teacher is viewing a student own board', () => {
    const viewers: ViewPresenceItem[] = [
      makeViewer({
        participantId: 'teacher',
        name: 'Giáo viên',
        role: 'teacher',
        boardKey: 'stu-1',
        pageIndex: 4,
      }),
    ];

    expect(
      getTeacherViewingMyBoardInfo({
        role: 'student',
        selfParticipantId: 'stu-1',
        activeBoardKey: 'stu-1',
        viewers,
      })
    ).toEqual({
      teacherName: 'Giáo viên',
      pageIndex: 4,
      secondaryPageIndex: null,
    });

    expect(
      getTeacherViewingMyBoardInfo({
        role: 'student',
        selfParticipantId: 'stu-2',
        activeBoardKey: 'stu-2',
        viewers,
      })
    ).toBeNull();
  });

  it('filters remote cursors by board, page, freshness, and caps visible cursors', () => {
    const now = 10_000;
    const cursors: Record<string, RemoteCursorItem> = {};
    for (let i = 0; i < 12; i++) {
      cursors[`s${i}`] = {
        participantId: `s${i}`,
        name: `HS ${i}`,
        role: 'student',
        boardKey: 'shared',
        pageId: 'page-1',
        x: 100 + i,
        y: 200,
        active: true,
        updatedAt: now - i * 50,
      };
    }
    cursors.teacher = {
      participantId: 'teacher',
      name: 'GV',
      role: 'teacher',
      boardKey: 'shared',
      pageId: 'page-1',
      x: 50,
      y: 50,
      active: true,
      updatedAt: now - 500,
    };
    cursors.stale = {
      participantId: 'stale',
      name: 'Cũ',
      role: 'student',
      boardKey: 'shared',
      pageId: 'page-1',
      x: 10,
      y: 10,
      active: true,
      updatedAt: now - CURSOR_STALE_MS - 10,
    };
    cursors.otherPage = {
      participantId: 'otherPage',
      name: 'Trang khác',
      role: 'student',
      boardKey: 'shared',
      pageId: 'page-2',
      x: 10,
      y: 10,
      active: true,
      updatedAt: now,
    };

    const visible = selectVisibleRemoteCursors({
      cursors,
      boardKey: 'shared',
      pageId: 'page-1',
      selfParticipantId: 's0',
      now,
    });

    expect(visible).toHaveLength(MAX_VISIBLE_CURSORS);
    expect(visible[0].participantId).toBe('teacher');
    expect(visible.some((c) => c.participantId === 's0')).toBe(false);
    expect(visible.some((c) => c.participantId === 'stale')).toBe(false);
    expect(visible.some((c) => c.participantId === 'otherPage')).toBe(false);
  });
});
