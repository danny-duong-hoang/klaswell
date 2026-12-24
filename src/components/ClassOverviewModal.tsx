import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Grid2x2,
  Hand,
  LayoutGrid,
  Lock,
  TableProperties,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
import type {
  CollaborationMode,
  ParticipantInfo,
  WorkSnapshot,
  WorksheetPage,
} from '../types';
import { normalizeWorkSnapshot } from '../hooks/useWorkHistory';
import { renderAnyWorksheetPageCanvas } from '../utils/canvasRender';
import {
  buildStudentProgressSummaries,
  selectDefaultGridStudentIds,
} from '../utils/classOverviewLogic';
import { sanitizeDrawingLockedByStudent } from '../utils/toolScopeLogic';

interface ClassOverviewModalProps {
  isOpen: boolean;
  pages: WorksheetPage[];
  students: ParticipantInfo[];
  collaborationMode: CollaborationMode;
  activeBoardKey: string;
  teacherPageIndex: number;
  drawingLockedByStudent?: Record<string, boolean>;
  getCachedBoard: (boardKey: string) => Record<string, WorkSnapshot>;
  subscribeBoards: (cb: () => void) => () => void;
  onJumpToStudentPage: (studentId: string, pageIndex: number) => void;
  onAwardTrophy: (studentIds: string[], delta?: number) => void;
  onToggleStudentLock: (studentId: string, locked: boolean) => void;
  onClose: () => void;
}

const StudentGridPreviewCanvas: React.FC<{
  page: WorksheetPage;
  snapshot: WorkSnapshot;
}> = ({ page, snapshot }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const dest = canvasRef.current;
    if (!dest) return;
    const composite = renderAnyWorksheetPageCanvas(page, snapshot);
    const maxPreviewWidth = 520;
    const scale = Math.min(1, maxPreviewWidth / Math.max(1, composite.width));
    const w = Math.max(1, Math.round(composite.width * scale));
    const h = Math.max(1, Math.round(composite.height * scale));
    dest.width = w;
    dest.height = h;
    const ctx = dest.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(composite, 0, 0, w, h);
  }, [page, snapshot]);

  return (
    <canvas
      ref={canvasRef}
      className="overview-grid-canvas"
      aria-label={`Xem trước ${page.name}`}
    />
  );
};

