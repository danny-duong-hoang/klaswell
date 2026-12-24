import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Eye,
  Hand,
  Lock,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Trophy,
  Unlock,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { ParticipantInfo, ToolType } from '../types';
import {
  ALL_WORKSHEET_TOOLS,
  TOOL_SCOPE_PRESETS,
  normalizeAllowedTools,
  sanitizeAllowedToolsByStudent,
  sanitizeDrawingLockedByStudent,
} from '../utils/toolScopeLogic';

interface StudentManagerModalProps {
  isOpen: boolean;
  students: ParticipantInfo[];
  activeBoardKey: string;
  spotlightBoardKey: string | null;
  drawingLockedByStudent: Record<string, boolean> | undefined;
  allowedToolsByStudent: Record<string, ToolType[]> | undefined;
  onSelectStudentBoard: (studentId: string) => void;
  onBatchLockStudents: (studentIds: string[], locked: boolean) => void;
  onBatchSetAllowedTools: (
    studentIds: string[],
    toolsOrReset: ToolType[] | null
  ) => void;
  onBatchAwardTrophies: (studentIds: string[], delta?: number) => void;
  onBatchLowerHands: (studentIds: string[]) => void;
  onBatchRemoveStudents: (studentIds: string[]) => void;
  onClose: () => void;
}

const TOOL_LABELS: Record<ToolType, string> = {
  colour: 'Colour',
  line: 'Line',
  text: 'Text',
  letter: 'Letter',
  tick: 'Tick',
  cross: 'Cross',
  circle: 'Circle',
  highlighter: 'Highlight',
  note: 'Ghim Note',
  eraser: 'Eraser',
  pan: 'Move',
};

