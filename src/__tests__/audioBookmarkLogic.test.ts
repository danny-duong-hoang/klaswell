import { describe, expect, it } from 'vitest';
import {
  formatAudioTime,
  getActiveBookmarkId,
  removeAudioBookmark,
  sanitizeAudioBookmarks,
  upsertAudioBookmark,
} from '../utils/audioBookmarkLogic';

describe('Listening Audio Bookmarks logic', () => {
  it('formats audio timestamps cleanly', () => {
    expect(formatAudioTime(0)).toBe('0:00');
    expect(formatAudioTime(65.9)).toBe('1:05');
    expect(formatAudioTime(-4)).toBe('0:00');
  });

  it('sanitizes, deduplicates, defaults empty labels, and sorts ascending by timeSec', () => {
    const cleaned = sanitizeAudioBookmarks([
      { id: 'b2', timeSec: 125.44, label: '  Part 2  ' },
      { id: 'b1', timeSec: 12.02, label: '' },
      { id: 'b1', timeSec: 99, label: 'Duplicate ID ignored' },
      { id: 'bad-neg', timeSec: -5, label: 'Invalid' },
      null,
    ]);

    expect(cleaned).toEqual([
      { id: 'b1', timeSec: 12, label: 'Mốc 0:12' },
      { id: 'b2', timeSec: 125.4, label: 'Part 2' },
    ]);
  });

  it('upserts and removes bookmarks cleanly', () => {
    const afterAdd1 = upsertAudioBookmark([], {
      id: 'bm-a',
      timeSec: 45.2,
      label: 'Part 2',
    });
    const afterAdd2 = upsertAudioBookmark(afterAdd1, {
      id: 'bm-b',
      timeSec: 10,
      label: 'Part 1',
    });

    expect(afterAdd2.map((b) => b.id)).toEqual(['bm-b', 'bm-a']);

    const afterDelete = removeAudioBookmark(afterAdd2, 'bm-b');
    expect(afterDelete.map((b) => b.id)).toEqual(['bm-a']);
  });

  it('identifies the active bookmark at or just before currentTime', () => {
    const bookmarks = [
      { id: 'p1', timeSec: 10, label: 'Part 1' },
      { id: 'p2', timeSec: 60, label: 'Part 2' },
      { id: 'p3', timeSec: 120, label: 'Part 3' },
    ];

    expect(getActiveBookmarkId(bookmarks, 2)).toBeNull();
    expect(getActiveBookmarkId(bookmarks, 10)).toBe('p1');
    expect(getActiveBookmarkId(bookmarks, 59.8)).toBe('p2'); // 0.35s lookahead tolerance
    expect(getActiveBookmarkId(bookmarks, 130)).toBe('p3');
  });
});
