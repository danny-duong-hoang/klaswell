import React, { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  Columns2,
  FileText,
  Layers,
  X,
} from 'lucide-react';
import type { WorksheetPage } from '../types';
import { buildPageRangeIds } from '../utils/pageScopeLogic';

interface PageScopeModalProps {
  isOpen: boolean;
  pages: WorksheetPage[];
  allowedPageIds: string[] | null | undefined;
  currentPageId: string | null;
  companionPageId?: string | null;
  isSplitView: boolean;
  onSaveAllowedPages: (nextAllowedIds: string[] | null) => void;
  onClose: () => void;
}

export const PageScopeModal: React.FC<PageScopeModalProps> = ({
  isOpen,
  pages,
  allowedPageIds,
  currentPageId,
  companionPageId,
  isSplitView,
  onSaveAllowedPages,
  onClose,
}) => {
  const [selectedSet, setSelectedSet] = useState<Set<string>>(new Set());
  const [rangeStartIdx, setRangeStartIdx] = useState<number>(0);
  const [rangeEndIdx, setRangeEndIdx] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    if (Array.isArray(allowedPageIds)) {
      setSelectedSet(new Set(allowedPageIds));
    } else {
      setSelectedSet(new Set(pages.map((p) => p.id)));
    }
    setRangeStartIdx(0);
    setRangeEndIdx(Math.max(0, pages.length - 1));
  }, [isOpen, allowedPageIds, pages]);

  if (!isOpen) return null;

  const totalCount = pages.length;
  const selectedCount = pages.filter((p) => selectedSet.has(p.id)).length;
  const isAllSelected = selectedCount === totalCount && totalCount > 0;

  const togglePage = (id: string) => {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleApplyRange = () => {
    const ids = buildPageRangeIds(pages, rangeStartIdx, rangeEndIdx);
    setSelectedSet(new Set(ids));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCount === 0) return;
    if (isAllSelected) {
      onSaveAllowedPages(null);
    } else {
      const orderedIds = pages
        .filter((p) => selectedSet.has(p.id))
        .map((p) => p.id);
      onSaveAllowedPages(orderedIds);
    }
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-scope-title"
      data-testid="page-scope-modal"
      onClick={onClose}
    >
      <div
        className="settings-modal-card page-scope-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="settings-title-group">
            <div className="settings-title-icon">
              <Layers size={20} />
            </div>
            <div>
              <h2 id="page-scope-title">Kiểm soát trang học sinh được xem</h2>
              <p>
                Chỉ các trang được chọn mới xuất hiện trên màn hình của học
                sinh. Giáo viên vẫn xem và chấm được tất cả các trang.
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

        {/* Quick 1-click actions */}
        <div className="page-scope-presets">
          <button
            type="button"
            className="page-scope-preset-btn"
            data-testid="btn-scope-all"
            onClick={() => {
              onSaveAllowedPages(null);
              onClose();
            }}
          >
            <Layers size={14} />
            <span>Mở tất cả ({totalCount} trang)</span>
          </button>

          {currentPageId && (
            <button
              type="button"
              className="page-scope-preset-btn is-accent"
              data-testid="btn-scope-current-only"
              onClick={() => {
                onSaveAllowedPages([currentPageId]);
                onClose();
              }}
            >
              <BookOpenCheck size={14} />
              <span>Chỉ mở trang đang xem</span>
            </button>
          )}

          {isSplitView &&
            currentPageId &&
            companionPageId &&
            companionPageId !== currentPageId && (
              <button
                type="button"
                className="page-scope-preset-btn is-accent"
                data-testid="btn-scope-split-pair"
                onClick={() => {
                  const pairSet = new Set([currentPageId, companionPageId]);
                  const ordered = pages
                    .filter((p) => pairSet.has(p.id))
                    .map((p) => p.id);
                  onSaveAllowedPages(ordered);
                  onClose();
                }}
              >
                <Columns2 size={14} />
                <span>Mở 2 trang đang chia đôi</span>
              </button>
            )}
        </div>

        {/* Range Picker */}
        {pages.length > 1 && (
          <div className="page-scope-range-row">
            <span className="page-scope-range-label">Chọn nhanh dải trang:</span>
            <select
              className="page-scope-select"
              data-testid="select-scope-range-start"
              value={rangeStartIdx}
              onChange={(e) => setRangeStartIdx(Number(e.target.value))}
              aria-label="Trang bắt đầu"
            >
              {pages.map((p, idx) => (
                <option key={p.id} value={idx}>
                  Trang {idx + 1}
                </option>
              ))}
            </select>
            <span>đến</span>
            <select
              className="page-scope-select"
              data-testid="select-scope-range-end"
              value={rangeEndIdx}
              onChange={(e) => setRangeEndIdx(Number(e.target.value))}
              aria-label="Trang kết thúc"
            >
              {pages.map((p, idx) => (
                <option key={p.id} value={idx}>
                  Trang {idx + 1}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="page-scope-range-btn"
              data-testid="btn-scope-apply-range"
              onClick={handleApplyRange}
            >
              Chọn dải này
            </button>
          </div>
        )}

        {/* Per-page Checklist */}
        <form className="page-scope-form" onSubmit={handleSave}>
          <div className="page-scope-list-header">
            <span>
              Đang chọn{' '}
              <strong data-testid="page-scope-selected-count">
                {selectedCount} / {totalCount}
              </strong>{' '}
              trang cho học sinh
            </span>
            <button
              type="button"
              className="page-scope-clear-btn"
              onClick={() =>
                setSelectedSet(
                  isAllSelected ? new Set() : new Set(pages.map((p) => p.id))
                )
              }
            >
              {isAllSelected ? 'Bỏ chọn hết' : 'Chọn tất cả'}
            </button>
          </div>

          <div className="page-scope-checklist" data-testid="page-scope-checklist">
            {pages.map((p, idx) => {
              const checked = selectedSet.has(p.id);
              const kindBadge =
                p.pageKind === 'text'
                  ? p.textDoc?.kind === 'questions'
                    ? 'Câu hỏi Text'
                    : 'Bài đọc Text'
                  : 'PDF / Ảnh';
              const isCurrent = p.id === currentPageId;
              return (
                <label
                  key={p.id}
                  className={`page-scope-item ${checked ? 'is-checked' : ''}`}
                  htmlFor={`scope-check-${p.id}`}
                >
                  <input
                    id={`scope-check-${p.id}`}
                    type="checkbox"
                    data-testid={`scope-page-checkbox-${idx}`}
                    checked={checked}
                    onChange={() => togglePage(p.id)}
                  />
                  <span className="page-scope-num">Trang {idx + 1}</span>
                  <span className="page-scope-name" title={p.name}>
                    {p.name}
                  </span>
                  <span className="page-scope-kind">
                    <FileText size={11} />
                    {kindBadge}
                  </span>
                  {isCurrent && (
                    <span className="page-scope-current-pill">Đang xem</span>
                  )}
                </label>
              );
            })}
          </div>

          {selectedCount === 0 && (
            <p className="page-scope-warning" role="alert">
              Cần chọn ít nhất 1 trang để học sinh có thể học tập.
            </p>
          )}

          <div className="page-scope-modal-footer">
            <button
              type="button"
              className="settings-reset-btn"
              data-testid="btn-scope-cancel"
              onClick={onClose}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="settings-done-btn page-scope-save-btn"
              data-testid="btn-scope-save"
              disabled={selectedCount === 0}
            >
              <Check size={16} />
              <span>
                {isAllSelected
                  ? 'Áp dụng (Mở tất cả)'
                  : `Áp dụng (${selectedCount} trang)`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
