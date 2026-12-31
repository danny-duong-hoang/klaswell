import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  ChevronDown,
  Lock,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioAsset, AudioBookmark, AudioPlaybackState } from '../types';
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

interface AudioSyncBroadcastOptions {
  playbackRate?: number;
  loopStartSec?: number | null;
  loopEndSec?: number | null;
}

interface AudioPlayerBarProps {
  audio: AudioAsset | null;
  syncEnabled?: boolean;
  isTeacherHost?: boolean;
  remotePlayback?: AudioPlaybackState | null;
  serverClockOffsetMs?: number;
  onBroadcastAudioSync?: (
    isPlaying: boolean,
    currentTime: number,
    options?: AudioSyncBroadcastOptions
  ) => void;
  onAudioBlockedChange?: (blocked: boolean) => void;
  bookmarks?: AudioBookmark[];
  canEditBookmarks?: boolean;
  onChangeBookmarks?: (next: AudioBookmark[]) => void;
}

const BOOKMARK_QUICK_LABELS = ['Part 1', 'Part 2', 'Part 3', 'Part 4', 'Part 5'];
const VOLUME_STORAGE_KEY = 'klaswell_audio_volume_v1';

function loadSavedVolume(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (!raw) return 1;
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(1, parsed));
    }
  } catch {
    // Ignore storage error
  }
  return 1;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  audio,
  syncEnabled = false,
  isTeacherHost = true,
  remotePlayback = null,
  serverClockOffsetMs = 0,
  onBroadcastAudioSync,
  onAudioBlockedChange,
  bookmarks: rawBookmarks = [],
  canEditBookmarks = isTeacherHost,
  onChangeBookmarks,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(() => loadSavedVolume());
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [loopStartSec, setLoopStartSec] = useState<number | null>(null);
  const [loopEndSec, setLoopEndSec] = useState<number | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [openPopover, setOpenPopover] = useState<
    'bookmarks' | 'speed' | 'loop' | 'volume' | null
  >(null);
  const [draftLabel, setDraftLabel] = useState('');
  const lastRemoteUpdatedAtRef = useRef<number>(0);
  const pendingSyncRef = useRef<AudioPlaybackState | null>(null);
  const prevSyncEnabledRef = useRef<boolean>(syncEnabled);
  const serverClockOffsetRef = useRef<number>(serverClockOffsetMs);
  serverClockOffsetRef.current = serverClockOffsetMs;
  const seekBroadcastTimerRef = useRef<number | null>(null);
  const lastSeekBroadcastAtRef = useRef<number>(0);
  const lastLoopBounceAtRef = useRef<number>(0);
  const prevReportedBlockedRef = useRef<boolean>(false);
  const latestPendingSeekRef = useRef<{
    isPlaying: boolean;
    time: number;
    options?: AudioSyncBroadcastOptions;
  } | null>(null);

  const isStudentLocked = syncEnabled && !isTeacherHost;

  const effectivePlaybackRate = isStudentLocked
    ? normalizeAudioPlaybackRate(remotePlayback?.playbackRate ?? 1)
    : playbackRate;

  const effectiveLoopRange = useMemo(() => {
    if (isStudentLocked) {
      return normalizeAudioLoopRange(
        remotePlayback?.loopStartSec,
        remotePlayback?.loopEndSec
      );
    }
    return normalizeAudioLoopRange(loopStartSec, loopEndSec);
  }, [
    isStudentLocked,
    remotePlayback?.loopStartSec,
    remotePlayback?.loopEndSec,
    loopStartSec,
    loopEndSec,
  ]);

  const effectiveLoopStart = isStudentLocked
    ? (effectiveLoopRange?.startSec ?? null)
    : loopStartSec;
  const effectiveLoopEnd = isStudentLocked
    ? (effectiveLoopRange?.endSec ?? null)
    : loopEndSec;

  const syncBroadcastMeta = useMemo<AudioSyncBroadcastOptions>(
    () => ({
      playbackRate: effectivePlaybackRate,
      loopStartSec: effectiveLoopRange ? effectiveLoopRange.startSec : null,
      loopEndSec: effectiveLoopRange ? effectiveLoopRange.endSec : null,
    }),
    [effectivePlaybackRate, effectiveLoopRange]
  );
  const syncBroadcastMetaRef = useRef<AudioSyncBroadcastOptions>(syncBroadcastMeta);
  syncBroadcastMetaRef.current = syncBroadcastMeta;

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
    setLoopStartSec(null);
    setLoopEndSec(null);
    setAutoplayBlocked(false);
    setOpenPopover(null);
    setDraftLabel('');
    lastRemoteUpdatedAtRef.current = 0;
    pendingSyncRef.current = null;
    latestPendingSeekRef.current = null;
    if (seekBroadcastTimerRef.current !== null) {
      window.clearTimeout(seekBroadcastTimerRef.current);
      seekBroadcastTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.playbackRate = playbackRate;
    }
  }, [audio?.url]);

  useEffect(() => {
    return () => {
      if (seekBroadcastTimerRef.current !== null) {
        window.clearTimeout(seekBroadcastTimerRef.current);
        seekBroadcastTimerRef.current = null;
      }
      if (prevReportedBlockedRef.current) {
        prevReportedBlockedRef.current = false;
        onAudioBlockedChange?.(false);
      }
    };
  }, [onAudioBlockedChange]);

  // Apply volume & mute cleanly to the audio element
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = isMuted ? 0 : volume;
  }, [volume, isMuted, audio?.url]);

  // Persist user's local volume preference
  useEffect(() => {
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
    } catch {
      // Ignore storage errors
    }
  }, [volume]);

  // Apply playbackRate cleanly to the audio element
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = effectivePlaybackRate;
  }, [effectivePlaybackRate, audio?.url]);

  // Notify classroom host if student's browser blocked autoplay
  useEffect(() => {
    const reported = isStudentLocked && autoplayBlocked;
    if (prevReportedBlockedRef.current !== reported) {
      prevReportedBlockedRef.current = reported;
      onAudioBlockedChange?.(reported);
    }
  }, [isStudentLocked, autoplayBlocked, onAudioBlockedChange]);

  // Close open popover on outside click / Escape
  useEffect(() => {
    if (!openPopover) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPopover(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openPopover]);

  // Broadcast current teacher state immediately if Sync Audio is toggled ON mid-track,
  // and clear student dedupe state so student snaps immediately to teacher's position.
  useEffect(() => {
    const wasEnabled = prevSyncEnabledRef.current;
    prevSyncEnabledRef.current = syncEnabled;
    if (syncEnabled && !wasEnabled) {
      if (isTeacherHost && audioRef.current) {
        onBroadcastAudioSync?.(
          !audioRef.current.paused && !audioRef.current.ended,
          audioRef.current.currentTime,
          syncBroadcastMetaRef.current
        );
      } else if (!isTeacherHost) {
        lastRemoteUpdatedAtRef.current = 0;
      }
    }
  }, [syncEnabled, isTeacherHost, onBroadcastAudioSync]);

  // Clear blocked warning if Sync Audio turns off
  useEffect(() => {
    if (!isStudentLocked && autoplayBlocked) {
      setAutoplayBlocked(false);
    }
  }, [isStudentLocked, autoplayBlocked]);

  const applyRemotePlaybackSync = useCallback(
    (playback: AudioPlaybackState, forceSeek = false) => {
      const el = audioRef.current;
      if (!el) {
        pendingSyncRef.current = playback;
        return;
      }

      const targetRate = normalizeAudioPlaybackRate(playback.playbackRate ?? 1);
      if (Math.abs(el.playbackRate - targetRate) > 0.01) {
        el.playbackRate = targetRate;
      }

      const mediaDuration =
        Number.isFinite(el.duration) && el.duration > 0 ? el.duration : undefined;
      const targetTime = computeSyncedAudioTargetTime(
        playback,
        Date.now(),
        serverClockOffsetRef.current,
        mediaDuration
      );

      // HTMLAudioElement silently ignores setting currentTime when readyState < 1 (HAVE_METADATA).
      // Queue it so onLoadedMetadata / onCanPlay applies the exact seek once metadata arrives.
      if (el.readyState < 1) {
        pendingSyncRef.current = playback;
        setCurrentTime(targetTime);
        return;
      }

      pendingSyncRef.current = null;
      lastRemoteUpdatedAtRef.current = playback.updatedAt;

      if (
        forceSeek ||
        shouldSeekSyncedAudio(el.currentTime, targetTime, playback.isPlaying)
      ) {
        el.currentTime = targetTime;
        setCurrentTime(targetTime);
      }

      if (playback.isPlaying && el.paused) {
        el.play()
          .then(() => {
            setIsPlaying(true);
            setAutoplayBlocked(false);
          })
          .catch(() => {
            setIsPlaying(false);
            setAutoplayBlocked(true);
          });
      } else if (!playback.isPlaying && !el.paused) {
        el.pause();
        setIsPlaying(false);
        setAutoplayBlocked(false);
      }
    },
    []
  );

  // Apply remote teacher playback sync on student side
  useEffect(() => {
    if (!syncEnabled || isTeacherHost || !remotePlayback || !audio) return;
    if (
      remotePlayback.updatedAt <= lastRemoteUpdatedAtRef.current &&
      pendingSyncRef.current?.updatedAt !== remotePlayback.updatedAt
    ) {
      return;
    }
    applyRemotePlaybackSync(remotePlayback);
  }, [syncEnabled, isTeacherHost, remotePlayback, audio, applyRemotePlaybackSync]);

  // If browser blocked autoplay on student side, resume automatically on next page interaction
  useEffect(() => {
    if (!autoplayBlocked || !isStudentLocked || !remotePlayback?.isPlaying) return;
    const unlock = () => {
      applyRemotePlaybackSync(remotePlayback, true);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [autoplayBlocked, isStudentLocked, remotePlayback, applyRemotePlaybackSync]);

  if (!audio) {
    return null;
  }

  const flushSeekBroadcast = () => {
    if (seekBroadcastTimerRef.current !== null) {
      window.clearTimeout(seekBroadcastTimerRef.current);
      seekBroadcastTimerRef.current = null;
    }
    const pending = latestPendingSeekRef.current;
    if (pending && syncEnabled && isTeacherHost) {
      latestPendingSeekRef.current = null;
      lastSeekBroadcastAtRef.current = Date.now();
      onBroadcastAudioSync?.(
        pending.isPlaying,
        pending.time,
        pending.options ?? syncBroadcastMetaRef.current
      );
    }
  };

  const broadcastSeekThrottled = (
    playing: boolean,
    time: number,
    immediate: boolean,
    overrideOptions?: AudioSyncBroadcastOptions
  ) => {
    if (!syncEnabled || !isTeacherHost) return;
    const options = overrideOptions ?? syncBroadcastMetaRef.current;
    if (immediate) {
      latestPendingSeekRef.current = null;
      if (seekBroadcastTimerRef.current !== null) {
        window.clearTimeout(seekBroadcastTimerRef.current);
        seekBroadcastTimerRef.current = null;
      }
      lastSeekBroadcastAtRef.current = Date.now();
      onBroadcastAudioSync?.(playing, time, options);
      return;
    }
    const now = Date.now();
    latestPendingSeekRef.current = { isPlaying: playing, time, options };
    if (now - lastSeekBroadcastAtRef.current >= 90) {
      flushSeekBroadcast();
      return;
    }
    if (seekBroadcastTimerRef.current === null) {
      seekBroadcastTimerRef.current = window.setTimeout(() => {
        flushSeekBroadcast();
      }, 90);
    }
  };

  const seekToTime = (
    nextTime: number,
    immediateBroadcast = true,
    overrideOptions?: AudioSyncBroadcastOptions
  ) => {
    if (isStudentLocked) return;
    const el = audioRef.current;
    const clamped =
      duration > 0
        ? Math.max(0, Math.min(duration, nextTime))
        : Math.max(0, nextTime);
    setCurrentTime(clamped);
    if (el && Number.isFinite(clamped)) {
      el.currentTime = clamped;
      broadcastSeekThrottled(
        !el.paused && !el.ended,
        clamped,
        immediateBroadcast,
        overrideOptions
      );
    }
  };

  const stepAudioBy = (deltaSec: number) => {
    if (isStudentLocked) return;
    const el = audioRef.current;
    const base = el ? el.currentTime : currentTime;
    seekToTime(base + deltaSec, true);
  };

  const handleSelectSpeed = (nextRate: number) => {
    if (isStudentLocked) return;
    const clean = normalizeAudioPlaybackRate(nextRate);
    setPlaybackRate(clean);
    setOpenPopover(null);
    const el = audioRef.current;
    if (el) {
      el.playbackRate = clean;
      broadcastSeekThrottled(!el.paused && !el.ended, el.currentTime, true, {
        ...syncBroadcastMetaRef.current,
        playbackRate: clean,
      });
    }
  };

  const applyLoopEndpoints = (
    nextStart: number | null,
    nextEnd: number | null,
    jumpAndPlay = false
  ) => {
    if (isStudentLocked) return;
    setLoopStartSec(nextStart);
    setLoopEndSec(nextEnd);
    const normalized = normalizeAudioLoopRange(nextStart, nextEnd);
    const el = audioRef.current;
    const meta: AudioSyncBroadcastOptions = {
      playbackRate: effectivePlaybackRate,
      loopStartSec: normalized ? normalized.startSec : null,
      loopEndSec: normalized ? normalized.endSec : null,
    };
    if (!el) return;
    if (jumpAndPlay && normalized) {
      el.currentTime = normalized.startSec;
      setCurrentTime(normalized.startSec);
      if (el.paused) {
        broadcastSeekThrottled(true, normalized.startSec, true, meta);
        void el
          .play()
          .then(() => {
            setIsPlaying(true);
            setAutoplayBlocked(false);
          })
          .catch(() => {
            setIsPlaying(false);
          });
        return;
      }
      broadcastSeekThrottled(true, normalized.startSec, true, meta);
      return;
    }
    broadcastSeekThrottled(!el.paused && !el.ended, el.currentTime, true, meta);
  };

  const handleSetLoopA = () => {
    const liveTime = Math.round((audioRef.current?.currentTime ?? currentTime) * 10) / 10;
    const keptEnd =
      loopEndSec !== null && loopEndSec - liveTime >= 0.5 ? loopEndSec : null;
    applyLoopEndpoints(liveTime, keptEnd);
  };

  const handleSetLoopB = () => {
    const liveTime = Math.round((audioRef.current?.currentTime ?? currentTime) * 10) / 10;
    const baseStart = loopStartSec ?? 0;
    if (liveTime - baseStart < 0.5) return;
    applyLoopEndpoints(baseStart, liveTime);
  };

  const handleClearLoop = () => {
    applyLoopEndpoints(null, null);
    setOpenPopover(null);
  };

  const handleLoopBookmarkSegment = (bmIndex: number) => {
    if (isStudentLocked) return;
    const bm = bookmarks[bmIndex];
    if (!bm) return;
    const nextBm = bookmarks[bmIndex + 1];
    const candidateEnd = nextBm
      ? nextBm.timeSec
      : duration > 0
        ? duration
        : null;
    if (candidateEnd === null || candidateEnd - bm.timeSec < 0.5) {
      seekToTime(bm.timeSec, true);
      return;
    }
    applyLoopEndpoints(bm.timeSec, candidateEnd, true);
    setOpenPopover(null);
  };

  const togglePlayPause = async () => {
    if (isStudentLocked) return;
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      if (effectiveLoopRange && el.currentTime >= effectiveLoopRange.endSec) {
        el.currentTime = effectiveLoopRange.startSec;
        setCurrentTime(effectiveLoopRange.startSec);
      }
      broadcastSeekThrottled(true, el.currentTime, true);
      try {
        await el.play();
        setIsPlaying(true);
        setAutoplayBlocked(false);
      } catch {
        setIsPlaying(false);
        broadcastSeekThrottled(false, el.currentTime, true);
      }
    } else {
      el.pause();
      setIsPlaying(false);
      broadcastSeekThrottled(false, el.currentTime, true);
    }
  };

  const handleRestart = () => {
    if (isStudentLocked) return;
    seekToTime(effectiveLoopRange ? effectiveLoopRange.startSec : 0, true);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    seekToTime(Number(e.target.value), false);
  };

  const handleToggleMute = () => {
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

  const loopStartPct =
    duration > 0 && effectiveLoopStart !== null
      ? Math.min(100, Math.max(0, (effectiveLoopStart / duration) * 100))
      : null;
  const loopEndPct =
    duration > 0 && effectiveLoopEnd !== null
      ? Math.min(100, Math.max(0, (effectiveLoopEnd / duration) * 100))
      : null;

  const showBookmarkButton = canEditBookmarks || bookmarks.length > 0;
  const formattedRateLabel = `${effectivePlaybackRate}x`;

  return (
    <div
      ref={barRef}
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
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          const d = el.duration;
          if (Number.isFinite(d)) setDuration(d);
          el.volume = isMuted ? 0 : volume;
          el.playbackRate = effectivePlaybackRate;
          if (syncEnabled && !isTeacherHost) {
            const pending = pendingSyncRef.current ?? remotePlayback;
            if (pending) {
              applyRemotePlaybackSync(pending, true);
            }
          }
        }}
        onCanPlay={() => {
          if (syncEnabled && !isTeacherHost && pendingSyncRef.current) {
            applyRemotePlaybackSync(pendingSyncRef.current, true);
          }
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (
            effectiveLoopRange &&
            !el.paused &&
            el.currentTime >= effectiveLoopRange.endSec
          ) {
            el.currentTime = effectiveLoopRange.startSec;
            setCurrentTime(effectiveLoopRange.startSec);
            if (isTeacherHost && syncEnabled) {
              const now = Date.now();
              if (now - lastLoopBounceAtRef.current >= 400) {
                lastLoopBounceAtRef.current = now;
                broadcastSeekThrottled(true, effectiveLoopRange.startSec, true);
              }
            }
            return;
          }
          setCurrentTime(el.currentTime);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          if (effectiveLoopRange && audioRef.current) {
            const el = audioRef.current;
            el.currentTime = effectiveLoopRange.startSec;
            setCurrentTime(effectiveLoopRange.startSec);
            void el.play().catch(() => setIsPlaying(false));
            if (isTeacherHost && syncEnabled) {
              broadcastSeekThrottled(true, effectiveLoopRange.startSec, true);
            }
            return;
          }
          setIsPlaying(false);
          if (syncEnabled && isTeacherHost) {
            onBroadcastAudioSync?.(false, 0, syncBroadcastMetaRef.current);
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
        {isPlaying ? <Pause size={18} /> : <Play size={18} />}
        <span>{isPlaying ? 'Pause' : 'Play'}</span>
      </button>

      {!isStudentLocked && (
        <>
          <button
            type="button"
            className="audio-step-btn"
            data-testid="audio-back-5s"
            onClick={() => stepAudioBy(-5)}
            title="Lùi 5 giây"
            aria-label="Lùi 5 giây"
          >
            -5s
          </button>
          <button
            type="button"
            className="audio-step-btn"
            data-testid="audio-forward-5s"
            onClick={() => stepAudioBy(5)}
            title="Tua tới 5 giây"
            aria-label="Tua tới 5 giây"
          >
            +5s
          </button>
        </>
      )}

      <button
        type="button"
        className="audio-icon-btn"
        data-testid="audio-replay"
        disabled={isStudentLocked}
        onClick={handleRestart}
        title={
          effectiveLoopRange
            ? `Phát lại từ mốc A (${formatAudioTime(effectiveLoopRange.startSec)})`
            : 'Phát lại từ đầu'
        }
        aria-label="Replay"
      >
        <RotateCcw size={16} />
      </button>

      <div className="audio-progress-group">
        <span className="audio-time" data-testid="audio-current-time">
          {formatAudioTime(currentTime)}
        </span>
        <div className="audio-slider-wrap">
          {loopStartPct !== null && loopEndPct !== null && (
            <div
              className="audio-loop-range-bar"
              style={{
                left: `${loopStartPct}%`,
                width: `${Math.max(0.5, loopEndPct - loopStartPct)}%`,
              }}
              aria-hidden="true"
            />
          )}
          {loopStartPct !== null && (
            <span
              className="audio-loop-pin is-a"
              style={{ left: `${loopStartPct}%` }}
              title={`Điểm A: ${formatAudioTime(effectiveLoopStart!)}`}
            />
          )}
          {loopEndPct !== null && (
            <span
              className="audio-loop-pin is-b"
              style={{ left: `${loopEndPct}%` }}
              title={`Điểm B: ${formatAudioTime(effectiveLoopEnd!)}`}
            />
          )}
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 100}
            step={0.1}
            value={duration > 0 ? currentTime : 0}
            onChange={handleSeek}
            onPointerUp={flushSeekBroadcast}
            onKeyUp={flushSeekBroadcast}
            onBlur={flushSeekBroadcast}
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

      {/* Speed control pill */}
      <div className="audio-popover-wrap">
        <button
          type="button"
          className={`audio-compact-pill ${
            effectivePlaybackRate !== 1 ? 'is-active' : ''
          } ${openPopover === 'speed' ? 'is-open' : ''}`}
          data-testid="btn-audio-speed"
          disabled={isStudentLocked}
          onClick={() =>
            setOpenPopover((prev) => (prev === 'speed' ? null : 'speed'))
          }
          title={
            isStudentLocked
              ? `Tốc độ phát: ${formattedRateLabel} (GV điều khiển)`
              : 'Chỉnh tốc độ phát audio'
          }
          aria-expanded={openPopover === 'speed'}
        >
          <span>{formattedRateLabel}</span>
        </button>

        {openPopover === 'speed' && !isStudentLocked && (
          <div
            className="audio-mini-popover audio-speed-popover"
            data-testid="audio-speed-popover"
          >
            {AUDIO_SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                className={`audio-speed-option ${
                  Math.abs(effectivePlaybackRate - rate) < 0.01 ? 'is-active' : ''
                }`}
                data-testid={`btn-audio-speed-${rate}`}
                onClick={() => handleSelectSpeed(rate)}
              >
                {rate}x
              </button>
            ))}
          </div>
        )}
      </div>

      {/* A-B Loop control */}
      {(!isStudentLocked || effectiveLoopRange !== null) && (
        <div className="audio-popover-wrap">
          <button
            type="button"
            className={`audio-compact-pill ${
              effectiveLoopRange ? 'is-loop-active' : ''
            } ${!effectiveLoopRange && effectiveLoopStart !== null ? 'is-loop-pending' : ''} ${
              openPopover === 'loop' ? 'is-open' : ''
            }`}
            data-testid="btn-audio-loop"
            disabled={isStudentLocked}
            onClick={() =>
              setOpenPopover((prev) => (prev === 'loop' ? null : 'loop'))
            }
            title={
              effectiveLoopRange
                ? `Đang lặp ${formatAudioTime(effectiveLoopRange.startSec)} – ${formatAudioTime(effectiveLoopRange.endSec)}`
                : 'Lặp đoạn A–B'
            }
            aria-expanded={openPopover === 'loop'}
          >
            <Repeat size={13} />
            <span>
              {effectiveLoopRange
                ? `${formatAudioTime(effectiveLoopRange.startSec)}-${formatAudioTime(effectiveLoopRange.endSec)}`
                : effectiveLoopStart !== null
                  ? `A ${formatAudioTime(effectiveLoopStart)}`
                  : 'A-B'}
            </span>
          </button>

          {openPopover === 'loop' && !isStudentLocked && (
            <div
              className="audio-mini-popover audio-loop-popover"
              data-testid="audio-loop-popover"
            >
              <div className="audio-loop-popover-head">
                <strong>Lặp đoạn A–B</strong>
                <span>
                  {effectiveLoopRange
                    ? `${formatAudioTime(effectiveLoopRange.startSec)} → ${formatAudioTime(effectiveLoopRange.endSec)}`
                    : effectiveLoopStart !== null
                      ? `Đã chọn A (${formatAudioTime(effectiveLoopStart)})`
                      : 'Chưa bật lặp'}
                </span>
              </div>
              <div className="audio-loop-actions">
                <button
                  type="button"
                  className="audio-loop-btn"
                  data-testid="btn-audio-loop-set-a"
                  onClick={handleSetLoopA}
                >
                  Đặt A ({formatAudioTime(currentTime)})
                </button>
                <button
                  type="button"
                  className="audio-loop-btn"
                  data-testid="btn-audio-loop-set-b"
                  disabled={currentTime - (loopStartSec ?? 0) < 0.5}
                  onClick={handleSetLoopB}
                  title="Điểm B phải sau điểm A tối thiểu 0.5 giây"
                >
                  Đặt B ({formatAudioTime(currentTime)})
                </button>
              </div>
              {(loopStartSec !== null || loopEndSec !== null) && (
                <button
                  type="button"
                  className="audio-loop-clear-btn"
                  data-testid="btn-audio-loop-clear"
                  onClick={handleClearLoop}
                >
                  Tắt lặp A–B
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Volume control (always adjustable locally by both teacher & student) */}
      <div className="audio-popover-wrap">
        <button
          type="button"
          className={`audio-icon-btn ${openPopover === 'volume' ? 'is-open' : ''}`}
          data-testid="audio-mute"
          onClick={() =>
            setOpenPopover((prev) => (prev === 'volume' ? null : 'volume'))
          }
          title={isMuted || volume === 0 ? 'Âm lượng: Tắt tiếng' : `Âm lượng: ${Math.round(volume * 100)}%`}
          aria-label="Âm lượng"
          aria-expanded={openPopover === 'volume'}
        >
          {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>

        {openPopover === 'volume' && (
          <div
            className="audio-mini-popover audio-volume-popover"
            data-testid="audio-volume-popover"
          >
            <button
              type="button"
              className="audio-volume-mute-btn"
              data-testid="btn-audio-toggle-mute"
              onClick={handleToggleMute}
              title={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
            >
              {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                const nextVol = Number(e.target.value);
                setVolume(nextVol);
                if (nextVol > 0 && isMuted) {
                  setIsMuted(false);
                }
              }}
              className="audio-volume-slider"
              data-testid="audio-volume-slider"
              aria-label="Thanh chỉnh âm lượng"
            />
            <span className="audio-volume-pct">
              {isMuted ? '0%' : `${Math.round(volume * 100)}%`}
            </span>
          </div>
        )}
      </div>

      {showBookmarkButton && (
        <div className="audio-bookmarks-wrap">
          <button
            type="button"
            className={`audio-bookmark-toggle-btn ${
              openPopover === 'bookmarks' ? 'is-open' : ''
            } ${bookmarks.length > 0 ? 'has-bookmarks' : ''}`}
            data-testid="btn-audio-bookmarks"
            onClick={() =>
              setOpenPopover((prev) =>
                prev === 'bookmarks' ? null : 'bookmarks'
              )
            }
            title="Gắn và nhảy nhanh tới các mốc đánh dấu Listening"
            aria-expanded={openPopover === 'bookmarks'}
          >
            <Bookmark size={14} />
            <span>Mốc{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}</span>
            <ChevronDown size={12} />
          </button>

          {openPopover === 'bookmarks' && (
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
                  bookmarks.map((bm, bmIndex) => {
                    const isActive = activeBookmarkId === bm.id;
                    const nextBm = bookmarks[bmIndex + 1];
                    const canLoopSegment =
                      !isStudentLocked &&
                      ((nextBm && nextBm.timeSec - bm.timeSec >= 0.5) ||
                        (!nextBm && duration > 0 && duration - bm.timeSec >= 0.5));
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
                        {canLoopSegment && (
                          <button
                            type="button"
                            className="audio-bookmark-loop-btn"
                            data-testid={`btn-loop-bookmark-${bm.id}`}
                            onClick={() => handleLoopBookmarkSegment(bmIndex)}
                            title={
                              nextBm
                                ? `Lặp đoạn "${bm.label}" tới "${nextBm.label}"`
                                : `Lặp từ "${bm.label}" đến hết bài`
                            }
                            aria-label={`Lặp đoạn ${bm.label}`}
                          >
                            <Repeat size={12} />
                          </button>
                        )}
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
