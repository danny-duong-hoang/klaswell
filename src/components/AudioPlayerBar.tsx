import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { AudioAsset } from '../types';

interface AudioPlayerBarProps {
  audio: AudioAsset | null;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({ audio }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  // Reset playback state whenever audio file changes
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [audio?.url]);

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
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleRestart = () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setCurrentTime(0);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    const el = audioRef.current;
    setCurrentTime(nextTime);
    if (el && Number.isFinite(nextTime)) {
      el.currentTime = nextTime;
    }
  };

  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="audio-player-bar" data-testid="audio-player">
      <audio
        ref={audioRef}
        src={audio.url}
        preload="metadata"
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
        onEnded={() => setIsPlaying(false)}
      />

      <button
        type="button"
        className={`audio-play-btn ${isPlaying ? 'is-playing' : ''}`}
        data-testid="audio-play-pause"
        onClick={togglePlayPause}
        aria-label={isPlaying ? 'Pause' : 'Play'}
      >
        {isPlaying ? <Pause size={20} /> : <Play size={20} />}
        <span>{isPlaying ? 'Pause' : 'Play'}</span>
      </button>

      <button
        type="button"
        className="audio-icon-btn"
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
          disabled={duration <= 0}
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
        onClick={() => setIsMuted((prev) => !prev)}
        title={isMuted ? 'Unmute' : 'Mute'}
        aria-label={isMuted ? 'Unmute' : 'Mute'}
      >
        {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
    </div>
  );
};
