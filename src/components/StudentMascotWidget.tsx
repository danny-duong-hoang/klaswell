import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Sparkles, Trophy } from 'lucide-react';
import { getMascotEvolution } from '../utils/gamificationLogic';

interface StudentMascotWidgetProps {
  trophiesCount: number;
  isHandRaised: boolean;
  isSubmitted: boolean;
  celebrationKey: number | null;
}

export const StudentMascotWidget: React.FC<StudentMascotWidgetProps> = ({
  trophiesCount,
  isHandRaised,
  isSubmitted,
  celebrationKey,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const evolution = getMascotEvolution(trophiesCount);

  useEffect(() => {
    if (!celebrationKey) return;
    setIsCelebrating(true);
    setBubbleText(
      evolution.hasGoldenCrown
        ? 'Đỉnh cao Hoàng Kim!'
        : evolution.hasStarGlasses
          ? 'Siêu sao giỏi quá!'
          : evolution.hasGradCap
            ? 'Tuyệt vời! Cố lên!'
            : 'Yay! +Cúp mới!'
    );
    const timer = window.setTimeout(() => {
      setIsCelebrating(false);
      setBubbleText(null);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [
    celebrationKey,
    evolution.hasGoldenCrown,
    evolution.hasStarGlasses,
    evolution.hasGradCap,
  ]);

  const statusBubble =
    bubbleText ??
    (isHandRaised
      ? 'Đang giơ tay chờ GV!'
      : isSubmitted
        ? 'Đã nộp bài rồi!'
        : null);

  if (collapsed) {
    return (
      <button
        type="button"
        className="mascot-collapsed-pill"
        data-testid="student-mascot-widget"
        onClick={() => setCollapsed(false)}
        title={`Mở linh vật ${evolution.title}`}
      >
        <span aria-hidden="true">🦉</span>
        <Trophy size={13} />
        <strong>{trophiesCount}</strong>
      </button>
    );
  }

  return (
    <motion.div
      className={`student-mascot-widget tier-${evolution.tier}`}
      data-testid="student-mascot-widget"
      initial={{ opacity: 0, y: 18, scale: 0.9 }}
      animate={{
        opacity: 1,
        y: isCelebrating ? [0, -14, 0, -10, 0] : 0,
        scale: isCelebrating ? [1, 1.08, 1] : 1,
      }}
      transition={
        isCelebrating
          ? { duration: 0.9, ease: 'easeInOut' }
          : { type: 'spring', stiffness: 300, damping: 24 }
      }
    >
      {statusBubble && (
        <motion.div
          className="mascot-speech-bubble"
          initial={{ opacity: 0, y: 6, scale: 0.85 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
        >
          {statusBubble}
        </motion.div>
      )}

      <div className="mascot-card-inner">
        <button
          type="button"
          className="mascot-collapse-btn"
          onClick={() => setCollapsed(true)}
          title="Thu gọn linh vật"
          aria-label="Thu gọn linh vật"
        >
          <ChevronDown size={13} />
        </button>

        <svg
          className={`mascot-owl-svg ${isCelebrating ? 'is-cheering' : ''}`}
          viewBox="0 0 88 92"
          width="62"
          height="66"
          aria-hidden="true"
        >
          {/* Tier 3 Aura */}
          {evolution.hasGoldenCrown && (
            <circle
              cx="44"
              cy="48"
              r="37"
              fill="rgba(250, 204, 21, 0.2)"
              className="mascot-aura"
            />
          )}

          {/* Left & Right Wings */}
          <ellipse
            cx="17"
            cy="58"
            rx="9"
            ry="17"
            fill="#2563eb"
            transform={isCelebrating ? 'rotate(-36 17 58)' : 'rotate(-14 17 58)'}
            className="mascot-wing-left"
          />
          <ellipse
            cx="71"
            cy="58"
            rx="9"
            ry="17"
            fill="#2563eb"
            transform={isCelebrating ? 'rotate(36 71 58)' : 'rotate(14 71 58)'}
            className="mascot-wing-right"
          />

          {/* Feet */}
          <ellipse cx="35" cy="82" rx="7" ry="4" fill="#f59e0b" />
          <ellipse cx="53" cy="82" rx="7" ry="4" fill="#f59e0b" />

          {/* Body */}
          <ellipse cx="44" cy="54" rx="26" ry="28" fill="#3b82f6" />
          <ellipse cx="44" cy="60" rx="18" ry="18" fill="#dbeafe" />

          {/* Ears / Tufts */}
          <polygon points="24,33 19,18 35,28" fill="#1d4ed8" />
          <polygon points="64,33 69,18 53,28" fill="#1d4ed8" />

          {/* Face disk */}
          <circle cx="34" cy="43" r="10" fill="#ffffff" />
          <circle cx="54" cy="43" r="10" fill="#ffffff" />

          {/* Blinking Eyes */}
          <g className="mascot-eyes">
            <circle cx="35" cy="43" r="4.5" fill="#0f172a" />
            <circle cx="53" cy="43" r="4.5" fill="#0f172a" />
            <circle cx="36.5" cy="41.5" r="1.6" fill="#ffffff" />
            <circle cx="54.5" cy="41.5" r="1.6" fill="#ffffff" />
          </g>

          {/* Cheeks */}
          <ellipse cx="25" cy="50" rx="4" ry="2.5" fill="#fda4af" opacity="0.7" />
          <ellipse cx="63" cy="50" rx="4" ry="2.5" fill="#fda4af" opacity="0.7" />

          {/* Beak */}
          <polygon points="44,46 39,53 49,53" fill="#f59e0b" />

          {/* Tier 1: Graduation Cap */}
          {evolution.hasGradCap && !evolution.hasGoldenCrown && (
            <g>
              <polygon points="44,12 18,22 44,30 70,22" fill="#1e293b" />
              <rect x="33" y="25" width="22" height="7" rx="3" fill="#334155" />
              <line
                x1="67"
                y1="22"
                x2="72"
                y2="34"
                stroke="#facc15"
                strokeWidth="2.5"
              />
              <circle cx="72" cy="35" r="2.8" fill="#facc15" />
            </g>
          )}

          {/* Tier 2: Star Glasses & Scarf */}
          {evolution.hasStarGlasses && (
            <g>
              <circle
                cx="34"
                cy="43"
                r="11.5"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.6"
              />
              <circle
                cx="54"
                cy="43"
                r="11.5"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.6"
              />
              <line
                x1="45"
                y1="43"
                x2="43"
                y2="43"
                stroke="#f59e0b"
                strokeWidth="2.6"
              />
              <path
                d="M27 65 Q44 73 61 65"
                stroke="#f43f5e"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          )}

          {/* Tier 3: Golden Crown */}
          {evolution.hasGoldenCrown && (
            <g>
              <polygon
                points="28,28 26,11 36,20 44,6 52,20 62,11 60,28"
                fill="#facc15"
                stroke="#ca8a04"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="44" cy="14" r="2.5" fill="#ef4444" />
            </g>
          )}
        </svg>

        <div className="mascot-meta">
          <span className="mascot-title">{evolution.title}</span>
          <span className="mascot-trophies">
            <Trophy size={11} />
            <b>{trophiesCount}</b>
            {evolution.nextMilestone !== null && (
              <span className="mascot-next">/{evolution.nextMilestone}</span>
            )}
            {evolution.hasGoldenCrown && <Sparkles size={11} />}
          </span>
        </div>
      </div>
    </motion.div>
  );
};
