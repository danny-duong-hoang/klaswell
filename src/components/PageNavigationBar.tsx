import React from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Lock,
  Square,
  Trash2,
} from 'lucide-react';
import { ENGINE_PRESETS, ENGINE_PRESET_LIST } from '../constants';
import type { EnginePresetId, WorksheetPage } from '../types';

interface PageNavigationBarProps {
  pages: WorksheetPage[];
  activePageIndex: number;
  companionPageIndex: number;
  isSplitView: boolean;
  isTeacherModeOpen: boolean;
  isStudentFullscreen: boolean;
  isPageLocked?: boolean;
  pageHasWork: (pageId: string) => boolean;
  onSelectActivePage: (index: number) => void;
  onSelectCompanionPage: (index: number) => void;
  onToggleSplitView: () => void;
  onChangePageEngine: (pageId: string, preset: EnginePresetId) => void;
  onApplyEngineToAllPages: (preset: EnginePresetId) => void;
  onRemovePage: (pageId: string) => void;
}

export const PageNavigationBar: React.FC<PageNavigationBarProps> = ({
  pages,
  activePageIndex,
  companionPageIndex,
  isSplitView,
  isTeacherModeOpen,
  isStudentFullscreen,
  isPageLocked = false,
  pageHasWork,
  onSelectActivePage,
  onSelectCompanionPage,
  onToggleSplitView,
  onChangePageEngine,
  onApplyEngineToAllPages,
  onRemovePage,
}) => {
  const activePage = pages[activePageIndex];
  if (!activePage) return null;

  const showTeacherControls = isTeacherModeOpen && !isStudentFullscreen;

  // Hide bar if single page and no teacher controls need to be shown
  if (pages.length <= 1 && !showTeacherControls) {
    return null;
  }

  const companionPage = pages[companionPageIndex];
  const activeEngineLabel =
    ENGINE_PRESETS[activePage.enginePreset]?.teacherLabel ??
    ENGINE_PRESETS.all.teacherLabel;

  return (
    <div className="page-nav-bar" data-testid="page-nav-bar">
      {/* Multi-page navigation & Split-View controls */}
      {pages.length > 1 ? (
        <div className="page-nav-left">
          <button
            type="button"
            className="page-step-btn"
            data-testid="btn-prev-page"
            disabled={isPageLocked || activePageIndex <= 0}
            onClick={() => onSelectActivePage(activePageIndex - 1)}
            title="Previous page"
          >
            <ChevronLeft size={16} />
            <span>Prev</span>
          </button>

          {/* Custom Flex-Centered Select Pill for Current Page */}
          <div
            className={`select-pill ${isPageLocked ? 'is-disabled' : ''}`}
            data-testid="page-select-pill"
          >
            <span className="select-pill-text">
              <span>
                Page {activePageIndex + 1} / {pages.length}
              </span>
              {pageHasWork(activePage.id) && (
                <span
                  className="select-worked-dot"
                  title="This page has answers"
                />
              )}
            </span>
            <ChevronDown size={15} className="select-pill-chevron" />
            <select
              className="select-pill-native"
              data-testid="page-select"
              disabled={isPageLocked}
              value={activePageIndex}
              onChange={(e) => onSelectActivePage(Number(e.target.value))}
              aria-label="Current page"
            >
              {pages.map((p, idx) => (
                <option key={p.id} value={idx}>
                  Page {idx + 1} / {pages.length}
                  {p.pageKind === 'text'
                    ? p.textDoc?.kind === 'questions'
                      ? ' (Câu hỏi)'
                      : ' (Bài đọc)'
                    : ''}
                  {pageHasWork(p.id) ? ' •' : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="page-step-btn"
            data-testid="btn-next-page"
            disabled={isPageLocked || activePageIndex >= pages.length - 1}
            onClick={() => onSelectActivePage(activePageIndex + 1)}
            title="Next page"
          >
            <span>Next</span>
            <ChevronRight size={16} />
          </button>

          <button
            type="button"
            className={`split-view-btn ${isSplitView ? 'is-active' : ''}`}
            data-testid="btn-split-view"
            disabled={isPageLocked}
            onClick={onToggleSplitView}
            title="View two pages side by side"
          >
            {isSplitView ? <Columns2 size={16} /> : <Square size={15} />}
            <span>{isSplitView ? '2 Pages: ON' : '2 Pages'}</span>
          </button>

          {isSplitView && companionPage && (
            <div className="companion-picker">
              <span className="companion-label">Right page:</span>
              <div
                className={`select-pill compact ${isPageLocked ? 'is-disabled' : ''}`}
                data-testid="companion-page-select-pill"
              >
                <span className="select-pill-text">
                  <span>Page {companionPageIndex + 1}</span>
                  {pageHasWork(companionPage.id) && (
                    <span
                      className="select-worked-dot"
                      title="This page has answers"
                    />
                  )}
                </span>
                <ChevronDown size={14} className="select-pill-chevron" />
                <select
                  className="select-pill-native"
                  data-testid="companion-page-select"
                  disabled={isPageLocked}
                  value={companionPageIndex}
                  onChange={(e) =>
                    onSelectCompanionPage(Number(e.target.value))
                  }
                  aria-label="Second page in split view"
                >
                  {pages.map((p, idx) => (
                    <option key={p.id} value={idx}>
                      Page {idx + 1}
                      {p.pageKind === 'text'
                        ? p.textDoc?.kind === 'questions'
                          ? ' (Câu hỏi)'
                          : ' (Bài đọc)'
                        : ''}
                      {pageHasWork(p.id) ? ' •' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {isPageLocked && (
            <span className="page-locked-chip" data-testid="page-locked-badge">
              <Lock size={13} />
              <span>Đã khóa chuyển trang</span>
            </span>
          )}
        </div>
      ) : (
        <div className="page-nav-left">
          <span className="single-page-chip">Trang 1 / 1</span>
        </div>
      )}

      {/* Teacher per-page Engine Assignment & Blank Page Removal (hidden in Student Fullscreen) */}
      {showTeacherControls && (
        <div
          className="page-teacher-controls"
          data-testid="page-engine-controls"
        >
          {activePage.pageKind !== 'text' ? (
            <>
              <span className="engine-select-label">
                Engine trang {activePageIndex + 1}:
              </span>
              <div className="select-pill engine-pill">
                <span className="select-pill-text engine-pill-text">
                  {activeEngineLabel}
                </span>
                <ChevronDown size={15} className="select-pill-chevron" />
                <select
                  id="active-page-engine"
                  className="select-pill-native"
                  data-testid="page-engine-select"
                  value={activePage.enginePreset}
                  onChange={(e) =>
                    onChangePageEngine(
                      activePage.id,
                      e.target.value as EnginePresetId
                    )
                  }
                  aria-label={`Engine trang ${activePageIndex + 1}`}
                >
                  {ENGINE_PRESET_LIST.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.teacherLabel}
                    </option>
                  ))}
                </select>
              </div>

              {pages.length > 1 && (
                <button
                  type="button"
                  className="page-mini-action-btn"
                  data-testid="btn-apply-engine-all"
                  onClick={() =>
                    onApplyEngineToAllPages(activePage.enginePreset)
                  }
                  title="Áp dụng chế độ Engine này cho toàn bộ các trang"
                >
                  Áp dụng mọi trang
                </button>
              )}
            </>
          ) : (
            <span className="engine-select-label">
              Trang {activePageIndex + 1}: Văn bản tương tác
            </span>
          )}

          {pages.length > 1 && (
            <button
              type="button"
              className="page-mini-action-btn danger"
              data-testid="btn-remove-current-page"
              onClick={() => onRemovePage(activePage.id)}
              title="Xóa trang hiện tại (ví dụ: Blank Page trong PDF)"
            >
              <Trash2 size={14} />
              <span>Xóa trang này</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
