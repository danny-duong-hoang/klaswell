import React, { useEffect, useRef, useState } from 'react';
import {
  GripHorizontal,
  Hourglass,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ClassroomTimerState, TimerMode } from '../types';
import {
  computeTimerDisplay,
  playTimerChime,
  toggleTimerRunning,
} from '../utils/timerLogic';

interface ClassroomTimerWidgetProps {
  timer: ClassroomTimerState;
  canControl: boolean;
  isLiveClassroom: boolean;
  clockOffsetMs?: number;
  onUpdateTimer: (next: ClassroomTimerState) => void;
  onCountdownExpired?: (expiredTimer: ClassroomTimerState) => void;
}

const COUNTDOWN_PRESETS_SEC = [
  { label: '1p', sec: 60 },
  { label: '2p', sec: 120 },
  { label: '3p', sec: 180 },
  { label: '5p', sec: 300 },
  { label: '10p', sec: 600 },
  { label: '15p', sec: 900 },
];

export const ClassroomTimerWidget: React.FC<ClassroomTimerWidgetProps> = ({
  timer,
  canControl,
  isLiveClassroom,
  clockOffsetMs = 0,
  onUpdateTimer,
  onCountdownExpired,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + clockOffsetMs);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [customMin, setCustomMin] = useState<string>(() =>
    String(Math.floor(timer.durationMs / 60000))
  );
  const [customSec, setCustomSec] = useState<string>(() =>
    String(Math.floor((timer.durationMs % 60000) / 1000))
  );
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const widgetRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const handledExpiryKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setNowMs(Date.now() + clockOffsetMs);
    if (!timer.running) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 150);
    return () => window.clearInterval(id);
  }, [timer.running, timer.startedAt, timer.accumulatedMs, clockOffsetMs]);

  useEffect(() => {
    setCustomMin(String(Math.floor(timer.durationMs / 60000)));
    setCustomSec(String(Math.floor((timer.durationMs % 60000) / 1000)));
  }, [timer.durationMs]);

  const display = computeTimerDisplay(timer, nowMs);

  // Reset expiry guard whenever teacher resets or starts a fresh run
  const expiryKey = `${timer.runId}-${timer.durationMs}-${timer.mode}`;
  useEffect(() => {
    if (!timer.visible || timer.mode !== 'countdown' || !display.isExpired) {
      if (handledExpiryKeyRef.current && !display.isExpired) {
        handledExpiryKeyRef.current = null;
      }
      return;
    }
    if (!timer.running) return;
    if (handledExpiryKeyRef.current === expiryKey) return;

    handledExpiryKeyRef.current = expiryKey;
    if (!isMuted) {
      playTimerChime();
    }
    if (canControl) {
      onCountdownExpired?.(timer);
    }
  }, [
    timer,
    display.isExpired,
    expiryKey,
    isMuted,
    canControl,
    onCountdownExpired,
  ]);

  if (!timer.visible) return null;

  const refNow = Date.now() + clockOffsetMs;

  const handleTogglePlay = () => {
    if (!canControl) return;
    onUpdateTimer(toggleTimerRunning(timer, refNow));
  };

  const handleReset = () => {
    if (!canControl) return;
    handledExpiryKeyRef.current = null;
    onUpdateTimer({
      ...timer,
      running: false,
      accumulatedMs: 0,
      startedAt: null,
      runId: timer.runId + 1,
    });
  };

  const handleSwitchMode = (nextMode: TimerMode) => {
    if (!canControl || timer.mode === nextMode) return;
    handledExpiryKeyRef.current = null;
    onUpdateTimer({
      ...timer,
      mode: nextMode,
      running: false,
      accumulatedMs: 0,
      startedAt: null,
      runId: timer.runId + 1,
    });
  };

  const handleSelectPresetSec = (sec: number) => {
    if (!canControl) return;
    handledExpiryKeyRef.current = null;
    onUpdateTimer({
      ...timer,
      mode: 'countdown',
      running: false,
      durationMs: Math.max(1000, sec * 1000),
      accumulatedMs: 0,
      startedAt: null,
      runId: timer.runId + 1,
    });
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canControl) return;
    const m = Math.max(0, Math.min(720, Number.parseInt(customMin || '0', 10) || 0));
    const s = Math.max(0, Math.min(59, Number.parseInt(customSec || '0', 10) || 0));
    const totalMs = Math.max(1000, (m * 60 + s) * 1000);
    handledExpiryKeyRef.current = null;
    onUpdateTimer({
      ...timer,
      mode: 'countdown',
      running: false,
      durationMs: totalMs,
      accumulatedMs: 0,
      startedAt: null,
      runId: timer.runId + 1,
    });
  };

  const handleCloseWidget = () => {
    if (!canControl) {
      setIsMinimized(true);
      return;
    }
    const paused = timer.running
      ? toggleTimerRunning(timer, refNow)
      : timer;
    onUpdateTimer({
      ...paused,
      visible: false,
    });
  };

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const el = widgetRef.current;
    if (!el) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: rect.left,
      originY: rect.top,
    };
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = widgetRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !el) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const maxX = Math.max(8, window.innerWidth - el.offsetWidth - 8);
    const maxY = Math.max(8, window.innerHeight - el.offsetHeight - 8);
    setPos({
      x: Math.max(8, Math.min(maxX, Math.round(drag.originX + dx))),
      y: Math.max(8, Math.min(maxY, Math.round(drag.originY + dy))),
    });
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  const positionStyle: React.CSSProperties = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px`, right: 'auto' }
    : {};

  if (isMinimized) {
    return (
      <div
        ref={widgetRef}
        className={`classroom-timer-pill is-${display.urgency}`}
        data-testid="classroom-timer-pill"
        style={positionStyle}
        onPointerDown={handleDragPointerDown}
        onPointerMove={handleDragPointerMove}
        onPointerUp={handleDragPointerUp}
        onPointerCancel={handleDragPointerUp}
      >
        {timer.mode === 'countdown' ? (
          <Hourglass size={14} />
        ) : (
          <Timer size={14} />
        )}
        <span className="classroom-timer-pill-time" data-testid="timer-readout">
          {display.formatted}
        </span>
        {canControl && (
          <button
            type="button"
            className="timer-mini-icon-btn"
            data-testid="btn-timer-start-pause"
            onClick={handleTogglePlay}
            title={timer.running ? 'Tạm dừng' : 'Bắt đầu'}
          >
            {timer.running ? <Pause size={13} /> : <Play size={13} />}
          </button>
        )}
        <button
          type="button"
          className="timer-mini-icon-btn"
          data-testid="btn-timer-expand"
          onClick={() => setIsMinimized(false)}
          title="Mở rộng đồng hồ"
        >
          <Maximize2 size={13} />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={widgetRef}
      className={`classroom-timer-card is-${display.urgency} ${
        canControl ? 'is-teacher-timer' : 'is-student-timer'
      }`}
      data-testid="classroom-timer-widget"
      style={positionStyle}
    >
      {/* Drag Handle Header */}
      <div
        className="classroom-timer-drag-handle"
        onPointerDown={handleDragPointerDown}
        onPointerMove={handleDragPointerMove}
        onPointerUp={handleDragPointerUp}
        onPointerCancel={handleDragPointerUp}
        title="Kéo để di chuyển đồng hồ tới vị trí khác"
      >
        <div className="classroom-timer-handle-title">
          <GripHorizontal size={14} />
          {timer.mode === 'countdown' ? (
            <Hourglass size={14} />
          ) : (
            <Timer size={14} />
          )}
          <span>
            {timer.mode === 'countdown' ? 'Đếm ngược' : 'Đếm xuôi'}
          </span>
        </div>

        <div className="classroom-timer-handle-actions">
          <button
            type="button"
            className="timer-mini-icon-btn"
            data-testid="btn-timer-mute"
            onClick={() => setIsMuted((m) => !m)}
            title={isMuted ? 'Bật chuông báo hết giờ' : 'Tắt chuông báo'}
          >
            {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <button
            type="button"
            className="timer-mini-icon-btn"
            data-testid="btn-timer-minimize"
            onClick={() => setIsMinimized(true)}
            title="Thu gọn thành pill nhỏ"
          >
            <Minimize2 size={13} />
          </button>
          {canControl && (
            <button
              type="button"
              className="timer-mini-icon-btn"
              data-testid="btn-timer-close"
              onClick={handleCloseWidget}
              title="Ẩn đồng hồ khỏi lớp học"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switch (Teacher / Host only) */}
      {canControl && (
        <div className="classroom-timer-mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={timer.mode === 'countdown'}
            className={`timer-mode-tab ${
              timer.mode === 'countdown' ? 'is-active' : ''
            }`}
            data-testid="btn-timer-mode-countdown"
            onClick={() => handleSwitchMode('countdown')}
          >
            Đếm ngược
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={timer.mode === 'countup'}
            className={`timer-mode-tab ${
              timer.mode === 'countup' ? 'is-active' : ''
            }`}
            data-testid="btn-timer-mode-countup"
            onClick={() => handleSwitchMode('countup')}
          >
            Đếm xuôi
          </button>
        </div>
      )}

      {/* Large Classroom Clock Readout */}
      <div className="classroom-timer-clock-box">
        <div className="classroom-timer-readout" data-testid="timer-readout">
          {display.formatted}
        </div>
        <div className="classroom-timer-substatus" data-testid="timer-status-text">
          {display.isExpired
            ? 'Hết giờ!'
            : timer.running
              ? 'Đang chạy'
              : timer.accumulatedMs > 0
                ? 'Tạm dừng'
                : 'Sẵn sàng'}
        </div>
        {timer.mode === 'countdown' && (
          <div className="classroom-timer-progress-track">
            <div
              className="classroom-timer-progress-fill"
              style={{ width: `${Math.round(display.progressFraction * 100)}%` }}
            />
          </div>
        )}
      </div>

      {/* Teacher Controls */}
      {canControl && (
        <>
          {timer.mode === 'countdown' && (
            <>
              <div className="classroom-timer-presets">
                {COUNTDOWN_PRESETS_SEC.map((p) => (
                  <button
                    key={p.sec}
                    type="button"
                    className={`timer-preset-chip ${
                      timer.durationMs === p.sec * 1000 ? 'is-active' : ''
                    }`}
                    data-testid={`btn-timer-preset-${p.sec}`}
                    onClick={() => handleSelectPresetSec(p.sec)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <form
                className="classroom-timer-custom-form"
                onSubmit={handleApplyCustom}
              >
                <input
                  type="number"
                  min={0}
                  max={720}
                  value={customMin}
                  onChange={(e) => setCustomMin(e.target.value)}
                  className="timer-num-input"
                  data-testid="input-timer-minutes"
                  aria-label="Phút"
                />
                <span>:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={customSec}
                  onChange={(e) => setCustomSec(e.target.value)}
                  className="timer-num-input"
                  data-testid="input-timer-seconds"
                  aria-label="Giây"
                />
                <button
                  type="submit"
                  className="timer-apply-btn"
                  data-testid="btn-timer-apply-custom"
                >
                  Đặt
                </button>
              </form>
            </>
          )}

          <div className="classroom-timer-actions">
            <button
              type="button"
              className={`timer-primary-btn ${
                timer.running ? 'is-pause' : 'is-start'
              }`}
              data-testid="btn-timer-start-pause"
              onClick={handleTogglePlay}
            >
              {timer.running ? <Pause size={15} /> : <Play size={15} />}
              <span>
                {timer.running
                  ? 'Tạm dừng'
                  : timer.accumulatedMs > 0 && !display.isExpired
                    ? 'Tiếp tục'
                    : 'Bắt đầu'}
              </span>
            </button>

            <button
              type="button"
              className="timer-secondary-btn"
              data-testid="btn-timer-reset"
              onClick={handleReset}
              title="Đặt lại từ đầu"
            >
              <RotateCcw size={15} />
              <span>Đặt lại</span>
            </button>
          </div>

          {timer.mode === 'countdown' && isLiveClassroom && (
            <label
              className="classroom-timer-autolock"
              data-testid="label-timer-autolock"
            >
              <input
                type="checkbox"
                data-testid="checkbox-timer-autolock"
                checked={timer.autoLockOnExpire}
                onChange={(e) =>
                  onUpdateTimer({
                    ...timer,
                    autoLockOnExpire: e.target.checked,
                  })
                }
              />
              <Lock size={13} />
              <span>Tự khóa vẽ HS khi hết giờ</span>
            </label>
          )}
        </>
      )}
    </div>
  );
};
