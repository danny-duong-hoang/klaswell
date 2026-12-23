import React, { useSyncExternalStore } from 'react';
import type { RemoteCursorItem } from '../types';
import {
  getParticipantAccentColor,
  selectVisibleRemoteCursors,
} from '../utils/presenceLogic';

interface RemoteCursorsOverlayProps {
  enabled: boolean;
  boardKey: string;
  pageId: string;
  naturalWidth: number;
  naturalHeight: number;
  selfParticipantId?: string | null;
  subscribeCursors?: (cb: () => void) => () => void;
  getCursorsSnapshot?: () => Record<string, RemoteCursorItem>;
}

const EMPTY_CURSORS: Record<string, RemoteCursorItem> = {};
const NOOP_SUBSCRIBE = () => () => {};
const NOOP_SNAPSHOT = () => EMPTY_CURSORS;

export const RemoteCursorsOverlay: React.FC<RemoteCursorsOverlayProps> = ({
  enabled,
  boardKey,
  pageId,
  naturalWidth,
  naturalHeight,
  selfParticipantId,
  subscribeCursors = NOOP_SUBSCRIBE,
  getCursorsSnapshot = NOOP_SNAPSHOT,
}) => {
  const cursorsMap = useSyncExternalStore(
    subscribeCursors,
    getCursorsSnapshot
  );

  if (!enabled || naturalWidth <= 0 || naturalHeight <= 0) {
    return null;
  }

  const visibleCursors = selectVisibleRemoteCursors({
    cursors: cursorsMap,
    boardKey,
    pageId,
    selfParticipantId,
  });

  if (visibleCursors.length === 0) {
    return null;
  }

  return (
    <div
      className="remote-cursors-layer"
      data-testid="remote-cursors-layer"
      aria-hidden="true"
    >
      {visibleCursors.map((cursor) => {
        const accent = getParticipantAccentColor(
          cursor.participantId,
          cursor.role
        );
        const leftPct = Math.max(
          0,
          Math.min(100, (cursor.x / naturalWidth) * 100)
        );
        const topPct = Math.max(
          0,
          Math.min(100, (cursor.y / naturalHeight) * 100)
        );
        const label =
          cursor.role === 'teacher' ? `GV: ${cursor.name}` : cursor.name;

        return (
          <div
            key={cursor.participantId}
            className={`remote-cursor-item ${
              cursor.role === 'teacher' ? 'is-teacher' : ''
            }`}
            data-testid={`remote-cursor-${cursor.participantId}`}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
            }}
          >
            <svg
              className="remote-cursor-arrow"
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
            >
              <path
                d="M2.2 1.8L15.4 7.4L9.3 9.7L7.1 15.8L2.2 1.8Z"
                fill={accent}
                stroke="#ffffff"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className="remote-cursor-label"
              style={{ backgroundColor: accent }}
            >
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
};
