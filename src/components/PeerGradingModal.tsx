import React, { useEffect, useState } from 'react';
import { CheckCircle2, EyeOff, Shuffle, UserCheck, X } from 'lucide-react';
import type { ParticipantInfo } from '../types';
import {
  buildRoundRobinAssignments,
  sanitizePeerAssignments,
} from '../utils/peerClassroomLogic';

interface PeerGradingModalProps {
  isOpen: boolean;
  students: ParticipantInfo[];
  peerGradingEnabled: boolean;
  peerGradingAnonymous: boolean;
  peerGradingAssignments: Record<string, string>;
  onSavePeerGrading: (params: {
    peerGradingEnabled: boolean;
    peerGradingAnonymous: boolean;
    peerGradingAssignments: Record<string, string>;
  }) => void;
  onClose: () => void;
}

export const PeerGradingModal: React.FC<PeerGradingModalProps> = ({
  isOpen,
  students,
  peerGradingEnabled,
  peerGradingAnonymous,
  peerGradingAssignments,
  onSavePeerGrading,
  onClose,
}) => {
  const [anonymous, setAnonymous] = useState(peerGradingAnonymous);
  const [assignments, setAssignments] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setAnonymous(peerGradingAnonymous);
    const validIds = students.map((s) => s.id);
    const sanitized = sanitizePeerAssignments(peerGradingAssignments, validIds);
    // Auto-populate round-robin preview when opening for the first time with >= 2 students
    if (Object.keys(sanitized).length === 0 && validIds.length >= 2) {
      setAssignments(buildRoundRobinAssignments(validIds));
    } else {
      setAssignments(sanitized);
    }
  }, [isOpen, peerGradingAnonymous, peerGradingAssignments, students]);

  if (!isOpen) return null;

  const studentIds = students.map((s) => s.id);
  const assignedCount = studentIds.filter((id) => Boolean(assignments[id])).length;

  const handleAutoPair = () => {
    const onlineIds = students.filter((s) => s.online).map((s) => s.id);
    const pool = onlineIds.length >= 2 ? onlineIds : studentIds;
    setAssignments(buildRoundRobinAssignments(pool));
  };

  const handleChangeTarget = (reviewerId: string, targetId: string) => {
    setAssignments((prev) => {
      const next = { ...prev };
      if (!targetId) {
        delete next[reviewerId];
      } else {
        next[reviewerId] = targetId;
      }
      return next;
    });
  };

  const handleStartOrSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizePeerAssignments(assignments, studentIds);
    onSavePeerGrading({
      peerGradingEnabled: true,
      peerGradingAnonymous: anonymous,
      peerGradingAssignments: cleaned,
    });
    onClose();
  };

  const handleStopGrading = () => {
    onSavePeerGrading({
      peerGradingEnabled: false,
      peerGradingAnonymous: anonymous,
      peerGradingAssignments: sanitizePeerAssignments(assignments, studentIds),
    });
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      data-testid="peer-grading-modal-backdrop"
      onClick={onClose}
    >
      <div
        className="settings-modal-card peer-config-card"
        data-testid="peer-grading-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-header">
          <div className="settings-header-title">
            <div className="settings-icon-badge">
              <UserCheck size={18} />
            </div>
            <div>
              <h2>Chấm điểm chéo 1-1 (Peer Grading)</h2>
              <p className="settings-sub">
                Phân công từng học sinh chấm bài của một bạn khác bằng công cụ ✓, ✗,
                ◯, Text và Ghim Note (khóa nút Xóa hết).
              </p>
            </div>
          </div>
          <button
            type="button"
            className="settings-close-btn"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        <form className="peer-modal-form" onSubmit={handleStartOrSave}>
          <div className="peer-grading-toolbar">
            <button
              type="button"
              className="live-chip-btn is-active"
              data-testid="btn-peer-auto-pair"
              disabled={students.length < 2}
              onClick={handleAutoPair}
            >
              <Shuffle size={14} />
              <span>Ghép cặp vòng tròn tự động</span>
            </button>

            <label className="peer-anon-check">
              <input
                type="checkbox"
                data-testid="checkbox-peer-grading-anonymous"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
              />
              <EyeOff size={14} />
              <span>Ẩn tên chủ bài (hiển thị Bài #1, #2...)</span>
            </label>
          </div>

          {students.length < 2 ? (
            <p className="peer-empty-hint" data-testid="peer-grading-need-two">
              Cần ít nhất <strong>2 học sinh</strong> trong lớp để ghép cặp chấm
              chéo (hiện có {students.length} học sinh).
            </p>
          ) : (
            <div className="peer-assignments-list">
              {students.map((reviewer, idx) => {
                const selectedTarget = assignments[reviewer.id] ?? '';
                return (
                  <div
                    key={reviewer.id}
                    className="peer-assignment-row"
                    data-testid={`peer-assignment-row-${reviewer.id}`}
                  >
                    <div className="peer-reviewer-name">
                      <span
                        className={`roster-dot ${
                          reviewer.online ? 'is-online' : 'is-offline'
                        }`}
                      />
                      <strong>
                        {idx + 1}. {reviewer.name}
                      </strong>
                      <span className="peer-arrow">chấm bài ➔</span>
                    </div>

                    <select
                      className="page-scope-select peer-target-select"
                      data-testid={`select-peer-target-${reviewer.id}`}
                      value={selectedTarget}
                      onChange={(e) =>
                        handleChangeTarget(reviewer.id, e.target.value)
                      }
                      aria-label={`Chọn bài cần chấm cho ${reviewer.name}`}
                    >
                      <option value="">-- Không chấm --</option>
                      {students
                        .filter((cand) => cand.id !== reviewer.id)
                        .map((cand) => (
                          <option key={cand.id} value={cand.id}>
                            {cand.name}
                            {cand.submittedAt ? ' (Đã nộp)' : ''}
                          </option>
                        ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          <div className="peer-modal-footer">
            {peerGradingEnabled && (
              <button
                type="button"
                className="live-chip-btn is-danger"
                data-testid="btn-peer-grading-stop"
                onClick={handleStopGrading}
              >
                Kết thúc chấm chéo
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button type="button" className="live-chip-btn" onClick={onClose}>
              Hủy
            </button>
            <button
              type="submit"
              className="live-chip-btn is-primary"
              data-testid="btn-peer-grading-start"
              disabled={assignedCount === 0}
            >
              <CheckCircle2 size={14} />
              <span>
                {peerGradingEnabled
                  ? `Cập nhật cặp (${assignedCount})`
                  : `Bắt đầu chấm chéo (${assignedCount} cặp)`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