export const ClassOverviewModal: React.FC<ClassOverviewModalProps> = ({
  isOpen,
  pages,
  students,
  collaborationMode,
  activeBoardKey,
  teacherPageIndex,
  drawingLockedByStudent,
  getCachedBoard,
  subscribeBoards,
  onJumpToStudentPage,
  onAwardTrophy,
  onToggleStudentLock,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'progress' | 'grid'>('progress');
  const [gridLimit, setGridLimit] = useState<2 | 4 | 6>(4);
  const [gridPageMode, setGridPageMode] = useState<'student' | 'fixed'>('student');
  const [fixedPageIndex, setFixedPageIndex] = useState<number>(teacherPageIndex);
  const [pinnedStudentIds, setPinnedStudentIds] = useState<string[]>([]);
  const [boardsTick, setBoardsTick] = useState(0);

  // Only subscribe to live board updates while this modal is open
  useEffect(() => {
    if (!isOpen) return;
    return subscribeBoards(() => {
      setBoardsTick((t) => t + 1);
    });
  }, [isOpen, subscribeBoards]);

  useEffect(() => {
    if (!isOpen) return;
    setFixedPageIndex(
      Math.max(0, Math.min(Math.max(0, pages.length - 1), teacherPageIndex))
    );
    setPinnedStudentIds(
      selectDefaultGridStudentIds(students, activeBoardKey, gridLimit)
    );
  }, [isOpen, pages.length, teacherPageIndex, activeBoardKey, gridLimit, students]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const lockMap = useMemo(
    () => sanitizeDrawingLockedByStudent(drawingLockedByStudent),
    [drawingLockedByStudent]
  );

  const summaries = useMemo(() => {
    void boardsTick;
    return buildStudentProgressSummaries(
      students,
      pages,
      getCachedBoard,
      collaborationMode
    );
  }, [boardsTick, students, pages, getCachedBoard, collaborationMode]);

  if (!isOpen) return null;

  const onlineCount = students.filter((s) => s.online).length;
  const submittedCount = students.filter((s) => s.submittedAt != null).length;
  const raisedCount = students.filter((s) => s.handRaisedAt != null).length;

  const toggleGridStudent = (studentId: string) => {
    setPinnedStudentIds((prev) => {
      if (prev.includes(studentId)) {
        return prev.filter((id) => id !== studentId);
      }
      if (prev.length >= gridLimit) {
        return [...prev.slice(1), studentId];
      }
      return [...prev, studentId];
    });
  };

  const gridStudents = pinnedStudentIds
    .map((id) => students.find((s) => s.id === id))
    .filter((s): s is ParticipantInfo => Boolean(s));

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-overview-title"
      data-testid="class-overview-modal"
    >
      <div
        className="modal-card class-overview-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-wrap">
            <LayoutGrid size={20} className="modal-title-icon" />
            <div>
              <h3 id="class-overview-title">
                Tổng quan tiến độ &amp; Xem lưới lớp học
              </h3>
              <p className="modal-subtitle">
                {onlineCount}/{students.length} online · {submittedCount} đã nộp bài
                {raisedCount > 0 ? ` · ${raisedCount} đang giơ tay` : ''}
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

        {/* Sub-navigation Tabs */}
        <div className="overview-tabs-row">
          <button
            type="button"
            className={`overview-tab-btn ${
              activeTab === 'progress' ? 'is-active' : ''
            }`}
            data-testid="tab-overview-progress"
            onClick={() => setActiveTab('progress')}
          >
            <TableProperties size={15} />
            <span>Bảng tiến độ trang</span>
          </button>
          <button
            type="button"
            className={`overview-tab-btn ${
              activeTab === 'grid' ? 'is-active' : ''
            }`}
            data-testid="tab-overview-grid"
            onClick={() => setActiveTab('grid')}
          >
            <Grid2x2 size={15} />
            <span>Lưới xem song song</span>
          </button>
        </div>

        {activeTab === 'progress' ? (
          <div
            className="overview-matrix-wrap"
            data-testid="overview-progress-matrix"
          >
            {students.length === 0 ? (
              <div className="student-manager-empty">
                Chưa có học sinh nào tham gia lớp học.
              </div>
            ) : (
              <table className="overview-matrix-table">
                <thead>
                  <tr>
                    <th className="overview-sticky-col">Học sinh</th>
                    <th>Hoàn thành</th>
                    {pages.map((p, idx) => (
                      <th key={p.id} title={p.name}>
                        Tr.{idx + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {summaries.map(({ student: st, workedPageIds, workedCount }) => {
                    const isLocked = Boolean(lockMap[st.id]);
                    const isRaised = st.handRaisedAt != null;
                    const trophies = st.trophiesCount ?? 0;
                    return (
                      <tr key={st.id} data-testid={`overview-matrix-row-${st.id}`}>
                        <td className="overview-sticky-col">
                          <div className="overview-student-cell">
                            <span
                              className={`roster-dot ${
                                st.online ? 'is-online' : 'is-offline'
                              }`}
                            />
                            <button
                              type="button"
                              className="overview-student-name-link"
                              onClick={() => {
                                onJumpToStudentPage(st.id, st.currentPageIndex);
                                onClose();
                              }}
                              title={`Chuyển tới bài của ${st.name}`}
                            >
                              {st.name}
                            </button>
                            {isRaised && (
                              <span
                                className="overview-mini-badge is-hand"
                                title="Đang giơ tay"
                              >
                                <Hand size={10} />
                              </span>
                            )}
                            {trophies > 0 && (
                              <span className="overview-mini-badge is-trophy">
                                🏆 {trophies}
                              </span>
                            )}
                            {isLocked && (
                              <span
                                className="overview-mini-badge is-locked"
                                title="Đang khóa vẽ"
                              >
                                <Lock size={10} />
                              </span>
                            )}
                            {st.submittedAt != null && (
                              <span className="overview-mini-badge is-done">
                                Nộp
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="overview-count-cell">
                          <strong>
                            {workedCount}/{pages.length}
                          </strong>
                        </td>
                        {pages.map((page, pageIdx) => {
                          const hasWork = workedPageIds.has(page.id);
                          const isCurrent = st.currentPageIndex === pageIdx;
                          return (
                            <td key={page.id} className="overview-page-cell">
                              <button
                                type="button"
                                className={`overview-cell-btn ${
                                  hasWork ? 'has-work' : 'is-empty'
                                } ${isCurrent ? 'is-current-page' : ''}`}
                                data-testid={`overview-cell-${st.id}-${pageIdx}`}
                                onClick={() => {
                                  onJumpToStudentPage(st.id, pageIdx);
                                  onClose();
                                }}
                                title={`${st.name} • Trang ${pageIdx + 1}${
                                  hasWork ? ' (Đã có bài làm)' : ' (Chưa làm)'
                                }${isCurrent ? ' — Đang mở' : ''}`}
                              >
                                {hasWork ? (
                                  <CheckCircle2 size={14} />
                                ) : (
                                  <span className="overview-empty-dot" />
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="overview-grid-section" data-testid="overview-grid-view">
            {/* Grid Toolbar */}
            <div className="overview-grid-toolbar">
              <div className="overview-grid-control-group">
                <span>Số ô:</span>
                {([2, 4, 6] as const).map((limit) => (
                  <button
                    key={limit}
                    type="button"
                    className={`scope-chip-btn ${
                      gridLimit === limit ? 'is-active' : ''
                    }`}
                    onClick={() => setGridLimit(limit)}
                  >
                    {limit} HS
                  </button>
                ))}
              </div>

              <div className="overview-grid-control-group">
                <span>Hiển thị:</span>
                <button
                  type="button"
                  className={`scope-chip-btn ${
                    gridPageMode === 'student' ? 'is-active' : ''
                  }`}
                  onClick={() => setGridPageMode('student')}
                >
                  Trang HS đang mở
                </button>
                <button
                  type="button"
                  className={`scope-chip-btn ${
                    gridPageMode === 'fixed' ? 'is-active' : ''
                  }`}
                  onClick={() => setGridPageMode('fixed')}
                >
                  Cố định 1 trang
                </button>
                {gridPageMode === 'fixed' && pages.length > 0 && (
                  <select
                    className="overview-page-select"
                    value={fixedPageIndex}
                    onChange={(e) => setFixedPageIndex(Number(e.target.value))}
                    aria-label="Chọn trang để so sánh"
                  >
                    {pages.map((p, idx) => (
                      <option key={p.id} value={idx}>
                        Trang {idx + 1}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Student Picker Strip */}
            <div className="overview-grid-student-picker">
              {students.map((st) => {
                const pinned = pinnedStudentIds.includes(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    className={`roster-chip ${pinned ? 'is-selected' : ''} ${
                      st.online ? 'is-online' : 'is-offline'
                    }`}
                    onClick={() => toggleGridStudent(st.id)}
                  >
                    <span
                      className={`roster-dot ${
                        st.online ? 'is-online' : 'is-offline'
                      }`}
                    />
                    <span>{st.name}</span>
                    <span className="roster-page-tag">
                      P.{st.currentPageIndex + 1}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Grid Cards */}
            {gridStudents.length === 0 ? (
              <div className="student-manager-empty">
                Chọn ít nhất 1 học sinh ở danh sách trên để xem bài song song.
              </div>
            ) : (
              <div
                className={`overview-cards-grid ${
                  gridLimit === 6 ? 'is-three-cols' : 'is-two-cols'
                }`}
              >
                {gridStudents.map((st) => {
                  const targetIdx =
                    gridPageMode === 'fixed'
                      ? Math.max(0, Math.min(pages.length - 1, fixedPageIndex))
                      : Math.max(
                          0,
                          Math.min(pages.length - 1, st.currentPageIndex)
                        );
                  const page = pages[targetIdx];
                  const boardKey =
                    collaborationMode === 'shared' ? 'shared' : st.id;
                  const snap = page
                    ? normalizeWorkSnapshot(getCachedBoard(boardKey)[page.id])
                    : normalizeWorkSnapshot(undefined);
                  const isLocked = Boolean(lockMap[st.id]);
                  const trophies = st.trophiesCount ?? 0;

                  return (
                    <div
                      key={st.id}
                      className="overview-grid-card"
                      data-testid={`overview-grid-card-${st.id}`}
                    >
                      <div className="overview-grid-card-head">
                        <div className="overview-grid-card-title">
                          <span
                            className={`roster-dot ${
                              st.online ? 'is-online' : 'is-offline'
                            }`}
                          />
                          <strong>{st.name}</strong>
                          <span className="roster-page-tag">
                            Trang {targetIdx + 1}
                          </span>
                          {st.handRaisedAt != null && (
                            <span className="overview-mini-badge is-hand">
                              <Hand size={10} />
                            </span>
                          )}
                          {trophies > 0 && (
                            <span className="overview-mini-badge is-trophy">
                              🏆 {trophies}
                            </span>
                          )}
                        </div>
                        <div className="overview-grid-card-actions">
                          <button
                            type="button"
                            className="student-manager-trophy-btn"
                            onClick={() => onAwardTrophy([st.id], 1)}
                            title={`Tặng +1 cúp cho ${st.name}`}
                          >
                            <Trophy size={12} />
                            <span>+1</span>
                          </button>
                          <button
                            type="button"
                            className={`overview-icon-btn ${
                              isLocked ? 'is-warning' : ''
                            }`}
                            onClick={() => onToggleStudentLock(st.id, !isLocked)}
                            title={
                              isLocked
                                ? `Mở khóa vẽ cho ${st.name}`
                                : `Khóa vẽ ${st.name}`
                            }
                          >
                            {isLocked ? (
                              <Unlock size={13} />
                            ) : (
                              <Lock size={13} />
                            )}
                          </button>
                          <button
                            type="button"
                            className="student-manager-jump-btn"
                            onClick={() => {
                              onJumpToStudentPage(st.id, targetIdx);
                              onClose();
                            }}
                            title={`Mở bảng chấm bài của ${st.name}`}
                          >
                            <ExternalLink size={12} />
                            <span>Chấm</span>
                          </button>
                        </div>
                      </div>

                      <div
                        className="overview-grid-card-body"
                        onClick={() => {
                          onJumpToStudentPage(st.id, targetIdx);
                          onClose();
                        }}
                      >
                        {page ? (
                          <StudentGridPreviewCanvas
                            page={page}
                            snapshot={snap}
                          />
                        ) : (
                          <div className="student-manager-empty">
                            Chưa có trang bài tập
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
