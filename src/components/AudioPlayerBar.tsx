import React, { useEffect, useRef, useState } from 'react';
import { Lock, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { AudioAsset, AudioPlaybackState } from '../types';

interface AudioPlayerBarProps {
  audio: AudioAsset | null;
  syncEnabled?: boolean;
  isTeacherHost?: boolean;
  remotePlayback?: AudioPlaybackState | null;
  onBroadcastAudioSync?: (isPlaying: boolean, currentTime: number) => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  audio,
  syncEnabled = false,
  isTeacherHost = true,
  remotePlayback = null,
  onBroadcastAudioSync,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const lastRemoteUpdatedAtRef = useRef<number>(0);
  const prevSyncEnabledRef = useRef<boolean>(syncEnabled);

  const isStudentLocked = syncEnabled && !isTeacherHost;

  // Reset playback state whenever audio file changes
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAutoplayBlocked(false);
    lastRemoteUpdatedAtRef.current = 0;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [audio?.url]);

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
    return (
      <div className="audio-empty-banner" data-testid="no-audio-notice" role="status">
        <VolumeX size={18} className="audio-empty-icon" />
        <span>
          Chưa có file nghe — Giáo viên có thể tải lên file audio (MP3) ở mục{' '}
          <strong>Thiết lập đề &amp; Audio</strong>.
        </span>
      </div>
    );
  }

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
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setCurrentTime(0);
    if (syncEnabled && isTeacherHost) {
      onBroadcastAudioSync?.(!el.paused && !el.ended, 0);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isStudentLocked) return;
    const nextTime = Number(e.target.value);
    const el = audioRef.current;
    setCurrentTime(nextTime);
    if (el && Number.isFinite(nextTime)) {
      el.currentTime = nextTime;
      if (syncEnabled && isTeacherHost) {
        onBroadcastAudioSync?.(!el.paused && !el.ended, nextTime);
      }
    }
  };

  const handleToggleMute = () => {
    if (isStudentLocked) return;
    setIsMuted((prev) => !prev);
  };

  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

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
          {formatTime(currentTime)}
        </span>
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
        <span className="audio-time" data-testid="audio-duration">
          {formatTime(duration)}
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
