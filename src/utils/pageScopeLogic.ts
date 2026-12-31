import type { LiveRole, WorksheetPage } from '../types';

/**
 * Sanitizes a raw list of page IDs into a unique list preserving original order,
 * or returns null when unrestricted.
 */
export function normalizeAllowedPageIds(
  rawIds: string[] | null | undefined,
  allPages?: Pick<WorksheetPage, 'id'>[]
): string[] | null {
  if (!Array.isArray(rawIds)) return null;
  const cleanSet = new Set(
    rawIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean)
  );
  if (!allPages) {
    return Array.from(cleanSet);
  }
  return allPages.filter((p) => cleanSet.has(p.id)).map((p) => p.id);
}

/**
 * Returns the subset of pages visible to the current participant.
 * Teachers and local (offline) sessions always see all pages.
 * Students only see pages whose IDs are in `allowedPageIds` when restricted.
 */
export function filterVisiblePagesForRole<T extends Pick<WorksheetPage, 'id'>>(
  allPages: T[],
  role: LiveRole | null | undefined,
  allowedPageIds: string[] | null | undefined
): T[] {
  if (role !== 'student' || !Array.isArray(allowedPageIds)) {
    return allPages;
  }
  const allowedSet = new Set(allowedPageIds);
  return allPages.filter((p) => allowedSet.has(p.id));
}

/**
 * Returns the list of page IDs covering an inclusive 0-based index range [startIdx..endIdx].
 */
export function buildPageRangeIds(
  allPages: Pick<WorksheetPage, 'id'>[],
  startIdx: number,
  endIdx: number
): string[] {
  if (allPages.length === 0) return [];
  const lo = Math.max(0, Math.min(allPages.length - 1, Math.min(startIdx, endIdx)));
  const hi = Math.max(0, Math.min(allPages.length - 1, Math.max(startIdx, endIdx)));
  return allPages.slice(lo, hi + 1).map((p) => p.id);
}

/**
 * Resolves a page's 0-based global index in the teacher's full booklet.
 * Uses `remoteSortOrder` when available (e.g. when a student only holds allowed pages),
 * falling back to its index inside `allPages`.
 */
export function resolveGlobalPageIndex(
  page: Pick<WorksheetPage, 'id' | 'remoteSortOrder'> | null | undefined,
  allPages: Pick<WorksheetPage, 'id'>[]
): number {
  if (!page) return -1;
  if (
    typeof page.remoteSortOrder === 'number' &&
    Number.isFinite(page.remoteSortOrder) &&
    page.remoteSortOrder >= 0
  ) {
    return page.remoteSortOrder;
  }
  return allPages.findIndex((p) => p.id === page.id);
}

/**
 * Maps Teacher's global 0-based page index inside `allPages` to the corresponding
 * index inside Student's `visiblePages` (-1 if that page is hidden from the Student).
 */
export function mapGlobalPageIndexToVisibleIndex(
  allPages: Pick<WorksheetPage, 'id' | 'remoteSortOrder'>[],
  visiblePages: Pick<WorksheetPage, 'id' | 'remoteSortOrder'>[],
  globalIndex: number
): number {
  if (visiblePages.length === 0) return -1;
  const usesRemoteSortOrder =
    visiblePages.some((p) => typeof p.remoteSortOrder === 'number') ||
    allPages.some((p) => typeof p.remoteSortOrder === 'number');
  if (usesRemoteSortOrder) {
    return visiblePages.findIndex((p) => p.remoteSortOrder === globalIndex);
  }
  const target = allPages[globalIndex];
  if (!target) return -1;
  return visiblePages.findIndex((p) => p.id === target.id);
}

export type StudentPageNavMode = 'free' | 'follow' | 'hold';

/**
 * Resolves the unified 3-way student page navigation mode from RoomControls:
 * - `'follow'`: Follow Teacher & lock student navigation to teacher's view.
 * - `'hold'`: Hold students at their current page while teacher browses freely.
 * - `'free'`: Students freely navigate pages and toggle 1/2-page layout.
 */
export function resolveStudentPageNavMode(controls: {
  followTeacher?: boolean;
  pageLock?: boolean;
}): StudentPageNavMode {
  if (controls.followTeacher) return 'follow';
  if (controls.pageLock) return 'hold';
  return 'free';
}

/**
 * Produces the `RoomControls` patch corresponding to a `StudentPageNavMode`.
 */
export function getControlsPatchForPageNavMode(mode: StudentPageNavMode): {
  followTeacher: boolean;
  pageLock: boolean;
} {
  if (mode === 'follow') {
    return { followTeacher: true, pageLock: true };
  }
  if (mode === 'hold') {
    return { followTeacher: false, pageLock: true };
  }
  return { followTeacher: false, pageLock: false };
}

/**
 * Resolves navigation & 1/2-page split-view lock flags for a participant.
 * Both `'follow'` (`followTeacher`) and `'hold'` (`pageLock`) keep students
 * locked to prevent drifting off the expected page or 1/2-page layout.
 */
export function resolveStudentNavigationLocks(
  role: LiveRole | null | undefined,
  controls: { pageLock?: boolean; followTeacher?: boolean }
): { isPageLocked: boolean; isSplitViewLocked: boolean } {
  if (role !== 'student') {
    return { isPageLocked: false, isSplitViewLocked: false };
  }
  const locked = Boolean(controls.pageLock || controls.followTeacher);
  return { isPageLocked: locked, isSplitViewLocked: locked };
}
