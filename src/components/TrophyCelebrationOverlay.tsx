import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { Trophy3DCanvas } from './Trophy3DCanvas';
import { fireCelebrationConfetti } from '../utils/gamificationLogic';

interface TrophyCelebrationOverlayProps {
  studentName: string;
  teacherName: string;
  delta: number;
  totalCount: number;
  comboCount: number;
  effectsEnabled: boolean;
  onDismiss: () => void;
}

export const TrophyCelebrationOverlay: React.FC<TrophyCelebrationOverlayProps> = ({
  studentName,
  teacherName,
  delta,
  totalCount,
  comboCount,
  effectsEnabled,
  onDismiss,
}) => {
  useEffect(() => {
    fireCelebrationConfetti('trophy', effectsEnabled);
  }, [effectsEnabled]);

  return (
    <div
      className="trophy-celebration-overlay"
      data-testid="trophy-celebration-banner"
      role="status"
    >
      <motion.div
        className="trophy-celebration-card is-3d"
        initial={{ opacity: 0, scale: 0.7, y: -28 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 22 }}
        onClick={onDismiss}
      >
        <Trophy3DCanvas size={88} enabled={effectsEnabled} interactive={false} />
        <div className="trophy-celebration-text">
          <div className="trophy-title-row">
            <strong>
              Chúc mừng {studentName}! +{delta} Cúp
            </strong>
            {comboCount > 1 && (
              <motion.span
                className="trophy-combo-pill"
                initial={{ scale: 0.4, rotate: -12 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 450, damping: 15 }}
              >
                🔥 Combo x{comboCount}
              </motion.span>
            )}
          </div>
          <span>
            {teacherName} đã tặng bạn cúp khen ngợi · Tổng:{' '}
            <b>🏆 {totalCount}</b>
          </span>
        </div>
      </motion.div>
    </div>
  );
};
