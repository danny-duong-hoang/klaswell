import React, { useEffect, useState } from 'react';
import {
  CaseUpper,
  Check,
  Circle,
  Eraser,
  Hand,
  Highlighter,
  Lock,
  Paintbrush,
  Pin,
  RotateCcw,
  Slash,
  Type,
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

interface ToolScopeModalProps {
  isOpen: boolean;
  initialTargetId?: string;
  students: ParticipantInfo[];
  allowedTools: ToolType[] | null | undefined;
  allowedToolsByStudent: Record<string, ToolType[]> | undefined;
  allowHistoryOnRestrictedTools?: boolean;
  allowClearOnRestrictedTools?: boolean;
  drawingLockedByStudent?: Record<string, boolean>;
  onSaveToolScope: (patch: {
    allowedTools?: ToolType[] | null;
    allowedToolsByStudent?: Record<string, ToolType[]>;
    allowHistoryOnRestrictedTools?: boolean;
    allowClearOnRestrictedTools?: boolean;
    drawingLockedByStudent?: Record<string, boolean>;
  }) => void;
  onClose: () => void;
}

const TOOL_UI_META: Record<
  ToolType,
  { label: string; hint: string; icon: React.ReactNode }
> = {
  colour: { label: 'Colour', hint: 'Tô màu bán trong suốt', icon: <Paintbrush size={15} /> },
  line: { label: 'Line', hint: 'Kẻ đường thẳng nối hình/từ', icon: <Slash size={15} /> },
  text: { label: 'Text', hint: 'Gõ chữ / viết câu', icon: <Type size={15} /> },
  letter: { label: 'Letter', hint: 'Điền 1 chữ cái vào ô vuông', icon: <CaseUpper size={15} /> },
  tick: { label: 'Tick', hint: 'Đánh dấu tích ✓', icon: <Check size={15} strokeWidth={3} /> },
  cross: { label: 'Cross', hint: 'Đánh dấu chéo ✗', icon: <X size={15} strokeWidth={3} /> },
  circle: { label: 'Circle', hint: 'Khoanh tròn đáp án ◯', icon: <Circle size={15} strokeWidth={2.5} /> },
  highlighter: { label: 'Highlight', hint: 'Tô dạ quang nhấn mạnh', icon: <Highlighter size={15} /> },
  note: { label: 'Ghim Note', hint: 'Thả ghim ghi chú PDF / Ảnh', icon: <Pin size={15} /> },
  eraser: { label: 'Eraser', hint: 'Tẩy nét tô / nét vẽ', icon: <Eraser size={15} /> },
  pan: { label: 'Move', hint: 'Kéo di chuyển trang khi Zoom', icon: <Hand size={15} /> },
};

export const ToolScopeModal: React.FC<ToolScopeModalProps> = ({
  isOpen,
  initialTargetId = 'class',
  students,
  allowedTools,
  allowedToolsByStudent,
  allowHistoryOnRestrictedTools = false,
  allowClearOnRestrictedTools = false,
  drawingLockedByStudent,
  onSaveToolScope,
  onClose,
}) => {
  const [targetId, setTargetId] = useState<string>('class');
  const [selectedSet, setSelectedSet] = useState<Set<ToolType>>(
    () => new Set(ALL_WORKSHEET_TOOLS)
  );
  const [inheritsClassDefault, setInheritsClassDefault] = useState<boolean>(false);
  const [allowHistory, setAllowHistory] = useState<boolean>(
    allowHistoryOnRestrictedTools
  );
  const [allowClear, setAllowClear] = useState<boolean>(
    allowClearOnRestrictedTools
  );
  const [studentLocked, setStudentLocked] = useState<boolean>(false);

  const loadSelectionForTarget = (
    nextTarget: string,
    classList: ToolType[] | null,
    studentMap: Record<string, ToolType[]>
  ) => {
    if (nextTarget === 'class') {
      setInheritsClassDefault(false);
      setSelectedSet(new Set(classList ?? ALL_WORKSHEET_TOOLS));
    } else {
      const override = studentMap[nextTarget];
      if (override && override.length > 0) {
        setInheritsClassDefault(false);
        setSelectedSet(new Set(override));
      } else {
        setInheritsClassDefault(true);
        setSelectedSet(new Set(classList ?? ALL_WORKSHEET_TOOLS));
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const normalizedClass = normalizeAllowedTools(allowedTools);
    const cleanMap = sanitizeAllowedToolsByStudent(allowedToolsByStudent);
    const validTarget =
      initialTargetId === 'class' ||
      students.some((s) => s.id === initialTargetId)
        ? initialTargetId
        : 'class';
    setTargetId(validTarget);
    setAllowHistory(Boolean(allowHistoryOnRestrictedTools));
    setAllowClear(Boolean(allowClearOnRestrictedTools));
    const cleanLocks = sanitizeDrawingLockedByStudent(drawingLockedByStudent);
    setStudentLocked(
      validTarget !== 'class' ? Boolean(cleanLocks[validTarget]) : false
    );
    loadSelectionForTarget(validTarget, normalizedClass, cleanMap);
  }, [
    isOpen,
    initialTargetId,
    allowedTools,
    allowedToolsByStudent,
    allowHistoryOnRestrictedTools,
    allowClearOnRestrictedTools,
    drawingLockedByStudent,
    students,
  ]);

  if (!isOpen) return null;

  const cleanMap = sanitizeAllowedToolsByStudent(allowedToolsByStudent);
  const cleanLockMap = sanitizeDrawingLockedByStudent(drawingLockedByStudent);
  const normalizedClass = normalizeAllowedTools(allowedTools);
  const isAllSelected = selectedSet.size === ALL_WORKSHEET_TOOLS.length;
  const selectedOrdered = ALL_WORKSHEET_TOOLS.filter((t) => selectedSet.has(t));
  const isViewOnlyMove =
    selectedOrdered.length > 0 && selectedOrdered.every((t) => t === 'pan');
  const isRestrictedSelection = !isAllSelected;

  const handleChangeTarget = (nextTarget: string) => {
    setTargetId(nextTarget);
    setStudentLocked(
      nextTarget !== 'class' ? Boolean(cleanLockMap[nextTarget]) : false
    );
    loadSelectionForTarget(nextTarget, normalizedClass, cleanMap);
  };

  const toggleTool = (tool: ToolType) => {
    setInheritsClassDefault(false);
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(tool)) {
        next.delete(tool);
      } else {
        next.add(tool);
      }
      return next;
    });
  };

  const handleApplyPreset = (presetTools: ToolType[] | null) => {
    setInheritsClassDefault(false);
    if (presetTools === null) {
      setSelectedSet(new Set(ALL_WORKSHEET_TOOLS));
    } else {
      setSelectedSet(new Set(presetTools));
    }
  };

  const handleResetStudentToClassDefault = () => {
    if (targetId === 'class') return;
    const nextMap = { ...cleanMap };
    delete nextMap[targetId];
    onSaveToolScope({ allowedToolsByStudent: nextMap });
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedOrdered.length === 0) return;

    const effectiveAllowHistory = isViewOnlyMove ? false : allowHistory;
    const effectiveAllowClear = isViewOnlyMove ? false : allowClear;

    if (targetId === 'class') {
      onSaveToolScope({
        allowedTools: isAllSelected ? null : selectedOrdered,
        allowHistoryOnRestrictedTools: effectiveAllowHistory,
        allowClearOnRestrictedTools: effectiveAllowClear,
      });
    } else {
      const nextMap = { ...cleanMap };
      if (inheritsClassDefault) {
        delete nextMap[targetId];
      } else {
        nextMap[targetId] = selectedOrdered;
      }
      const nextLocks = { ...cleanLockMap };
      if (studentLocked) {
        nextLocks[targetId] = true;
      } else {
        delete nextLocks[targetId];
      }
      onSaveToolScope({
        allowedToolsByStudent: nextMap,
        drawingLockedByStudent: nextLocks,
        allowHistoryOnRestrictedTools: effectiveAllowHistory,
        allowClearOnRestrictedTools: effectiveAllowClear,
      });
    }
    onClose();
  };

  const selectedStudentName =
    targetId === 'class'
      ? null
      : students.find((s) => s.id === targetId)?.name ?? 'Học sinh';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tool-scope-title"
      data-testid="tool-scope-modal"
      onClick={onClose}
    >
      <div
        className="settings-modal-card tool-scope-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="settings-title-group">
            <div className="settings-title-icon">
              <Wrench size={20} />
            </div>
            <div>
              <h2 id="tool-scope-title">Cấp quyền công cụ vẽ / viết cho học sinh</h2>
              <p>
                Chỉ các công cụ được chọn mới xuất hiện trên thanh công cụ của học
                sinh. Giáo viên luôn có đầy đủ tất cả công cụ.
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

        {/* Target Selector: Class-wide default OR Individual Student */}
        <div className="tool-scope-target-row">
          <label className="tool-scope-target-label" htmlFor="tool-scope-target">
            <Users size={15} />
            <span>Áp dụng cho:</span>
          </label>
          <select
            id="tool-scope-target"
            className="page-scope-select tool-scope-target-select"
            data-testid="select-tool-scope-target"
            value={targetId}
            onChange={(e) => handleChangeTarget(e.target.value)}
          >
            <option value="class">
              Cả lớp (Mặc định)
              {normalizedClass ? ` — ${normalizedClass.length}/11 công cụ` : ' — Tất cả'}
            </option>
            {students.map((st) => {
              const custom = cleanMap[st.id];
              const isLocked = Boolean(cleanLockMap[st.id]);
              return (
                <option key={st.id} value={st.id}>
                  HS: {st.name}
                  {isLocked ? ' [Đang khóa vẽ]' : ''}
                  {custom ? ` (Riêng: ${custom.length}/11)` : ' (Theo cả lớp)'}
                </option>
              );
            })}
          </select>

          {targetId !== 'class' && Boolean(cleanMap[targetId]) && (
            <button
              type="button"
              className="page-scope-clear-btn"
              data-testid="btn-tool-scope-reset-student"
              onClick={handleResetStudentToClassDefault}
              title="Xóa cấu hình riêng để học sinh này dùng chung bộ công cụ với cả lớp"
            >
              <RotateCcw size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Theo cả lớp
            </button>
          )}
        </div>

        {targetId !== 'class' && inheritsClassDefault && (
          <div className="tool-scope-inherit-note" data-testid="tool-scope-inherit-note">
            <span>
              <strong>{selectedStudentName}</strong> đang dùng cấu hình mặc định của cả lớp. Chọn công cụ bên dưới để cấp riêng cho bạn này.
            </span>
          </div>
        )}

        {/* Quick 1-click presets */}
        <div className="page-scope-presets">
          {TOOL_SCOPE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`page-scope-preset-btn ${
                preset.tools !== null ? 'is-accent' : ''
              }`}
              data-testid={`btn-tool-preset-${preset.id}`}
              onClick={() => handleApplyPreset(preset.tools)}
            >
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        {/* Per-Tool Grid */}
        <form className="page-scope-form" onSubmit={handleSubmit}>
          <div className="page-scope-list-header">
            <span>
              Đang bật{' '}
              <strong data-testid="tool-scope-selected-count">
                {selectedOrdered.length} / {ALL_WORKSHEET_TOOLS.length}
              </strong>{' '}
              công cụ{selectedStudentName ? ` cho ${selectedStudentName}` : ' cho cả lớp'}
            </span>
          </div>

          <div className="tool-scope-grid" data-testid="tool-scope-grid">
            {ALL_WORKSHEET_TOOLS.map((tool) => {
              const checked = selectedSet.has(tool);
              const meta = TOOL_UI_META[tool];
              return (
                <label
                  key={tool}
                  htmlFor={`tool-check-${tool}`}
                  className={`tool-scope-card ${checked ? 'is-checked' : ''}`}
                  data-testid={`tool-scope-item-${tool}`}
                >
                  <input
                    id={`tool-check-${tool}`}
                    type="checkbox"
                    data-testid={`tool-scope-checkbox-${tool}`}
                    checked={checked}
                    onChange={() => toggleTool(tool)}
                  />
                  <span className="tool-scope-card-icon">{meta.icon}</span>
                  <div className="tool-scope-card-text">
                    <strong>{meta.label}</strong>
                    <span>{meta.hint}</span>
                  </div>
                </label>
              );
            })}
          </div>

          {selectedOrdered.length === 0 && (
            <p className="page-scope-warning" role="alert">
              Cần chọn ít nhất 1 công cụ để học sinh có thể thao tác trên bài học.
            </p>
          )}

          {targetId !== 'class' && (
            <label
              className={`tool-scope-lock-row ${
                studentLocked ? 'is-locked' : ''
              }`}
              htmlFor="toggle-student-drawing-lock"
            >
              <input
                id="toggle-student-drawing-lock"
                type="checkbox"
                data-testid="checkbox-student-drawing-lock"
                checked={studentLocked}
                onChange={(e) => setStudentLocked(e.target.checked)}
              />
              <Lock size={15} />
              <div className="tool-scope-extra-text">
                <strong>Khóa vẽ riêng cho {selectedStudentName}</strong>
                <span>
                  Ẩn toàn bộ thanh công cụ và khóa chỉnh sửa của riêng học sinh
                  này (các bạn khác vẫn làm bài bình thường).
                </span>
              </div>
            </label>
          )}

          {(isRestrictedSelection || !inheritsClassDefault) && (
            <div
              className="tool-scope-extra-options"
              data-testid="tool-scope-history-options"
            >
              <label
                className={`tool-scope-extra-check ${
                  isViewOnlyMove ? 'is-disabled' : ''
                }`}
              >
                <input
                  type="checkbox"
                  data-testid="checkbox-allow-restricted-history"
                  disabled={isViewOnlyMove}
                  checked={!isViewOnlyMove && allowHistory}
                  onChange={(e) => setAllowHistory(e.target.checked)}
                />
                <span>
                  Cho phép <strong>Undo / Redo</strong> khi đang giới hạn công cụ
                </span>
              </label>

              <label
                className={`tool-scope-extra-check ${
                  isViewOnlyMove ? 'is-disabled' : ''
                }`}
              >
                <input
                  type="checkbox"
                  data-testid="checkbox-allow-restricted-clear"
                  disabled={isViewOnlyMove}
                  checked={!isViewOnlyMove && allowClear}
                  onChange={(e) => setAllowClear(e.target.checked)}
                />
                <span>
                  Cho phép <strong>Clear (Xóa hết trang)</strong> khi đang giới
                  hạn công cụ
                </span>
              </label>

              {isViewOnlyMove && (
                <p className="tool-scope-view-only-note">
                  Chế độ chỉ xem (<code>Move</code>) luôn tự động ẩn Undo, Redo
                  và Clear.
                </p>
              )}
            </div>
          )}

          <div className="page-scope-modal-footer">
            <button
              type="button"
              className="settings-reset-btn"
              data-testid="btn-tool-scope-cancel"
              onClick={onClose}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="settings-done-btn page-scope-save-btn"
              data-testid="btn-tool-scope-save"
              disabled={selectedOrdered.length === 0}
            >
              <Check size={16} />
              <span>
                {targetId === 'class'
                  ? isAllSelected
                    ? 'Áp dụng (Mở tất cả)'
                    : `Áp dụng cả lớp (${selectedOrdered.length}/11)`
                  : `Cấp riêng cho ${selectedStudentName} (${selectedOrdered.length}/11)`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
