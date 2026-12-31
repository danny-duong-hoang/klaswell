import { describe, expect, it } from 'vitest';
import {
  AUDIO_SPEED_OPTIONS,
  computeSyncedAudioTargetTime,
  formatAudioTime,
  getActiveBookmarkId,
  normalizeAudioLoopRange,
  normalizeAudioPlaybackRate,
  removeAudioBookmark,
  sanitizeAudioBookmarks,
  shouldSeekSyncedAudio,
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

  it('computes synced student audio time accurately even with large device clock skew', () => {
    const teacherPlayback = {
      isPlaying: true,
      currentTime: 30,
      updatedAt: 100_000, // server time
    };

    // Student clock is 60s ahead of server -> serverClockOffsetMs = -60_000
    // Real elapsed since updatedAt is 2s (clientNow = 162_000, serverNow = 102_000)
    expect(
      computeSyncedAudioTargetTime(teacherPlayback, 162_000, -60_000, 180)
    ).toBe(32);

    // Student clock is 45s behind server -> serverClockOffsetMs = +45_000
    // Real elapsed is 3s (clientNow = 58_000, serverNow = 103_000)
    expect(
      computeSyncedAudioTargetTime(teacherPlayback, 58_000, 45_000, 180)
    ).toBe(33);

    // Paused teacher playback never drifts forward regardless of elapsed time
    expect(
      computeSyncedAudioTargetTime(
        { isPlaying: false, currentTime: 42.5, updatedAt: 100_000 },
        162_000,
        -60_000,
        180
      )
    ).toBe(42.5);

    // Target time clamps cleanly at audio duration
    expect(
      computeSyncedAudioTargetTime(teacherPlayback, 300_000, 0, 120)
    ).toBe(120);
  });

  it('decides seek thresholds cleanly for paused vs playing synced audio', () => {
    // Paused: tight 0.12s tolerance so small jumps or replay-to-zero always snap
    expect(shouldSeekSyncedAudio(0.3, 0, false)).toBe(true);
    expect(shouldSeekSyncedAudio(10.05, 10.1, false)).toBe(false);

    // Playing: 0.45s tolerance avoids micro-stutter while catching real seeks
    expect(shouldSeekSyncedAudio(25.2, 25.4, true)).toBe(false);
    expect(shouldSeekSyncedAudio(25.0, 26.0, true)).toBe(true);
  });

  it('normalizes playback speed, A-B loop ranges, and wraps synced time inside loops', () => {
    expect(AUDIO_SPEED_OPTIONS).toContain(1);
    expect(normalizeAudioPlaybackRate(undefined)).toBe(1);
    expect(normalizeAudioPlaybackRate(0.2)).toBe(0.5);
    expect(normalizeAudioPlaybackRate(3.0)).toBe(2.0);
    expect(normalizeAudioPlaybackRate(1.25)).toBe(1.25);

    expect(normalizeAudioLoopRange(10, 10.2)).toBeNull(); // < 0.5s rejected
    expect(normalizeAudioLoopRange(10.04, 20.06)).toEqual({
      startSec: 10,
      endSec: 20.1,
    });

    // At 1.25x speed for 4s elapsed from 10s -> 15s
    expect(
      computeSyncedAudioTargetTime(
        {
          isPlaying: true,
          currentTime: 10,
          updatedAt: 100_000,
          playbackRate: 1.25,
        },
        104_000,
        0,
        120
      )
    ).toBe(15);

    // Looping A-B [10s..20s] wraps cleanly after passing endSec
    // 12s elapsed at 1x from 10s = 22s -> wraps into 10 + (12 % 10) = 12s
    expect(
      computeSyncedAudioTargetTime(
        {
          isPlaying: true,
          currentTime: 10,
          updatedAt: 100_000,
          playbackRate: 1,
          loopStartSec: 10,
          loopEndSec: 20,
        },
        112_000,
        0,
        120
      )
    ).toBe(12);
  });
});
