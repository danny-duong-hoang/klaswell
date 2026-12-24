import type { AudioBookmark } from '../types';

export const MAX_AUDIO_BOOKMARKS = 40;

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function sanitizeAudioBookmarks(raw: unknown): AudioBookmark[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const cleaned: AudioBookmark[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Partial<AudioBookmark>;
    const id =
      typeof obj.id === 'string' && obj.id.trim().length > 0
        ? obj.id.trim().slice(0, 64)
        : '';
    if (!id || seenIds.has(id)) continue;

    if (
      typeof obj.timeSec !== 'number' ||
      !Number.isFinite(obj.timeSec) ||
      obj.timeSec < 0
    ) {
      continue;
    }

    const timeSec = Math.round(obj.timeSec * 10) / 10;
    const rawLabel = typeof obj.label === 'string' ? obj.label.trim() : '';
    const label = (rawLabel || `Mốc ${formatAudioTime(timeSec)}`).slice(0, 40);

    seenIds.add(id);
    cleaned.push({ id, timeSec, label });
    if (cleaned.length >= MAX_AUDIO_BOOKMARKS) break;
  }

  return cleaned.sort((a, b) => a.timeSec - b.timeSec);
}

export function upsertAudioBookmark(
  current: AudioBookmark[],
  draft: { id?: string; timeSec: number; label: string }
): AudioBookmark[] {
  const cleanTime =
    Number.isFinite(draft.timeSec) && draft.timeSec >= 0
      ? Math.round(draft.timeSec * 10) / 10
      : 0;
  const cleanLabel = (
    draft.label.trim() || `Mốc ${formatAudioTime(cleanTime)}`
  ).slice(0, 40);
  const id =
    draft.id && draft.id.trim()
      ? draft.id.trim()
      : `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const withoutExisting = current.filter((b) => b.id !== id);
  return sanitizeAudioBookmarks([
    ...withoutExisting,
    { id, timeSec: cleanTime, label: cleanLabel },
  ]);
}

export function removeAudioBookmark(
  current: AudioBookmark[],
  bookmarkId: string
): AudioBookmark[] {
  return current.filter((b) => b.id !== bookmarkId);
}

/**
 * Returns the ID of the most recent bookmark at or just before `currentTime`.
 */
export function getActiveBookmarkId(
  bookmarks: AudioBookmark[],
  currentTime: number
): string | null {
  if (bookmarks.length === 0 || !Number.isFinite(currentTime)) return null;
  let activeId: string | null = null;
  for (const b of bookmarks) {
    if (b.timeSec <= currentTime + 0.35) {
      activeId = b.id;
    } else {
      break;
    }
  }
  return activeId;
}
