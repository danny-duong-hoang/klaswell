import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Dices, RefreshCw, Sparkles, Trophy, X } from 'lucide-react';
import type { GamificationEvent, ParticipantInfo } from '../types';
import { Trophy3DCanvas } from './Trophy3DCanvas';
import {
  buildPodiumEntries,
  computeWheelTargetAngle,
  fireCelebrationConfetti,
  getDiceFaceRotation,
  playDiceRollSound,
  playFanfareSound,
} from '../utils/gamificationLogic';

function createDiceFaceTexture(
  THREE: typeof import('three'),
  value: number
) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);

    // Soft bevel border
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);

    const pipColor = value === 1 || value === 4 ? '#ef4444' : '#0f172a';
    ctx.fillStyle = pipColor;

    const coords: Record<number, Array<[number, number]>> = {
      1: [[128, 128]],
      2: [
        [72, 72],
        [184, 184],
      ],
      3: [
        [72, 72],
        [128, 128],
        [184, 184],
      ],
      4: [
        [72, 72],
        [184, 72],
        [72, 184],
        [184, 184],
      ],
      5: [
        [72, 72],
        [184, 72],
        [128, 128],
        [72, 184],
        [184, 184],
      ],
      6: [
        [72, 66],
        [184, 66],
        [72, 128],
        [184, 128],
        [72, 190],
        [184, 190],
      ],
    };

    for (const [x, y] of coords[value] ?? coords[1]) {
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface Dice3DModalProps {
  event: Extract<GamificationEvent, { kind: 'dice_roll' }>;
  isTeacher: boolean;
  effectsEnabled: boolean;
  onRollAgain: () => void;
  onClose: () => void;
}

export const Dice3DModal: React.FC<Dice3DModalProps> = ({
  event,
  isTeacher,
  effectsEnabled,
  onRollAgain,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [settled, setSettled] = useState(!effectsEnabled);
  const [webglFallback, setWebglFallback] = useState(!effectsEnabled);

  useEffect(() => {
    playDiceRollSound();
    if (!effectsEnabled) {
      setSettled(true);
      setWebglFallback(true);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let rafId = 0;
    let disposeAll: (() => void) | null = null;
    setSettled(false);
    setWebglFallback(false);

    const settleTimer = window.setTimeout(() => {
      if (!cancelled) setSettled(true);
    }, 1150);

    void import('three')
      .then((THREE) => {
        if (cancelled || !canvasRef.current) return;
        let renderer: InstanceType<typeof THREE.WebGLRenderer>;
        try {
          renderer = new THREE.WebGLRenderer({
            canvas: canvasRef.current,
            alpha: true,
            antialias: true,
            powerPreference: 'low-power',
          });
        } catch {
          setWebglFallback(true);
          setSettled(true);
          return;
        }

        const size = 210;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(size, size, false);
        renderer.setClearColor(0x000000, 0);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
        camera.position.set(0, 0.4, 5.2);
        camera.lookAt(0, 0, 0);

        scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.35));
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
        keyLight.position.set(3, 5, 5);
        scene.add(keyLight);

        // BoxGeometry material order: +X, -X, +Y, -Y, +Z, -Z
        // Matches getDiceFaceRotation: +X=2, -X=5, +Y=3, -Y=4, +Z=1, -Z=6
        const faceOrder = [2, 5, 3, 4, 1, 6];
        const textures = faceOrder.map((v) => createDiceFaceTexture(THREE, v));
        const materials = textures.map(
          (map) =>
            new THREE.MeshStandardMaterial({
              map,
              roughness: 0.25,
              metalness: 0.05,
            })
        );

        const geo = new THREE.BoxGeometry(1.75, 1.75, 1.75);
        const die = new THREE.Mesh(geo, materials);
        scene.add(die);

        const targetRot = getDiceFaceRotation(event.value);
        const startX = targetRot.x + Math.PI * 4 + 0.8;
        const startY = targetRot.y + Math.PI * 6 - 0.6;
        const startTime = performance.now();
        const durationMs = 1100;

        const animate = (now: number) => {
          if (cancelled) return;
          const t = Math.min(1, (now - startTime) / durationMs);
          const eased = 1 - Math.pow(1 - t, 3);
          die.rotation.x = startX + (targetRot.x - startX) * eased;
          die.rotation.y = startY + (targetRot.y - startY) * eased;
          die.position.y = Math.sin(t * Math.PI) * 0.65;
          die.scale.setScalar(0.88 + 0.12 * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.5));
          renderer.render(scene, camera);
          if (t < 1) {
            rafId = window.requestAnimationFrame(animate);
          } else {
            setSettled(true);
          }
        };
        rafId = window.requestAnimationFrame(animate);

        disposeAll = () => {
          window.cancelAnimationFrame(rafId);
          geo.dispose();
          materials.forEach((m) => m.dispose());
          textures.forEach((tx) => tx.dispose());
          renderer.dispose();
        };
      })
      .catch(() => {
        if (!cancelled) {
          setWebglFallback(true);
          setSettled(true);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(settleTimer);
      disposeAll?.();
    };
  }, [event.eventId, event.value, effectsEnabled]);

  return (
    <div
      className="modal-backdrop gamification-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="dice-3d-modal"
      onClick={onClose}
    >
      <motion.div
        className="gamification-modal-card"
        initial={{ opacity: 0, scale: 0.85, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="live-modal-title-row">
            <Dices size={20} className="live-modal-icon" />
            <h2 className="modal-title">Xúc xắc 3D lớp học</h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="dice-3d-stage">
          {webglFallback ? (
            <motion.div
              className="dice-fallback-face"
              initial={{ rotate: -180, scale: 0.6 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            >
              {event.value}
            </motion.div>
          ) : (
            <canvas
              ref={canvasRef}
              className="dice-3d-canvas"
              style={{ width: 210, height: 210 }}
            />
          )}
        </div>

        <div className="gamification-result-box">
          {settled ? (
            <motion.div
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="dice-result-pill"
              data-testid="dice-result-value"
            >
              Kết quả: <strong>{event.value} điểm</strong>
            </motion.div>
          ) : (
            <span className="gamification-rolling-text">Đang tung xúc xắc...</span>
          )}
        </div>

        <div className="modal-actions gamification-modal-actions">
          {isTeacher && (
            <button
              type="button"
              className="modal-btn is-primary"
              data-testid="btn-dice-roll-again"
              onClick={onRollAgain}
            >
              <RefreshCw size={15} />
              <span>Tung lại</span>
            </button>
          )}
          <button type="button" className="modal-btn cancel" onClick={onClose}>
            Đóng
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const WHEEL_COLORS = [
  '#2563eb',
  '#f59e0b',
  '#10b981',
  '#ec4899',
  '#8b5cf6',
  '#ef4444',
  '#06b6d4',
  '#f97316',
];

interface LuckyWheelModalProps {
  event: Extract<GamificationEvent, { kind: 'wheel_spin' }>;
  isTeacher: boolean;
  effectsEnabled: boolean;
  onSpinAgain: () => void;
  onAwardWinnerTrophy: (winnerId: string) => void;
  onClose: () => void;
}

export const LuckyWheelModal: React.FC<LuckyWheelModalProps> = ({
  event,
  isTeacher,
  effectsEnabled,
  onSpinAgain,
  onAwardWinnerTrophy,
  onClose,
}) => {
  const [settled, setSettled] = useState(!effectsEnabled);
  const [targetAngle, setTargetAngle] = useState(0);

  const winnerIndex = useMemo(() => {
    const idx = event.candidates.findIndex((c) => c.id === event.winnerId);
    return idx >= 0 ? idx : 0;
  }, [event.candidates, event.winnerId]);

  useEffect(() => {
    const nextAngle = computeWheelTargetAngle(
      winnerIndex,
      event.candidates.length,
      0,
      5
    );
    setTargetAngle(nextAngle);
    if (!effectsEnabled) {
      setSettled(true);
      playFanfareSound();
      return;
    }
    setSettled(false);
    const timer = window.setTimeout(() => {
      setSettled(true);
      playFanfareSound();
      fireCelebrationConfetti('winner', effectsEnabled);
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [event.eventId, event.candidates.length, winnerIndex, effectsEnabled]);

  const total = Math.max(1, event.candidates.length);
  const sliceAngleRad = (Math.PI * 2) / total;
  const cx = 130;
  const cy = 130;
  const radius = 122;

  return (
    <div
      className="modal-backdrop gamification-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="lucky-wheel-modal"
      onClick={onClose}
    >
      <motion.div
        className="gamification-modal-card is-wheel"
        initial={{ opacity: 0, scale: 0.88, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="live-modal-title-row">
            <Sparkles size={20} className="live-modal-icon" />
            <h2 className="modal-title">Vòng quay gọi tên</h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="lucky-wheel-wrap">
          <div className="lucky-wheel-pointer" aria-hidden="true" />
          <motion.div
            key={event.eventId}
            className="lucky-wheel-rotor"
            initial={{ rotate: 0 }}
            animate={{ rotate: targetAngle }}
            transition={
              effectsEnabled
                ? { duration: 3.3, ease: [0.15, 0.85, 0.25, 1] }
                : { duration: 0 }
            }
          >
            <svg viewBox="0 0 260 260" width="260" height="260">
              {event.candidates.map((cand, idx) => {
                const startA = idx * sliceAngleRad - Math.PI / 2;
                const endA = (idx + 1) * sliceAngleRad - Math.PI / 2;
                const midA = (startA + endA) / 2;
                const x1 = cx + radius * Math.cos(startA);
                const y1 = cy + radius * Math.sin(startA);
                const x2 = cx + radius * Math.cos(endA);
                const y2 = cy + radius * Math.sin(endA);
                const largeArc = sliceAngleRad > Math.PI ? 1 : 0;
                const path =
                  total === 1
                    ? `M ${cx} ${cy} m -${radius} 0 a ${radius} ${radius} 0 1 0 ${radius * 2} 0 a ${radius} ${radius} 0 1 0 -${radius * 2} 0`
                    : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                const textR = radius * 0.64;
                const tx = cx + textR * Math.cos(midA);
                const ty = cy + textR * Math.sin(midA);
                const rotDeg = (midA * 180) / Math.PI;
                const fill = WHEEL_COLORS[idx % WHEEL_COLORS.length];
                const label =
                  cand.name.length > 10 ? `${cand.name.slice(0, 9)}…` : cand.name;
                return (
                  <g key={cand.id}>
                    <path d={path} fill={fill} stroke="#ffffff" strokeWidth="2.5" />
                    <text
                      x={tx}
                      y={ty}
                      fill="#ffffff"
                      fontSize={total > 10 ? 10 : 12.5}
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${rotDeg} ${tx} ${ty})`}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
              <circle cx={cx} cy={cy} r="20" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
              <circle cx={cx} cy={cy} r="7" fill="#f59e0b" />
            </svg>
          </motion.div>
        </div>

        <div className="gamification-result-box">
          {settled ? (
            <motion.div
              className="wheel-winner-pill"
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              data-testid="wheel-winner-name"
            >
              🎉 Chúc mừng: <strong>{event.winnerName}</strong>
            </motion.div>
          ) : (
            <span className="gamification-rolling-text">
              Đang quay chọn học sinh...
            </span>
          )}
        </div>

        <div className="modal-actions gamification-modal-actions">
          {isTeacher && settled && (
            <button
              type="button"
              className="modal-btn is-trophy"
              data-testid="btn-wheel-award-trophy"
              onClick={() => onAwardWinnerTrophy(event.winnerId)}
            >
              <Trophy size={15} />
              <span>+1 Cúp</span>
            </button>
          )}
          {isTeacher && (
            <button
              type="button"
              className="modal-btn is-primary"
              data-testid="btn-wheel-spin-again"
              onClick={onSpinAgain}
            >
              <RefreshCw size={15} />
              <span>Quay tiếp</span>
            </button>
          )}
          <button type="button" className="modal-btn cancel" onClick={onClose}>
            Đóng
          </button>
        </div>
      </motion.div>
    </div>
  );
};

interface ClassPodiumModalProps {
  participants: ParticipantInfo[];
  effectsEnabled: boolean;
  onClose: () => void;
}

export const ClassPodiumModal: React.FC<ClassPodiumModalProps> = ({
  participants,
  effectsEnabled,
  onClose,
}) => {
  const entries = useMemo(
    () => buildPodiumEntries(participants),
    [participants]
  );
  const rank1 = entries.find((e) => e.rank === 1) ?? null;
  const rank2 = entries.find((e) => e.rank === 2) ?? null;
  const rank3 = entries.find((e) => e.rank === 3) ?? null;

  useEffect(() => {
    playFanfareSound();
    fireCelebrationConfetti('podium', effectsEnabled);
  }, [effectsEnabled]);

  const orderedSlots = [rank2, rank1, rank3];

  return (
    <div
      className="modal-backdrop gamification-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="class-podium-modal"
      onClick={onClose}
    >
      <motion.div
        className="gamification-modal-card is-podium"
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="live-modal-title-row">
            <Trophy size={20} className="live-modal-icon" />
            <h2 className="modal-title">Bục Vinh Danh Lớp Học</h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="podium-trophy-hero">
          <Trophy3DCanvas size={92} enabled={effectsEnabled} />
        </div>

        {entries.length === 0 ? (
          <p className="gamification-empty-text">
            Chưa có học sinh nào trên bảng vinh danh.
          </p>
        ) : (
          <div className="podium-stage">
            {orderedSlots.map((entry, idx) => {
              if (!entry) {
                return <div key={`empty-${idx}`} className="podium-col is-empty" />;
              }
              const barHeight =
                entry.rank === 1 ? 128 : entry.rank === 2 ? 94 : 72;
              const delay =
                entry.rank === 1 ? 0.25 : entry.rank === 2 ? 0.12 : 0.02;
              return (
                <div
                  key={entry.student.id}
                  className={`podium-col rank-${entry.rank}`}
                  data-testid={`podium-rank-${entry.rank}`}
                >
                  <motion.div
                    className="podium-student-badge"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: delay + 0.18, duration: 0.35 }}
                  >
                    <span className="podium-student-name">
                      {entry.student.name}
                    </span>
                    <span className="podium-student-trophies">
                      🏆 {entry.student.trophiesCount ?? 0}
                    </span>
                  </motion.div>
                  <motion.div
                    className="podium-bar"
                    initial={{ height: 0, opacity: 0.5 }}
                    animate={{ height: barHeight, opacity: 1 }}
                    transition={{
                      delay,
                      type: 'spring',
                      stiffness: 200,
                      damping: 18,
                    }}
                  >
                    <span className="podium-rank-num">#{entry.rank}</span>
                  </motion.div>
                </div>
              );
            })}
          </div>
        )}

        <div className="modal-actions gamification-modal-actions">
          <button
            type="button"
            className="modal-btn is-primary"
            onClick={onClose}
          >
            Tuyệt vời!
          </button>
        </div>
      </motion.div>
    </div>
  );
};
