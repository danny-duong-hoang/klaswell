import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  Lock,
  Navigation,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import { ENGINE_PRESETS, ENGINE_PRESET_LIST } from '../constants';
import type {
  EnginePresetId,
  ViewPresenceItem,
  WorksheetPage,
} from '../types';
import {
  buildGroupedViewersSummary,
  getParticipantAccentColor,
  type TargetStudentActivePageInfo,
  type TeacherViewingMyBoardInfo,
} from '../utils/presenceLogic';

interface PageNavigationBarProps {
  pages: WorksheetPage[];
  activePageIndex: number;
  focusedPageIndex?: number;
  companionPageIndex: number;
  isSplitView: boolean;
  isTeacherModeOpen: boolean;
  isStudentFullscreen: boolean;
  isPageLocked?: boolean;
  isSplitViewLocked?: boolean;
  pageLockedLabel?: string;
  pageHasWork: (pageId: string) => boolean;
  onSelectActivePage: (index: number) => void;
  onSelectCompanionPage: (index: number) => void;
  onSwapSplitPages?: () => void;
  onToggleSplitView: () => void;
  onChangePageEngine: (pageId: string, preset: EnginePresetId) => void;
  onApplyEngineToAllPages: (preset: EnginePresetId) => void;
  onRemovePage: (pageId: string) => void;
  studentActivePage?: TargetStudentActivePageInfo | null;
  teacherViewingMyBoard?: TeacherViewingMyBoardInfo | null;
  otherViewers?: ViewPresenceItem[];
  isSilentInspection?: boolean;
  onJumpToGlobalPageIndex?: (globalPageIndex: number) => void;
}

