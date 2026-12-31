import { describe, expect, it } from 'vitest';
import {
  buildPageRangeIds,
  filterVisiblePagesForRole,
  getControlsPatchForPageNavMode,
  mapGlobalPageIndexToVisibleIndex,
  normalizeAllowedPageIds,
  resolveGlobalPageIndex,
  resolveStudentNavigationLocks,
  resolveStudentPageNavMode,
} from '../utils/pageScopeLogic';

const PAGES = [
  { id: 'page-1' },
  { id: 'page-2' },
  { id: 'page-3' },
  { id: 'page-4' },
];

describe('Student allowed page scope logic', () => {
  it('normalizes null/undefined/empty/deduped IDs against current pages', () => {
    expect(normalizeAllowedPageIds(null, PAGES)).toBeNull();
    expect(normalizeAllowedPageIds(undefined, PAGES)).toBeNull();
    expect(normalizeAllowedPageIds(['page-2', 'page-2', 'unknown'], PAGES)).toEqual([
      'page-2',
    ]);
    expect(normalizeAllowedPageIds(['unknown'], PAGES)).toEqual([]);
    expect(normalizeAllowedPageIds(['  page-3 ', '', 'page-1'])).toEqual([
      'page-3',
      'page-1',
    ]);
  });

  it('always returns full pages list for teacher and offline roles', () => {
    expect(filterVisiblePagesForRole(PAGES, 'teacher', ['page-2'])).toEqual(PAGES);
    expect(filterVisiblePagesForRole(PAGES, null, ['page-2'])).toEqual(PAGES);
    expect(filterVisiblePagesForRole(PAGES, undefined, [])).toEqual(PAGES);
  });

  it('filters visible pages for student while preserving booklet order', () => {
    // Null allows all pages
    expect(filterVisiblePagesForRole(PAGES, 'student', null)).toEqual(PAGES);

    // Non-contiguous subset preserves original page order
    expect(
      filterVisiblePagesForRole(PAGES, 'student', ['page-4', 'page-2'])
    ).toEqual([{ id: 'page-2' }, { id: 'page-4' }]);

    // Empty array hides all pages from student
    expect(filterVisiblePagesForRole(PAGES, 'student', [])).toEqual([]);
  });

  it('builds inclusive ranges even when start > end or indices are out of bounds', () => {
    expect(buildPageRangeIds(PAGES, 1, 2)).toEqual(['page-2', 'page-3']);
    expect(buildPageRangeIds(PAGES, 3, 1)).toEqual([
      'page-2',
      'page-3',
      'page-4',
    ]);
    expect(buildPageRangeIds(PAGES, -5, 1)).toEqual(['page-1', 'page-2']);
    expect(buildPageRangeIds([], 0, 2)).toEqual([]);
  });

  it('maps teacher global index to student visible index or -1 when page is hidden', () => {
    const visible = filterVisiblePagesForRole(PAGES, 'student', [
      'page-2',
      'page-4',
    ]);

    expect(mapGlobalPageIndexToVisibleIndex(PAGES, visible, 0)).toBe(-1); // page-1 hidden
    expect(mapGlobalPageIndexToVisibleIndex(PAGES, visible, 1)).toBe(0); // page-2 -> visible[0]
    expect(mapGlobalPageIndexToVisibleIndex(PAGES, visible, 2)).toBe(-1); // page-3 hidden
    expect(mapGlobalPageIndexToVisibleIndex(PAGES, visible, 3)).toBe(1); // page-4 -> visible[1]
    expect(mapGlobalPageIndexToVisibleIndex(PAGES, [], 1)).toBe(-1);

    // When student only holds filtered pages from Worker with remoteSortOrder, global indices still map cleanly
    const studentFilteredPages = [
      { id: 'page-2', remoteSortOrder: 1 },
      { id: 'page-4', remoteSortOrder: 3 },
    ];
    expect(
      mapGlobalPageIndexToVisibleIndex(
        studentFilteredPages,
        studentFilteredPages,
        3
      )
    ).toBe(1);
    expect(
      mapGlobalPageIndexToVisibleIndex(
        studentFilteredPages,
        studentFilteredPages,
        0
      )
    ).toBe(-1);
    expect(resolveGlobalPageIndex(studentFilteredPages[1], studentFilteredPages)).toBe(3);
    expect(resolveGlobalPageIndex(PAGES[2], PAGES)).toBe(2);
    expect(resolveGlobalPageIndex(null, PAGES)).toBe(-1);
  });

  it('maps unified student page navigation modes cleanly and locks navigation on follow or hold', () => {
    expect(
      resolveStudentPageNavMode({ followTeacher: true, pageLock: true })
    ).toBe('follow');
    expect(
      resolveStudentPageNavMode({ followTeacher: true, pageLock: false })
    ).toBe('follow');
    expect(
      resolveStudentPageNavMode({ followTeacher: false, pageLock: true })
    ).toBe('hold');
    expect(
      resolveStudentPageNavMode({ followTeacher: false, pageLock: false })
    ).toBe('free');

    expect(getControlsPatchForPageNavMode('follow')).toEqual({
      followTeacher: true,
      pageLock: true,
    });
    expect(getControlsPatchForPageNavMode('hold')).toEqual({
      followTeacher: false,
      pageLock: true,
    });
    expect(getControlsPatchForPageNavMode('free')).toEqual({
      followTeacher: false,
      pageLock: false,
    });

    expect(
      resolveStudentNavigationLocks('teacher', {
        pageLock: true,
        followTeacher: true,
      })
    ).toEqual({ isPageLocked: false, isSplitViewLocked: false });

    expect(
      resolveStudentNavigationLocks('student', {
        pageLock: false,
        followTeacher: false,
      })
    ).toEqual({ isPageLocked: false, isSplitViewLocked: false });

    expect(
      resolveStudentNavigationLocks('student', {
        pageLock: false,
        followTeacher: true,
      })
    ).toEqual({ isPageLocked: true, isSplitViewLocked: true });

    expect(
      resolveStudentNavigationLocks('student', {
        pageLock: true,
        followTeacher: false,
      })
    ).toEqual({ isPageLocked: true, isSplitViewLocked: true });
  });
});