export const StudentManagerModal: React.FC<StudentManagerModalProps> = ({
  isOpen,
  students,
  activeBoardKey,
  spotlightBoardKey,
  drawingLockedByStudent,
  allowedToolsByStudent,
  onSelectStudentBoard,
  onBatchLockStudents,
  onBatchSetAllowedTools,
  onBatchAwardTrophies,
  onBatchLowerHands,
  onBatchRemoveStudents,
  onClose,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showToolPicker, setShowToolPicker] = useState(false);
  const [draftTools, setDraftTools] = useState<Set<ToolType>>(
    () => new Set(ALL_WORKSHEET_TOOLS)
  );
  const [confirmingBatchDelete, setConfirmingBatchDelete] = useState(false);

  const lockMap = useMemo(
    () => sanitizeDrawingLockedByStudent(drawingLockedByStudent),
    [drawingLockedByStudent]
  );
  const toolMap = useMemo(
    () => sanitizeAllowedToolsByStudent(allowedToolsByStudent),
    [allowedToolsByStudent]
  );

  // Reset transient sub-panels when opened; prune removed IDs if student list changes
  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setShowToolPicker(false);
    setConfirmingBatchDelete(false);
    setDraftTools(new Set(ALL_WORKSHEET_TOOLS));
    setSelectedIds([]);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const validIds = new Set(students.map((s) => s.id));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [isOpen, students]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => s.name.toLowerCase().includes(q));
  }, [students, searchQuery]);

  const offlineStudents = useMemo(
    () => students.filter((s) => !s.online),
    [students]
  );
  const raisedStudents = useMemo(
    () => students.filter((s) => s.handRaisedAt != null),
    [students]
  );
  const onlineCount = useMemo(
    () => students.filter((s) => s.online).length,
    [students]
  );

  if (!isOpen) return null;

  const selectedSet = new Set(selectedIds);
  const hasSelection = selectedIds.length > 0;
  const selectedRaisedIds = selectedIds.filter((id) =>
    raisedStudents.some((s) => s.id === id)
  );

  const toggleStudentSelection = (id: string) => {
    setConfirmingBatchDelete(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllFiltered = () => {
    setConfirmingBatchDelete(false);
    const next = Array.from(
      new Set([...selectedIds, ...filteredStudents.map((s) => s.id)])
    );
    setSelectedIds(next);
  };

  const handleSelectOffline = () => {
    setConfirmingBatchDelete(false);
    setSelectedIds(offlineStudents.map((s) => s.id));
  };

  const handleSelectRaised = () => {
    setConfirmingBatchDelete(false);
    setSelectedIds(raisedStudents.map((s) => s.id));
  };

  const handleClearSelection = () => {
    setConfirmingBatchDelete(false);
    setShowToolPicker(false);
    setSelectedIds([]);
  };

  const toggleDraftTool = (tool: ToolType) => {
    setDraftTools((prev) => {
      const next = new Set(prev);
      if (next.has(tool)) {
        if (next.size <= 1) return prev;
        next.delete(tool);
      } else {
        next.add(tool);
      }
      return next;
    });
  };

  const handleApplyBatchTools = () => {
    if (!hasSelection) return;
    const normalized = normalizeAllowedTools(Array.from(draftTools));
    onBatchSetAllowedTools(selectedIds, normalized);
    setShowToolPicker(false);
  };

  const handleResetBatchToolsToClass = () => {
    if (!hasSelection) return;
    onBatchSetAllowedTools(selectedIds, null);
    setShowToolPicker(false);
  };

  const handleConfirmBatchRemove = () => {
    if (!hasSelection) return;
    onBatchRemoveStudents(selectedIds);
    setSelectedIds([]);
    setConfirmingBatchDelete(false);
  };

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-manager-title"
      data-testid="student-manager-modal"
    >
      <div
        className="modal-card student-manager-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-wrap">
            <Users size={20} className="modal-title-icon" />
            <div>
              <h3 id="student-manager-title">
                Quản lý học sinh ({onlineCount}/{students.length} online)
              </h3>
              <p className="modal-subtitle">
                Chọn một hoặc nhiều học sinh để khóa vẽ, phân quyền công cụ hoặc
                xóa khỏi lớp cùng lúc.
              </p>
            </div>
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

        {/* Search & Quick Select Controls */}
        <div className="student-manager-toolbar">
          <div className="student-manager-search-wrap">
            <Search size={14} className="student-manager-search-icon" />
            <input
              type="text"
              className="student-manager-search-input"
              placeholder="Tìm tên học sinh..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="student-manager-search"
            />
          </div>

          <div className="student-manager-quick-select">
            <button
              type="button"
              className="scope-chip-btn"
              onClick={handleSelectAllFiltered}
              disabled={filteredStudents.length === 0}
              data-testid="btn-manager-select-all"
            >
              Chọn tất cả ({filteredStudents.length})
            </button>
            {offlineStudents.length > 0 && (
              <button
                type="button"
                className="scope-chip-btn"
                onClick={handleSelectOffline}
                data-testid="btn-manager-select-offline"
              >
                Chọn HS offline ({offlineStudents.length})
              </button>
            )}
            {raisedStudents.length > 0 && (
              <button
                type="button"
                className="scope-chip-btn is-warning-outline"
                onClick={handleSelectRaised}
                data-testid="btn-manager-select-raised"
              >
                Chọn đang giơ tay ({raisedStudents.length})
              </button>
            )}
            {hasSelection && (
              <button
                type="button"
                className="scope-chip-btn"
                onClick={handleClearSelection}
                data-testid="btn-manager-clear-selection"
              >
                Bỏ chọn ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Student List */}
        <div
          className="student-manager-list"
          data-testid="student-manager-list"
        >
          {students.length === 0 ? (
            <div className="student-manager-empty">
              Chưa có học sinh nào trong lớp này.
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="student-manager-empty">
              Không tìm thấy học sinh nào khớp &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredStudents.map((st) => {
              const checked = selectedSet.has(st.id);
              const isLocked = Boolean(lockMap[st.id]);
              const customTools = toolMap[st.id];
              const isSpotlighted = spotlightBoardKey === st.id;
              const isCurrentlyViewing = activeBoardKey === st.id;

              return (
                <div
                  key={st.id}
                  className={`student-manager-row ${
                    checked ? 'is-checked' : ''
                  } ${isCurrentlyViewing ? 'is-viewing' : ''}`}
                  data-testid={`manager-row-${st.id}`}
                  onClick={() => toggleStudentSelection(st.id)}
                >
                  <button
                    type="button"
                    className="student-manager-check-btn"
                    aria-label={`Chọn ${st.name}`}
                    aria-pressed={checked}
                    data-testid={`manager-check-${st.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleStudentSelection(st.id);
                    }}
                  >
                    {checked ? (
                      <CheckSquare size={17} className="is-checked-icon" />
                    ) : (
                      <Square size={17} />
                    )}
                  </button>

                  <div className="student-manager-row-info">
                    <div className="student-manager-row-name-line">
                      <span
                        className={`roster-dot ${
                          st.online ? 'is-online' : 'is-offline'
                        }`}
                      />
                      <strong>{st.name}</strong>
                      <span className="roster-page-tag">
                        Trang {st.currentPageIndex + 1}
                      </span>
                      {!st.online && (
                        <span className="student-manager-pill is-muted">
                          Offline
                        </span>
                      )}
                      {st.submittedAt && (
                        <span className="roster-submitted-tag">Đã nộp</span>
                      )}
                      {st.handRaisedAt != null && (
                        <span className="student-manager-pill is-warning">
                          <Hand size={10} />
                          Giơ tay
                        </span>
                      )}
                      {(st.trophiesCount ?? 0) > 0 && (
                        <span className="student-manager-pill is-trophy">
                          <Trophy size={10} />
                          {st.trophiesCount}
                        </span>
                      )}
                      {isSpotlighted && (
                        <span className="roster-spotlight-tag">Đang chiếu</span>
                      )}
                      {isLocked && (
                        <span className="student-manager-pill is-warning">
                          <Lock size={10} />
                          Khóa vẽ
                        </span>
                      )}
                      {customTools && (
                        <span className="student-manager-pill is-info">
                          <Wrench size={10} />
                          {customTools.length}/{ALL_WORKSHEET_TOOLS.length} công
                          cụ
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="student-manager-trophy-btn"
                    data-testid={`btn-manager-award-one-${st.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onBatchAwardTrophies([st.id], 1);
                    }}
                    title={`Tặng +1 cúp cho ${st.name}`}
                  >
                    <Trophy size={12} />
                    <span>+1</span>
                  </button>

                  <button
                    type="button"
                    className="student-manager-jump-btn"
                    data-testid={`btn-manager-view-${st.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectStudentBoard(st.id);
                      onClose();
                    }}
                    title={`Chuyển sang xem bài của ${st.name}`}
                  >
                    <Eye size={13} />
                    <span>Xem bài</span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Inline Batch Tool Picker */}
        {showToolPicker && hasSelection && (
          <div
            className="student-manager-tool-picker"
            data-testid="student-manager-tool-picker"
          >
            <div className="student-manager-tool-picker-head">
              <strong>
                Đặt công cụ riêng cho {selectedIds.length} học sinh đã chọn
              </strong>
              <button
                type="button"
                className="scope-chip-btn"
                onClick={handleResetBatchToolsToClass}
                data-testid="btn-manager-reset-tools"
              >
                <RotateCcw size={12} />
                Theo mặc định lớp
              </button>
            </div>

            <div className="tool-scope-presets">
              {TOOL_SCOPE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="scope-chip-btn"
                  onClick={() => setDraftTools(new Set(preset.tools))}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="student-manager-tool-chips">
              {ALL_WORKSHEET_TOOLS.map((tool) => {
                const active = draftTools.has(tool);
                return (
                  <button
                    key={tool}
                    type="button"
                    className={`student-manager-tool-chip ${
                      active ? 'is-active' : ''
                    }`}
                    onClick={() => toggleDraftTool(tool)}
                  >
                    {TOOL_LABELS[tool]}
                  </button>
                );
              })}
            </div>

            <div className="student-manager-tool-picker-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowToolPicker(false)}
              >
                Đóng bảng công cụ
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleApplyBatchTools}
                data-testid="btn-manager-apply-tools"
              >
                Áp dụng cho {selectedIds.length} HS
              </button>
            </div>
          </div>
        )}

        {/* Batch Delete Inline Confirmation */}
        {confirmingBatchDelete && hasSelection ? (
          <div
            className="student-manager-confirm-delete"
            data-testid="student-manager-confirm-delete"
          >
            <span>
              Xóa <strong>{selectedIds.length}</strong> học sinh đã chọn khỏi
              lớp? Học sinh đang online sẽ bị ngắt kết nối và toàn bộ bài làm
              của các em sẽ bị xóa.
            </span>
            <div className="student-manager-confirm-delete-btns">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmingBatchDelete(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={handleConfirmBatchRemove}
                data-testid="btn-manager-confirm-delete"
              >
                Xác nhận xóa ({selectedIds.length})
              </button>
            </div>
          </div>
        ) : (
          /* Batch Actions Footer */
          <div className="student-manager-footer">
            <span className="student-manager-selection-status">
              {hasSelection
                ? `Đã chọn ${selectedIds.length} học sinh`
                : 'Chọn ít nhất 1 học sinh để thao tác hàng loạt'}
            </span>

            <div className="student-manager-batch-actions">
              <button
                type="button"
                className="scope-chip-btn is-trophy-outline"
                disabled={!hasSelection}
                onClick={() => onBatchAwardTrophies(selectedIds, 1)}
                data-testid="btn-manager-batch-trophy"
              >
                <Trophy size={13} />
                <span>Tặng cúp (+1)</span>
              </button>

              {selectedRaisedIds.length > 0 && (
                <button
                  type="button"
                  className="scope-chip-btn"
                  onClick={() => onBatchLowerHands(selectedRaisedIds)}
                  data-testid="btn-manager-batch-lower-hand"
                >
                  <Hand size={13} />
                  <span>Hạ tay ({selectedRaisedIds.length})</span>
                </button>
              )}

              <button
                type="button"
                className="scope-chip-btn is-warning-outline"
                disabled={!hasSelection}
                onClick={() => onBatchLockStudents(selectedIds, true)}
                data-testid="btn-manager-batch-lock"
              >
                <Lock size={13} />
                <span>Khóa vẽ</span>
              </button>

              <button
                type="button"
                className="scope-chip-btn"
                disabled={!hasSelection}
                onClick={() => onBatchLockStudents(selectedIds, false)}
                data-testid="btn-manager-batch-unlock"
              >
                <Unlock size={13} />
                <span>Mở vẽ</span>
              </button>

              <button
                type="button"
                className={`scope-chip-btn ${
                  showToolPicker ? 'is-active' : ''
                }`}
                disabled={!hasSelection}
                onClick={() => {
                  setConfirmingBatchDelete(false);
                  setShowToolPicker((prev) => !prev);
                }}
                data-testid="btn-manager-batch-tools"
              >
                <Wrench size={13} />
                <span>Công cụ</span>
              </button>

              <button
                type="button"
                className="scope-chip-btn is-danger-outline"
                disabled={!hasSelection}
                onClick={() => {
                  setShowToolPicker(false);
                  setConfirmingBatchDelete(true);
                }}
                data-testid="btn-manager-batch-remove"
              >
                <Trash2 size={13} />
                <span>Xóa HS</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
