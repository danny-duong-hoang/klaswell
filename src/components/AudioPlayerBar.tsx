import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  ChevronDown,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioAsset, AudioBookmark, AudioPlaybackState } from '../types';
import {
  formatAudioTime,
  getActiveBookmarkId,
  removeAudioBookmark,
  sanitizeAudioBookmarks,
  upsertAudioBookmark,
} from '../utils/audioBookmarkLogic';

interface AudioPlayerBarProps {
  audio: AudioAsset | null;
  syncEnabled?: boolean;
  isTeacherHost?: boolean;
  remotePlayback?: AudioPlaybackState | null;
  onBroadcastAudioSync?: (isPlaying: boolean, currentTime: number) => void;
  bookmarks?: AudioBookmark[];
  canEditBookmarks?: boolean;
  onChangeBookmarks?: (next: AudioBookmark[]) => void;
}

const BOOKMARK_QUICK_LABELS = ['Part 1', 'Part 2', 'Part 3', 'Part 4', 'Part 5'];

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  audio,
  syncEnabled = false,
  isTeacherHost = true,
  remotePlayback = null,
  onBroadcastAudioSync,
  bookmarks: rawBookmarks = [],
  canEditBookmarks = isTeacherHost,
  onChangeBookmarks,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bookmarksMenuRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [showBookmarksPopover, setShowBookmarksPopover] = useState(false);
  const [draftLabel, setDraftLabel] = useState('');
  const lastRemoteUpdatedAtRef = useRef<number>(0);
  const prevSyncEnabledRef = useRef<boolean>(syncEnabled);

  const isStudentLocked = syncEnabled && !isTeacherHost;

  const bookmarks = useMemo(
    () => sanitizeAudioBookmarks(rawBookmarks),
    [rawBookmarks]
  );

  const activeBookmarkId = useMemo(
    () => getActiveBookmarkId(bookmarks, currentTime),
    [bookmarks, currentTime]
  );

  // Reset playback state whenever audio file changes
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAutoplayBlocked(false);
    setShowBookmarksPopover(false);
    setDraftLabel('');
    lastRemoteUpdatedAtRef.current = 0;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [audio?.url]);

  // Close bookmark popover on outside click / Escape
  useEffect(() => {
    if (!showBookmarksPopover) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        bookmarksMenuRef.current &&
        !bookmarksMenuRef.current.contains(e.target as Node)
      ) {
        setShowBookmarksPopover(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowBookmarksPopover(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showBookmarksPopover]);

  // Broadcast current teacher state immediately if Sync Audio is toggled ON mid-track
  useEffect(() => {
    const wasEnabled = prevSyncEnabledRef.current;
    prevSyncEnabledRef.current = syncEnabled;
    if (syncEnabled && !wasEnabled && isTeacherHost && audioRef.current) {
      onBroadcastAudioSync?.(
        !audioRef.current.paused,
        audioRef.current.currentTime
      );
    }
  }, [syncEnabled, isTeacherHost, onBroadcastAudioSync]);

  // When student is locked under Sync Audio, clear any local mute so audio stays teacher-controlled
  useEffect(() => {
    if (isStudentLocked) {
      setIsMuted(false);
    }
  }, [isStudentLocked]);

  // Apply remote teacher playback sync on student side
  useEffect(() => {
    if (!syncEnabled || isTeacherHost || !remotePlayback || !audio) return;
    if (remotePlayback.updatedAt <= lastRemoteUpdatedAtRef.current) return;
    lastRemoteUpdatedAtRef.current = remotePlayback.updatedAt;

    const el = audioRef.current;
    if (!el) return;

    const elapsedSec = remotePlayback.isPlaying
      ? Math.max(0, (Date.now() - remotePlayback.updatedAt) / 1000)
      : 0;
    const targetTime = remotePlayback.currentTime + elapsedSec;

    if (Math.abs(el.currentTime - targetTime) > 0.65 && Number.isFinite(targetTime)) {
      el.currentTime = targetTime;
      setCurrentTime(targetTime);
    }

    if (remotePlayback.isPlaying && el.paused) {
      el.play()
        .then(() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
        })
        .catch(() => {
          setIsPlaying(false);
          setAutoplayBlocked(true);
        });
    } else if (!remotePlayback.isPlaying && !el.paused) {
      el.pause();
      setIsPlaying(false);
      setAutoplayBlocked(false);
    }
  }, [syncEnabled, isTeacherHost, remotePlayback, audio]);

  // If browser blocked autoplay on student side, resume automatically on next page interaction
  useEffect(() => {
    if (!autoplayBlocked || !isStudentLocked || !remotePlayback?.isPlaying) return;
    const unlock = () => {
      const el = audioRef.current;
      if (!el) return;
      const elapsedSec = Math.max(
        0,
        (Date.now() - remotePlayback.updatedAt) / 1000
      );
      el.currentTime = remotePlayback.currentTime + elapsedSec;
      el.play()
        .then(() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
        })
        .catch(() => {
          // Wait for another gesture
        });
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [autoplayBlocked, isStudentLocked, remotePlayback]);

  if (!audio) {
    return null;
  }

  const seekToTime = (nextTime: number) => {
    if (isStudentLocked) return;
    const el = audioRef.current;
    const clamped =
      duration > 0
        ? Math.max(0, Math.min(duration, nextTime))
        : Math.max(0, nextTime);
    setCurrentTime(clamped);
    if (el && Number.isFinite(clamped)) {
      el.currentTime = clamped;
      if (syncEnabled && isTeacherHost) {
        onBroadcastAudioSync?.(!el.paused && !el.ended, clamped);
      }
    }
  };

  const togglePlayPause = async () => {
    if (isStudentLocked) return;
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      if (syncEnabled && isTeacherHost) {
        onBroadcastAudioSync?.(true, el.currentTime);
      }
      try {
        await el.play();
        setIsPlaying(true);
        setAutoplayBlocked(false);
      } catch {
        setIsPlaying(false);
        if (syncEnabled && isTeacherHost) {
          onBroadcastAudioSync?.(false, el.currentTime);
        }
      }
    } else {
      el.pause();
      setIsPlaying(false);
      if (syncEnabled && isTeacherHost) {
        onBroadcastAudioSync?.(false, el.currentTime);
      }
    }
  };

  const handleRestart = () => {
    if (isStudentLocked) return;
    seekToTime(0);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    seekToTime(Number(e.target.value));
  };

  const handleToggleMute = () => {
    if (isStudentLocked) return;
    setIsMuted((prev) => !prev);
  };

  const handleAddBookmark = (overrideLabel?: string) => {
    if (!canEditBookmarks || !onChangeBookmarks) return;
    const liveCurrent = audioRef.current?.currentTime ?? currentTime;
    const labelToUse = (overrideLabel ?? draftLabel).trim();
    const next = upsertAudioBookmark(bookmarks, {
      timeSec: liveCurrent,
      label: labelToUse,
    });
    onChangeBookmarks(next);
    if (overrideLabel === undefined) {
      setDraftLabel('');
    }
  };

  const handleRemoveBookmark = (id: string) => {
    if (!canEditBookmarks || !onChangeBookmarks) return;
    onChangeBookmarks(removeAudioBookmark(bookmarks, id));
  };

  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const showBookmarkButton = canEditBookmarks || bookmarks.length > 0;

  return (
    <div
      className={`audio-player-bar ${
        isStudentLocked ? 'is-student-locked' : ''
      }`}
      data-testid="audio-player"
    >
      <audio
        ref={audioRef}
        src={audio.url}
        crossOrigin={audio.url.startsWith('blob:') ? undefined : 'anonymous'}
        preload="auto"
        muted={isMuted}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          if (syncEnabled && isTeacherHost) {
            onBroadcastAudioSync?.(false, 0);
          }
        }}
      />

      <button
        type="button"
        className={`audio-play-btn ${isPlaying ? 'is-playing' : ''}`}
        data-testid="audio-play-pause"
        disabled={isStudentLocked}
        onClick={togglePlayPause}
        aria-label={isPlaying ? 'Pause' : 'Play'}
      >
        {isPlaying ? <Pause size={20} /> : <Play size={20} />}
        <span>{isPlaying ? 'Pause' : 'Play'}</span>
      </button>

      <button
        type="button"
        className="audio-icon-btn"
        data-testid="audio-replay"
        disabled={isStudentLocked}
        onClick={handleRestart}
        title="Replay from start"
        aria-label="Replay from start"
      >
        <RotateCcw size={17} />
      </button>

      <div className="audio-progress-group">
        <span className="audio-time" data-testid="audio-current-time">
          {formatAudioTime(currentTime)}
        </span>
        <div className="audio-slider-wrap">
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 100}
            step={0.1}
            value={duration > 0 ? currentTime : 0}
            onChange={handleSeek}
            disabled={isStudentLocked || duration <= 0}
            className="audio-slider"
            data-testid="audio-progress-slider"
            aria-label="Audio progress"
            style={{
              background: `linear-gradient(to right, #2563eb ${progressPercent}%, #cbd5e1 ${progressPercent}%)`,
            }}
          />
          {duration > 0 &&
            bookmarks.map((bm) => {
              const pct = Math.min(100, Math.max(0, (bm.timeSec / duration) * 100));
              const isActive = activeBookmarkId === bm.id;
              return (
                <button
                  key={bm.id}
                  type="button"
                  className={`audio-bookmark-marker ${isActive ? 'is-active' : ''}`}
                  style={{ left: `${pct}%` }}
                  disabled={isStudentLocked}
                  data-testid={`audio-marker-${bm.id}`}
                  onClick={() => seekToTime(bm.timeSec)}
                  title={`${bm.label} (${formatAudioTime(bm.timeSec)})`}
                  aria-label={`Nhảy tới ${bm.label} lúc ${formatAudioTime(bm.timeSec)}`}
                />
              );
            })}
        </div>
        <span className="audio-time" data-testid="audio-duration">
          {formatAudioTime(duration)}
        </span>
      </div>

      <button
        type="button"
        className="audio-icon-btn"
        data-testid="audio-mute"
        disabled={isStudentLocked}
        onClick={handleToggleMute}
        title={isMuted ? 'Unmute' : 'Mute'}
        aria-label={isMuted ? 'Unmute' : 'Mute'}
      >
        {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>

      {showBookmarkButton && (
        <div className="audio-bookmarks-wrap" ref={bookmarksMenuRef}>
          <button
            type="button"
            className={`audio-bookmark-toggle-btn ${
              showBookmarksPopover ? 'is-open' : ''
            } ${bookmarks.length > 0 ? 'has-bookmarks' : ''}`}
            data-testid="btn-audio-bookmarks"
            onClick={() => setShowBookmarksPopover((prev) => !prev)}
            title="Gắn và nhảy nhanh tới các mốc đánh dấu Listening"
            aria-expanded={showBookmarksPopover}
          >
            <Bookmark size={14} />
            <span>Mốc{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}</span>
            <ChevronDown size={12} />
          </button>

          {showBookmarksPopover && (
            <div
              className="audio-bookmarks-popover"
              data-testid="audio-bookmarks-popover"
            >
              <div className="audio-bookmarks-popover-head">
                <strong>Mốc đánh dấu Listening</strong>
                <span>{formatAudioTime(currentTime)}</span>
              </div>

              {canEditBookmarks && (
                <div className="audio-bookmark-editor">
                  <form
                    className="audio-bookmark-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAddBookmark();
                    }}
                  >
                    <input
                      type="text"
                      className="audio-bookmark-input"
                      placeholder={`Tên mốc tại ${formatAudioTime(currentTime)}...`}
                      value={draftLabel}
                      onChange={(e) => setDraftLabel(e.target.value)}
                      maxLength={40}
                      data-testid="input-audio-bookmark-label"
                    />
                    <button
                      type="submit"
                      className="audio-bookmark-add-btn"
                      data-testid="btn-add-audio-bookmark"
                      title={`Gắn mốc tại ${formatAudioTime(currentTime)}`}
                    >
                      <BookmarkPlus size={14} />
                      <span>Gắn mốc</span>
                    </button>
                  </form>

                  <div className="audio-bookmark-presets">
                    {BOOKMARK_QUICK_LABELS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="audio-bookmark-preset-chip"
                        onClick={() => handleAddBookmark(preset)}
                        title={`Gắn nhanh mốc "${preset}" tại ${formatAudioTime(currentTime)}`}
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div
                className="audio-bookmark-list"
                data-testid="audio-bookmark-list"
              >
                {bookmarks.length === 0 ? (
                  <div className="audio-bookmark-empty">
                    Chưa có mốc nào — tua đến đoạn cần lưu rồi bấm{' '}
                    <strong>Gắn mốc</strong>.
                  </div>
                ) : (
                  bookmarks.map((bm) => {
                    const isActive = activeBookmarkId === bm.id;
                    return (
                      <div
                        key={bm.id}
                        className={`audio-bookmark-row ${
                          isActive ? 'is-active' : ''
                        }`}
                        data-testid={`audio-bookmark-row-${bm.id}`}
                      >
                        <button
                          type="button"
                          className="audio-bookmark-jump-btn"
                          disabled={isStudentLocked}
                          onClick={() => seekToTime(bm.timeSec)}
                          title={
                            isStudentLocked
                              ? 'Giáo viên đang điều khiển audio'
                              : `Nhảy tới ${formatAudioTime(bm.timeSec)}`
                          }
                        >
                          <span className="audio-bookmark-time-pill">
                            {formatAudioTime(bm.timeSec)}
                          </span>
                          <span className="audio-bookmark-label-text">
                            {bm.label}
                          </span>
                        </button>
                        {canEditBookmarks && (
                          <button
                            type="button"
                            className="audio-bookmark-del-btn"
                            data-testid={`btn-delete-bookmark-${bm.id}`}
                            onClick={() => handleRemoveBookmark(bm.id)}
                            title="Xóa mốc này"
                            aria-label={`Xóa mốc ${bm.label}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {isStudentLocked && (
        <span
          className="audio-locked-pill"
          data-testid="audio-locked-badge"
          title="Giáo viên đang đồng bộ và điều khiển âm thanh"
        >
          <Lock size={12} />
          <span>GV điều khiển</span>
        </span>
      )}

      {autoplayBlocked && (
        <span className="audio-sync-hint" title="Trình duyệt chặn tự phát âm thanh">
          Chạm màn hình để nghe
        </span>
      )}
    </div>
  );
};
