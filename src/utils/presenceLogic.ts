import type {
  LiveRole,
  ParticipantInfo,
  RemoteCursorItem,
  ViewPresenceItem,
} from '../types';

export const CURSOR_STALE_MS = 3000;
export const MAX_VISIBLE_CURSORS = 8;

const STUDENT_ACCENT_PALETTE = [
  '#059669', // emerald
  '#d97706', // amber
  '#db2777', // pink
  '#0891b2', // cyan
  '#ea580c', // orange
  '#4f46e5', // indigo
  '#0d9488', // teal
  '#be123c', // rose
  '#65a30d', // lime
  '#9333ea', // purple
];

export function getParticipantAccentColor(
  participantId: string,
  role: LiveRole
): string {
  if (role === 'teacher') {
    return '#2563eb';
  }
  let hash = 0;
  for (let i = 0; i < participantId.length; i++) {
    hash = (hash * 31 + participantId.charCodeAt(i)) >>> 0;
  }
  return STUDENT_ACCENT_PALETTE[hash % STUDENT_ACCENT_PALETTE.length];
}

export function resolveViewersForBoard(
  viewers: ViewPresenceItem[],
  boardKey: string,
  selfParticipantId?: string | null
): ViewPresenceItem[] {
  return viewers
    .filter(
      (v) =>
        v.boardKey === boardKey &&
        (!selfParticipantId || v.participantId !== selfParticipantId)
    )
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
      return a.name.localeCompare(b.name, 'vi');
    });
}

export interface PageViewerBreakdown {
  pageIndex: number;
  count: number;
  names: string[];
}

export interface GroupedViewersSummary {
  visibleChips: ViewPresenceItem[];
  overflowCount: number;
  overflowViewers: ViewPresenceItem[];
  pageBreakdown: PageViewerBreakdown[];
}

/**
 * Keeps inline viewer badges compact when many people view the same tab (e.g. Spotlight / Shared):
 * shows up to `maxInlineChips` directly and aggregates the rest into a summary popover.
 */
export function buildGroupedViewersSummary(
  otherViewers: ViewPresenceItem[],
  maxInlineChips: number = 3
): GroupedViewersSummary {
  const byPage = new Map<number, string[]>();
  for (const v of otherViewers) {
    const idx = Math.max(0, v.pageIndex);
    const list = byPage.get(idx) ?? [];
    list.push(v.role === 'teacher' ? `GV ${v.name}` : v.name);
    byPage.set(idx, list);
  }

  const pageBreakdown: PageViewerBreakdown[] = Array.from(byPage.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([pageIndex, names]) => ({
      pageIndex,
      count: names.length,
      names,
    }));

  if (otherViewers.length <= maxInlineChips) {
    return {
      visibleChips: otherViewers,
      overflowCount: 0,
      overflowViewers: [],
      pageBreakdown,
    };
  }

  const inlineCount = Math.max(1, maxInlineChips - 1);
  return {
    visibleChips: otherViewers.slice(0, inlineCount),
    overflowCount: otherViewers.length - inlineCount,
    overflowViewers: otherViewers.slice(inlineCount),
    pageBreakdown,
  };
}

export interface TargetStudentActivePageInfo {
  studentId: string;
  studentName: string;
  online: boolean;
  pageIndex: number;
  secondaryPageIndex: number | null;
  isSamePage: boolean;
}

/**
 * Resolves the active page(s) of the student whose tab the teacher is currently inspecting.
 */
export function getTargetStudentActivePageInfo(params: {
  role: LiveRole | null | undefined;
  activeBoardKey: string;
  teacherPageIndex: number;
  teacherSecondaryPageIndex: number | null;
  participants: ParticipantInfo[];
  viewers: ViewPresenceItem[];
}): TargetStudentActivePageInfo | null {
  const {
    role,
    activeBoardKey,
    teacherPageIndex,
    teacherSecondaryPageIndex,
    participants,
    viewers,
  } = params;
  if (role !== 'teacher') return null;

  const targetStudent = participants.find(
    (p) => p.role === 'student' && p.id === activeBoardKey
  );
  if (!targetStudent) return null;

  const liveViewer = viewers.find(
    (v) => v.participantId === targetStudent.id
  );
  const studentPageIndex =
    liveViewer?.pageIndex ?? targetStudent.currentPageIndex ?? 0;
  const studentSecondaryPageIndex = liveViewer?.secondaryPageIndex ?? null;

  const isSamePage =
    studentPageIndex === teacherPageIndex ||
    (teacherSecondaryPageIndex !== null &&
      studentPageIndex === teacherSecondaryPageIndex);

  return {
    studentId: targetStudent.id,
    studentName: targetStudent.name,
    online: targetStudent.online,
    pageIndex: studentPageIndex,
    secondaryPageIndex: studentSecondaryPageIndex,
    isSamePage,
  };
}

export interface TeacherViewingMyBoardInfo {
  teacherName: string;
  pageIndex: number;
  secondaryPageIndex: number | null;
}

/**
 * Returns info if the teacher is currently viewing this student's own board.
 */
export function getTeacherViewingMyBoardInfo(params: {
  role: LiveRole | null | undefined;
  selfParticipantId: string | null | undefined;
  activeBoardKey: string;
  viewers: ViewPresenceItem[];
}): TeacherViewingMyBoardInfo | null {
  const { role, selfParticipantId, activeBoardKey, viewers } = params;
  if (role !== 'student' || !selfParticipantId) return null;
  if (activeBoardKey !== selfParticipantId) return null;

  const teacherViewer = viewers.find(
    (v) => v.role === 'teacher' && v.boardKey === selfParticipantId
  );
  if (!teacherViewer) return null;

  return {
    teacherName: teacherViewer.name,
    pageIndex: teacherViewer.pageIndex,
    secondaryPageIndex: teacherViewer.secondaryPageIndex,
  };
}

/**
 * Filters remote cursors to only those on the exact board + page, active, non-stale,
 * excluding self, sorted with teacher first and capped at `maxCursors`.
 */
export function selectVisibleRemoteCursors(params: {
  cursors: Record<string, RemoteCursorItem>;
  boardKey: string;
  pageId: string;
  selfParticipantId?: string | null;
  now?: number;
  maxCursors?: number;
}): RemoteCursorItem[] {
  const {
    cursors,
    boardKey,
    pageId,
    selfParticipantId,
    now = Date.now(),
    maxCursors = MAX_VISIBLE_CURSORS,
  } = params;

  return Object.values(cursors)
    .filter(
      (c) =>
        c.active &&
        c.boardKey === boardKey &&
        c.pageId === pageId &&
        (!selfParticipantId || c.participantId !== selfParticipantId) &&
        now - c.updatedAt <= CURSOR_STALE_MS
    )
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    })
    .slice(0, maxCursors);
}