export const PageNavigationBar: React.FC<PageNavigationBarProps> = ({
  pages,
  activePageIndex,
  focusedPageIndex,
  companionPageIndex,
  isSplitView,
  isTeacherModeOpen,
  isStudentFullscreen,
  isPageLocked = false,
  isSplitViewLocked = false,
  pageLockedLabel = 'Đã khóa chuyển trang',
  pageHasWork,
  onSelectActivePage,
  onSelectCompanionPage,
  onSwapSplitPages,
  onToggleSplitView,
  onChangePageEngine,
  onApplyEngineToAllPages,
  onRemovePage,
  studentActivePage = null,
  teacherViewingMyBoard = null,
  otherViewers = [],
  isSilentInspection = false,
  onJumpToGlobalPageIndex,
}) => {
  const [showViewersPopover, setShowViewersPopover] = useState(false);
  const viewersPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showViewersPopover) return;
    const handleOutside = (e: PointerEvent) => {
      if (!viewersPopoverRef.current?.contains(e.target as Node)) {
        setShowViewersPopover(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [showViewersPopover]);

  const activePage = pages[activePageIndex];
  if (!activePage) return null;

  const targetTeacherIndex = focusedPageIndex ?? activePageIndex;
  const targetTeacherPage = pages[targetTeacherIndex] ?? activePage;

  const showTeacherControls = isTeacherModeOpen && !isStudentFullscreen;
  const hasPresencePills = Boolean(
    isSilentInspection ||
      studentActivePage ||
      teacherViewingMyBoard ||
      otherViewers.length > 0
  );

  // Hide bar if single page and no teacher controls or presence pills need to be shown
  if (pages.length <= 1 && !showTeacherControls && !hasPresencePills) {
    return null;
  }

  const viewerSummary =
    otherViewers.length > 0 ? buildGroupedViewersSummary(otherViewers, 3) : null;

  const companionPage = pages[companionPageIndex];
  const activeEngineLabel =
    ENGINE_PRESETS[targetTeacherPage.enginePreset]?.teacherLabel ??
    ENGINE_PRESETS.all.teacherLabel;

  return (
    <div className="page-nav-bar" data-testid="page-nav-bar">
      {/* Multi-page navigation & Split-View controls */}
      {pages.length > 1 ? (
        <div className="page-nav-left">
          {isSplitView && (
            <span className="companion-label">Left:</span>
          )}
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
            disabled={isPageLocked || isSplitViewLocked}
            onClick={onToggleSplitView}
            title={
              isPageLocked || isSplitViewLocked
                ? 'Đang khóa chế độ 1 / 2 trang theo giáo viên'
                : 'View two pages side by side'
            }
          >
            {isSplitView ? <Columns2 size={16} /> : <Square size={15} />}
            <span>{isSplitView ? '2 Pages: ON' : '2 Pages'}</span>
          </button>

          {isSplitView && companionPage && (
            <div className="companion-picker">
              <span className="companion-label">Right:</span>
              <button
                type="button"
                className="page-step-btn is-mini"
                data-testid="btn-companion-prev-page"
                disabled={isPageLocked || companionPageIndex <= 0}
                onClick={() => onSelectCompanionPage(companionPageIndex - 1)}
                title="Previous right page"
                aria-label="Previous right page"
              >
                <ChevronLeft size={14} />
              </button>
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
              <button
                type="button"
                className="page-step-btn is-mini"
                data-testid="btn-companion-next-page"
                disabled={isPageLocked || companionPageIndex >= pages.length - 1}
                onClick={() => onSelectCompanionPage(companionPageIndex + 1)}
                title="Next right page"
                aria-label="Next right page"
              >
                <ChevronRight size={14} />
              </button>
              {onSwapSplitPages && (
                <button
                  type="button"
                  className="swap-split-btn"
                  data-testid="btn-swap-split-pages"
                  disabled={isPageLocked || isSplitViewLocked}
                  onClick={onSwapSplitPages}
                  title={
                    isPageLocked || isSplitViewLocked
                      ? 'Đang khóa bố cục trang theo giáo viên'
                      : 'Đổi vị trí trang bên trái và bên phải'
                  }
                  aria-label="Swap left and right pages"
                >
                  <ArrowLeftRight size={14} />
                </button>
              )}
            </div>
          )}

          {isPageLocked && (
            <span className="page-locked-chip" data-testid="page-locked-badge">
              <Lock size={13} />
              <span>{pageLockedLabel}</span>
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
          {targetTeacherPage.pageKind !== 'text' ? (
            <>
              <span className="engine-select-label">
                Engine trang {targetTeacherIndex + 1}:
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
                  value={targetTeacherPage.enginePreset}
                  onChange={(e) =>
                    onChangePageEngine(
                      targetTeacherPage.id,
                      e.target.value as EnginePresetId
                    )
                  }
                  aria-label={`Engine trang ${targetTeacherIndex + 1}`}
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

      {/* Live Page Presence Pills (student active page, teacher watching, multi-viewers) */}
      {hasPresencePills && (
        <div className="page-presence-strip" data-testid="page-presence-strip">
          {isSilentInspection && (
            <span
              className="silent-inspection-pill"
              data-testid="silent-inspection-badge"
              title="Chấm tự do (không kéo trang HS) — Bạn có thể tự do lật trang và chấm bài cho học sinh này mà không làm nhảy trang bên màn hình của học sinh"
            >
              <Eye size={12} />
              <span>Chấm tự do</span>
            </span>
          )}

          {studentActivePage && (
            <button
              type="button"
              className={`presence-status-pill is-student ${
                !studentActivePage.isSamePage && onJumpToGlobalPageIndex
                  ? 'is-clickable'
                  : ''
              }`}
              data-testid="student-active-page-pill"
              disabled={
                studentActivePage.isSamePage || !onJumpToGlobalPageIndex
              }
              onClick={() =>
                onJumpToGlobalPageIndex?.(studentActivePage.pageIndex)
              }
              title={
                studentActivePage.isSamePage
                  ? `${studentActivePage.studentName} cũng đang mở trang này`
                  : `Bấm để nhảy tới Trang ${studentActivePage.pageIndex + 1} của ${studentActivePage.studentName}`
              }
            >
              <span
                className={`roster-dot ${
                  studentActivePage.online ? 'is-online' : 'is-offline'
                }`}
              />
              <span>
                {studentActivePage.studentName} đang ở{' '}
                <strong>
                  Trang {studentActivePage.pageIndex + 1}
                  {studentActivePage.secondaryPageIndex !== null
                    ? ` & ${studentActivePage.secondaryPageIndex + 1}`
                    : ''}
                </strong>
              </span>
              {!studentActivePage.isSamePage && onJumpToGlobalPageIndex && (
                <span className="presence-jump-tag">
                  <Navigation size={11} />
                  <span>Tới</span>
                </span>
              )}
            </button>
          )}

          {teacherViewingMyBoard && (
            <span
              className="presence-status-pill is-teacher"
              data-testid="teacher-watching-page-pill"
              title={`Giáo viên ${teacherViewingMyBoard.teacherName} đang xem bài của bạn`}
            >
              <Eye size={13} />
              <span>
                GV đang xem{' '}
                <strong>
                  Trang {teacherViewingMyBoard.pageIndex + 1}
                  {teacherViewingMyBoard.secondaryPageIndex !== null
                    ? ` & ${teacherViewingMyBoard.secondaryPageIndex + 1}`
                    : ''}
                </strong>
              </span>
            </span>
          )}

          {viewerSummary && (
            <div className="presence-viewers-group" ref={viewersPopoverRef}>
              {viewerSummary.visibleChips.map((viewer) => (
                <span
                  key={viewer.participantId}
                  className="presence-viewer-chip"
                  data-testid={`viewer-chip-${viewer.participantId}`}
                  title={`${viewer.role === 'teacher' ? 'Giáo viên' : 'Học sinh'} ${viewer.name} đang xem Trang ${viewer.pageIndex + 1}`}
                >
                  <span
                    className="presence-viewer-dot"
                    style={{
                      backgroundColor: getParticipantAccentColor(
                        viewer.participantId,
                        viewer.role
                      ),
                    }}
                  />
                  <span>
                    {viewer.role === 'teacher' ? 'GV' : viewer.name} • P.
                    {viewer.pageIndex + 1}
                  </span>
                </span>
              ))}

              {viewerSummary.overflowCount > 0 && (
                <button
                  type="button"
                  className={`presence-overflow-btn ${
                    showViewersPopover ? 'is-open' : ''
                  }`}
                  data-testid="btn-viewers-overflow"
                  onClick={() => setShowViewersPopover((prev) => !prev)}
                  title="Xem danh sách tất cả người đang mở bảng này"
                >
                  <Users size={12} />
                  <span>+{viewerSummary.overflowCount} đang xem</span>
                </button>
              )}

              {showViewersPopover && viewerSummary.overflowCount > 0 && (
                <div
                  className="presence-viewers-popover"
                  data-testid="viewers-overflow-popover"
                >
                  <div className="presence-viewers-popover-title">
                    {otherViewers.length} người đang xem bảng này
                  </div>
                  <div className="presence-viewers-breakdown">
                    {viewerSummary.pageBreakdown.map((group) => (
                      <div
                        key={group.pageIndex}
                        className="presence-breakdown-row"
                      >
                        <span className="presence-breakdown-page">
                          Trang {group.pageIndex + 1} ({group.count})
                        </span>
                        <span className="presence-breakdown-names">
                          {group.names.join(', ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
