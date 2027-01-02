import React, { useEffect, useRef, useState } from 'react';
import {
  BookLock,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Columns2,
  Copy,
  Dices,
  Eye,
  EyeOff,
  Gamepad2,
  Hand,
  Layers,
  LayoutGrid,
  ListChecks,
  Lock,
  LogOut,
  MoreVertical,
  MousePointerClick,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  Unlock,
  UploadCloud,
  UserCheck,
  UserMinus,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { LiveRole, ParticipantInfo, RoomControls } from '../types';
import type { ConnectionStatus } from '../hooks/useClassroom';
import { getPeerDisplayLabel } from '../utils/peerClassroomLogic';
import {
  ALL_WORKSHEET_TOOLS,
  resolveEffectiveToolScope,
  sanitizeAllowedToolsByStudent,
  sanitizeDrawingLockedByStudent,
} from '../utils/toolScopeLogic';
import {
  resolveStudentPageNavMode,
  type StudentPageNavMode,
} from '../utils/pageScopeLogic';
import { getRaisedHandStudents } from '../utils/classroomFeedbackLogic';

interface LiveClassroomBarProps {
  roomCode: string;
  roomTitle: string;
  role: LiveRole;
  selfParticipantId: string;
  selfName: string;
  connectionStatus: ConnectionStatus;
  participants: ParticipantInfo[];
  controls: RoomControls;
  activeBoardKey: string;
  isLaserMode: boolean;
  hasLocalUnsyncedAssets: boolean;
  isSyncingAssets: boolean;
  hasAudio: boolean;
  totalPagesCount: number;
  visiblePagesCount: number;
  onSelectBoardKey: (boardKey: string) => void;
  onToggleCollaborationMode: () => void;
  onToggleLockDrawing: () => void;
  onToggleStudentDrawingLock?: (studentId: string, locked: boolean) => void;
  onSetPageNavMode: (mode: StudentPageNavMode) => void;
  onOpenPageScopeModal?: () => void;
  onOpenToolScopeModal?: (targetId?: string) => void;
  onOpenStudentManager?: () => void;
  onOpenClassOverview?: () => void;
  onOpenPeerViewModal?: () => void;
  onOpenPeerGradingModal?: () => void;
  studentViewedBoardKey?: string;
  studentCompareWithPeer?: boolean;
  onSelectStudentViewedBoardKey?: (boardKey: string) => void;
  onToggleStudentCompareWithPeer?: () => void;
  onToggleSyncAudio: () => void;
  onToggleSpotlight: (boardKey: string | null) => void;
  onToggleLaserMode: () => void;
  onToggleTimerWidget?: () => void;
  onPushAssetsToRoom: () => void;
  onRequestSync?: () => void;
  isSyncingState?: boolean;
  onRequestRemoveStudent?: (student: ParticipantInfo) => void;
  onToggleRaiseHand?: (raised: boolean) => void;
  onLowerStudentHands?: (studentIds: string[]) => void;
  onAwardTrophy?: (studentIds: string[], delta?: number) => void;
  onTriggerDiceRoll?: () => void;
  onTriggerLuckyWheel?: () => void;
  onTriggerClassPodium?: () => void;
  onSubmitWork: (submitted: boolean) => void;
  onLeaveRoom: () => void;
  onCloseAndDeleteRoom?: () => void;
  isClosingRoom?: boolean;
  isStudentFullscreen?: boolean;
}

export const LiveClassroomBar: React.FC<LiveClassroomBarProps> = ({
  roomCode,
  roomTitle,
  role,
  selfParticipantId,
  selfName,
  connectionStatus,
  participants,
  controls,
  activeBoardKey,
  isLaserMode,
  hasLocalUnsyncedAssets,
  isSyncingAssets,
  hasAudio,
  totalPagesCount,
  visiblePagesCount,
  onSelectBoardKey,
  onToggleCollaborationMode,
  onToggleLockDrawing,
  onToggleStudentDrawingLock,
  onSetPageNavMode,
  onOpenPageScopeModal,
  onOpenToolScopeModal,
  onOpenStudentManager,
  onOpenClassOverview,
  onOpenPeerViewModal,
  onOpenPeerGradingModal,
  studentViewedBoardKey = 'self',
  studentCompareWithPeer = false,
  onSelectStudentViewedBoardKey,
  onToggleStudentCompareWithPeer,
  onToggleSyncAudio,
  onToggleSpotlight,
  onToggleLaserMode,
  onToggleTimerWidget,
  onPushAssetsToRoom,
  onRequestSync,
  isSyncingState = false,
  onRequestRemoveStudent,
  onToggleRaiseHand,
  onLowerStudentHands,
  onAwardTrophy,
  onTriggerDiceRoll,
  onTriggerLuckyWheel,
  onTriggerClassPodium,
  onSubmitWork,
  onLeaveRoom,
  onCloseAndDeleteRoom,
  isClosingRoom = false,
  isStudentFullscreen = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [openMenu, setOpenMenu] = useState<
    'page-nav' | 'permissions' | 'gamification' | 'exit' | 'student-actions' | null
  >(null);
  const [studentActionAlignRight, setStudentActionAlignRight] = useState(false);
  const pageNavMenuRef = useRef<HTMLDivElement | null>(null);
  const permissionsMenuRef = useRef<HTMLDivElement | null>(null);
  const gamificationMenuRef = useRef<HTMLDivElement | null>(null);
  const exitMenuRef = useRef<HTMLDivElement | null>(null);
  const studentActionMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpenMenu((prev) => (prev === 'student-actions' ? null : prev));
  }, [activeBoardKey]);

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (openMenu === 'page-nav' && pageNavMenuRef.current?.contains(target)) {
        return;
      }
      if (
        openMenu === 'permissions' &&
        permissionsMenuRef.current?.contains(target)
      ) {
        return;
      }
      if (
        openMenu === 'gamification' &&
        gamificationMenuRef.current?.contains(target)
      ) {
        return;
      }
      if (openMenu === 'exit' && exitMenuRef.current?.contains(target)) {
        return;
      }
      if (
        openMenu === 'student-actions' &&
        studentActionMenuRef.current?.contains(target)
      ) {
        return;
      }
      setOpenMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const students = participants.filter((p) => p.role === 'student');
  const onlineStudents = students.filter((p) => p.online);
  const raisedHandStudents = getRaisedHandStudents(students);
  const hasMultipleStudents = students.length > 1;
  const pageNavMode = resolveStudentPageNavMode(controls);
  const selfInfo = students.find((p) => p.id === selfParticipantId);
  const isSubmitted = Boolean(selfInfo?.submittedAt);
  const isHandRaised = selfInfo?.handRaisedAt != null;
  const selfTrophiesCount = selfInfo?.trophiesCount ?? 0;

  const spotlightStudent = controls.spotlightBoardKey
    ? students.find((p) => p.id === controls.spotlightBoardKey) ?? null
    : null;
  const spotlightName = spotlightStudent?.name || 'Học sinh';

  const toolScopeInfo = resolveEffectiveToolScope({
    role,
    selfParticipantId,
    controls,
  });
  const perStudentToolMap = sanitizeAllowedToolsByStudent(
    controls.allowedToolsByStudent
  );
  const perStudentToolCount = Object.keys(perStudentToolMap).length;
  const perStudentLockMap = sanitizeDrawingLockedByStudent(
    controls.drawingLockedByStudent
  );
  const classToolsCount = Array.isArray(controls.allowedTools)
    ? controls.allowedTools.length
    : null;

  const activePermissionBadgeCount =
    (controls.collaborationMode === 'shared' ? 1 : 0) +
    (Array.isArray(controls.allowedPageIds) ? 1 : 0) +
    (toolScopeInfo.hasAnyRoomRestriction ? 1 : 0) +
    (controls.peerViewEnabled ? 1 : 0) +
    (controls.peerGradingEnabled ? 1 : 0);

  const hasWarningPermission =
    toolScopeInfo.hasAnyRoomRestriction ||
    Array.isArray(controls.allowedPageIds) ||
    Boolean(controls.peerGradingEnabled);

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const statusText =
    connectionStatus === 'connected'
      ? 'Đang kết nối'
      : connectionStatus === 'reconnecting'
        ? 'Đang kết nối lại...'
        : connectionStatus === 'connecting'
          ? 'Đang vào lớp...'
          : 'Mất kết nối';

  return (
    <div className="live-classroom-bar" data-testid="live-classroom-bar">
      <div className="live-bar-row">
        <div className="live-bar-identity">
          <span
            className={`live-conn-dot is-${connectionStatus}`}
            title={statusText}
          />
          <span className="live-room-chip" title={roomTitle}>
            Lớp <strong>{roomCode}</strong>
          </span>

          {role === 'teacher' ? (
            <button
              type="button"
              className="live-chip-btn"
              data-testid="btn-live-copy-link"
              onClick={handleCopyLink}
              title="Sao chép link mời học sinh"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Đã chép link' : 'Mời HS'}</span>
            </button>
          ) : (
            <>
              <span className="live-student-name-chip" data-testid="live-student-badge">
                Học sinh: <strong>{selfName}</strong>
              </span>
              {selfTrophiesCount > 0 && (
                <span
                  className="live-trophy-counter-pill"
                  data-testid="student-trophy-badge"
                  title={`Bạn đã đạt ${selfTrophiesCount} cúp khen ngợi trong buổi học này`}
                >
                  <Trophy size={13} />
                  <span>{selfTrophiesCount}</span>
                </span>
              )}
            </>
          )}
        </div>

        {role === 'teacher' ? (
          <div className="live-teacher-actions">
            <button
              type="button"
              className={`live-chip-btn ${
                controls.drawingLocked ? 'is-warning' : ''
              }`}
              data-testid="btn-live-lock"
              onClick={onToggleLockDrawing}
              title="Khóa quyền vẽ và ẩn thanh công cụ của học sinh"
            >
              {controls.drawingLocked ? <Lock size={14} /> : <Unlock size={14} />}
              <span>{controls.drawingLocked ? 'Đang khóa vẽ' : 'Khóa vẽ'}</span>
            </button>

            {/* Consolidated Student Page Navigation Mode Menu (Follow / Hold / Free) */}
            <div className="live-dropdown-wrap" ref={pageNavMenuRef}>
              <button
                type="button"
                className={`live-chip-btn ${
                  pageNavMode === 'hold'
                    ? 'is-warning'
                    : pageNavMode === 'follow' || openMenu === 'page-nav'
                      ? 'is-active'
                      : ''
                }`}
                data-testid="btn-live-page-nav-menu"
                onClick={() =>
                  setOpenMenu((prev) => (prev === 'page-nav' ? null : 'page-nav'))
                }
                aria-expanded={openMenu === 'page-nav'}
                title="Chọn chế độ chuyển trang cho học sinh (Theo trang GV, Khóa tại chỗ, hoặc Tự do)"
              >
                {pageNavMode === 'hold' ? (
                  <BookLock size={14} />
                ) : pageNavMode === 'follow' ? (
                  <RefreshCw size={14} />
                ) : (
                  <BookOpen size={14} />
                )}
                <span>
                  {pageNavMode === 'follow'
                    ? 'Trang HS: Theo GV'
                    : pageNavMode === 'hold'
                      ? 'Trang HS: Khóa tại chỗ'
                      : 'Trang HS: Tự do'}
                </span>
                <ChevronDown size={13} />
              </button>

              {openMenu === 'page-nav' && (
                <div
                  className="live-dropdown-popover"
                  data-testid="live-page-nav-popover"
                  role="menu"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="live-dropdown-item"
                    data-testid="btn-live-follow"
                    onClick={() => {
                      setOpenMenu(null);
                      onSetPageNavMode('follow');
                    }}
                  >
                    <RefreshCw size={15} />
                    <div className="live-dropdown-item-text">
                      <strong>Theo trang GV</strong>
                      <span>
                        HS tự nhảy và khóa theo đúng trang &amp; 1/2 trang của GV
                      </span>
                    </div>
                    {pageNavMode === 'follow' && (
                      <span className="live-dropdown-pill is-active">
                        Đang bật
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="live-dropdown-item"
                    data-testid="btn-live-page-lock"
                    onClick={() => {
                      setOpenMenu(null);
                      onSetPageNavMode('hold');
                    }}
                  >
                    <BookLock size={15} />
                    <div className="live-dropdown-item-text">
                      <strong>Khóa tại chỗ</strong>
                      <span>
                        Giữ HS ở trang hiện tại; GV tự xem trang khác không kéo HS
                      </span>
                    </div>
                    {pageNavMode === 'hold' && (
                      <span className="live-dropdown-pill is-warning">
                        Đang bật
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="live-dropdown-item"
                    data-testid="btn-live-page-free"
                    onClick={() => {
                      setOpenMenu(null);
                      onSetPageNavMode('free');
                    }}
                  >
                    <BookOpen size={15} />
                    <div className="live-dropdown-item-text">
                      <strong>Tự do</strong>
                      <span>
                        HS tự chuyển trang và bật/tắt 1 hoặc 2 trang thoải mái
                      </span>
                    </div>
                    {pageNavMode === 'free' && (
                      <span className="live-dropdown-pill is-active">
                        Đang bật
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className={`live-chip-btn ${isLaserMode ? 'is-danger' : ''}`}
              data-testid="btn-live-laser"
              onClick={onToggleLaserMode}
              title="Bật tia Laser chỉ dẫn trên màn hình học sinh"
            >
              <MousePointerClick size={14} />
              <span>{isLaserMode ? 'Tắt Laser' : 'Laser'}</span>
            </button>

            {/* Consolidated Classroom Permissions & Modes Menu */}
            <div className="live-dropdown-wrap" ref={permissionsMenuRef}>
              <button
                type="button"
                className={`live-chip-btn ${
                  hasWarningPermission
                    ? 'is-warning'
                    : activePermissionBadgeCount > 0 ||
                        openMenu === 'permissions'
                      ? 'is-active'
                      : ''
                }`}
                data-testid="btn-live-permissions-menu"
                onClick={() =>
                  setOpenMenu((prev) =>
                    prev === 'permissions' ? null : 'permissions'
                  )
                }
                aria-expanded={openMenu === 'permissions'}
                title="Chế độ lớp, Phạm vi trang, Công cụ, Xem bài bạn, Chấm chéo & Audio"
              >
                <SlidersHorizontal size={14} />
                <span>Quyền &amp; Chế độ</span>
                {activePermissionBadgeCount > 0 && (
                  <span className="live-menu-count-badge">
                    {activePermissionBadgeCount}
                  </span>
                )}
                <ChevronDown size={13} />
              </button>

              {openMenu === 'permissions' && (
                <div
                  className="live-dropdown-popover"
                  data-testid="live-permissions-popover"
                  role="menu"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="live-dropdown-item"
                    data-testid="btn-live-collab-mode"
                    onClick={() => {
                      onToggleCollaborationMode();
                      setOpenMenu(null);
                    }}
                  >
                    <Users size={15} />
                    <div className="live-dropdown-item-text">
                      <strong>Chế độ bảng</strong>
                      <span>
                        {controls.collaborationMode === 'shared'
                          ? 'Đang mở: Bảng chung (1-1)'
                          : 'Đang mở: Riêng từng HS'}
                      </span>
                    </div>
                    <span
                      className={`live-dropdown-pill ${
                        controls.collaborationMode === 'shared'
                          ? 'is-active'
                          : ''
                      }`}
                    >
                      {controls.collaborationMode === 'shared'
                        ? 'Chung 1-1'
                        : 'Riêng HS'}
                    </span>
                  </button>

                  {totalPagesCount > 1 && onOpenPageScopeModal && (
                    <button
                      type="button"
                      role="menuitem"
                      className="live-dropdown-item"
                      data-testid="btn-live-page-scope"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenPageScopeModal();
                      }}
                    >
                      <Layers size={15} />
                      <div className="live-dropdown-item-text">
                        <strong>Phạm vi trang HS</strong>
                        <span>Ẩn/hiện các trang học sinh được làm</span>
                      </div>
                      <span
                        className={`live-dropdown-pill ${
                          Array.isArray(controls.allowedPageIds)
                            ? 'is-warning'
                            : ''
                        }`}
                      >
                        {Array.isArray(controls.allowedPageIds)
                          ? `${visiblePagesCount}/${totalPagesCount}`
                          : 'Tất cả'}
                      </span>
                    </button>
                  )}

                  {onOpenToolScopeModal && (
                    <button
                      type="button"
                      role="menuitem"
                      className="live-dropdown-item"
                      data-testid="btn-live-tool-scope"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenToolScopeModal('class');
                      }}
                    >
                      <Wrench size={15} />
                      <div className="live-dropdown-item-text">
                        <strong>Công cụ HS</strong>
                        <span>Giới hạn bút/công cụ cho cả lớp hoặc từng em</span>
                      </div>
                      <span
                        className={`live-dropdown-pill ${
                          toolScopeInfo.hasAnyRoomRestriction ? 'is-warning' : ''
                        }`}
                      >
                        {classToolsCount !== null
                          ? `${classToolsCount}/${ALL_WORKSHEET_TOOLS.length}${
                              perStudentToolCount > 0
                                ? ` +${perStudentToolCount}`
                                : ''
                            }`
                          : perStudentToolCount > 0
                            ? `${perStudentToolCount} HS`
                            : 'Tất cả'}
                      </span>
                    </button>
                  )}

                  {controls.collaborationMode === 'individual' &&
                    onOpenPeerViewModal &&
                    (() => {
                      const peerViewDisabled =
                        !hasMultipleStudents &&
                        !Boolean(controls.peerViewEnabled);
                      return (
                        <button
                          type="button"
                          role="menuitem"
                          className="live-dropdown-item"
                          data-testid="btn-live-peer-view"
                          disabled={peerViewDisabled}
                          title={
                            peerViewDisabled
                              ? 'Cần ít nhất 2 học sinh trong lớp để bật Xem bài bạn'
                              : undefined
                          }
                          onClick={() => {
                            if (peerViewDisabled) return;
                            setOpenMenu(null);
                            onOpenPeerViewModal();
                          }}
                        >
                          <Eye size={15} />
                          <div className="live-dropdown-item-text">
                            <strong>Xem bài bạn</strong>
                            <span>
                              {peerViewDisabled
                                ? 'Cần ít nhất 2 học sinh để sử dụng'
                                : 'Cho HS xem & so sánh bài bạn khác'}
                            </span>
                          </div>
                          <span
                            className={`live-dropdown-pill ${
                              controls.peerViewEnabled ? 'is-active' : ''
                            }`}
                          >
                            {controls.peerViewEnabled
                              ? 'Đang bật'
                              : peerViewDisabled
                                ? 'Cần 2+ HS'
                                : 'Tắt'}
                          </span>
                        </button>
                      );
                    })()}

                  {controls.collaborationMode === 'individual' &&
                    onOpenPeerGradingModal &&
                    (() => {
                      const peerGradingDisabled =
                        !hasMultipleStudents &&
                        !Boolean(controls.peerGradingEnabled);
                      return (
                        <button
                          type="button"
                          role="menuitem"
                          className="live-dropdown-item"
                          data-testid="btn-live-peer-grading"
                          disabled={peerGradingDisabled}
                          title={
                            peerGradingDisabled
                              ? 'Cần ít nhất 2 học sinh trong lớp để bật Chấm chéo 1-1'
                              : undefined
                          }
                          onClick={() => {
                            if (peerGradingDisabled) return;
                            setOpenMenu(null);
                            onOpenPeerGradingModal();
                          }}
                        >
                          <UserCheck size={15} />
                          <div className="live-dropdown-item-text">
                            <strong>Chấm chéo 1-1</strong>
                            <span>
                              {peerGradingDisabled
                                ? 'Cần ít nhất 2 học sinh để sử dụng'
                                : 'Ghép cặp học sinh chấm bài cho nhau'}
                            </span>
                          </div>
                          <span
                            className={`live-dropdown-pill ${
                              controls.peerGradingEnabled ? 'is-warning' : ''
                            }`}
                          >
                            {controls.peerGradingEnabled
                              ? 'Đang bật'
                              : peerGradingDisabled
                                ? 'Cần 2+ HS'
                                : 'Tắt'}
                          </span>
                        </button>
                      );
                    })()}

                  {hasAudio && (
                    <button
                      type="button"
                      role="menuitem"
                      className="live-dropdown-item"
                      data-testid="btn-live-sync-audio"
                      onClick={() => {
                        onToggleSyncAudio();
                        setOpenMenu(null);
                      }}
                    >
                      <Volume2 size={15} />
                      <div className="live-dropdown-item-text">
                        <strong>Đồng bộ Audio</strong>
                        <span>Play/Pause/Tua đồng loạt theo GV</span>
                      </div>
                      <span
                        className={`live-dropdown-pill ${
                          controls.syncAudio ? 'is-active' : ''
                        }`}
                      >
                        {controls.syncAudio ? 'Đang bật' : 'Tắt'}
                      </span>
                    </button>
                  )}

                  {isStudentFullscreen && onToggleTimerWidget && (
                    <button
                      type="button"
                      role="menuitem"
                      className="live-dropdown-item"
                      data-testid="btn-live-timer"
                      onClick={() => {
                        onToggleTimerWidget();
                        setOpenMenu(null);
                      }}
                    >
                      <Timer size={15} />
                      <div className="live-dropdown-item-text">
                        <strong>Đồng hồ lớp học</strong>
                        <span>Bật/tắt đồng hồ đếm ngược / đếm xuôi</span>
                      </div>
                      <span
                        className={`live-dropdown-pill ${
                          controls.timer?.visible ? 'is-active' : ''
                        }`}
                      >
                        {controls.timer?.visible ? 'Đang mở' : 'Ẩn'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {(onTriggerDiceRoll || onTriggerLuckyWheel || onTriggerClassPodium) && (
              <div className="live-dropdown-wrap" ref={gamificationMenuRef}>
                <button
                  type="button"
                  className={`live-chip-btn is-gamification ${
                    openMenu === 'gamification' ? 'is-active' : ''
                  }`}
                  data-testid="btn-live-gamification-menu"
                  aria-expanded={openMenu === 'gamification'}
                  onClick={() =>
                    setOpenMenu((prev) =>
                      prev === 'gamification' ? null : 'gamification'
                    )
                  }
                  title="Trò chơi & hoạt động khuấy động lớp học"
                >
                  <Gamepad2 size={14} />
                  <span>Vui học</span>
                  <ChevronDown size={13} />
                </button>

                {openMenu === 'gamification' && (
                  <div
                    className="live-dropdown-popover"
                    data-testid="live-gamification-popover"
                    role="menu"
                  >
                    {onTriggerDiceRoll && (
                      <button
                        type="button"
                        role="menuitem"
                        className="live-dropdown-item"
                        data-testid="btn-game-dice"
                        onClick={() => {
                          setOpenMenu(null);
                          onTriggerDiceRoll();
                        }}
                      >
                        <Dices size={15} />
                        <div className="live-dropdown-item-text">
                          <strong>Tung Xúc xắc 3D</strong>
                          <span>Đồng bộ kết quả 1–6 cho cả lớp</span>
                        </div>
                      </button>
                    )}
                    {onTriggerLuckyWheel && (
                      <button
                        type="button"
                        role="menuitem"
                        className="live-dropdown-item"
                        data-testid="btn-game-wheel"
                        disabled={students.length === 0}
                        title={
                          students.length === 0
                            ? 'Cần ít nhất 1 học sinh trong lớp để quay gọi tên'
                            : undefined
                        }
                        onClick={() => {
                          if (students.length === 0) return;
                          setOpenMenu(null);
                          onTriggerLuckyWheel();
                        }}
                      >
                        <Sparkles size={15} />
                        <div className="live-dropdown-item-text">
                          <strong>Vòng quay gọi tên</strong>
                          <span>Chọn ngẫu nhiên 1 học sinh đang trong lớp</span>
                        </div>
                      </button>
                    )}
                    {onTriggerClassPodium && (
                      <button
                        type="button"
                        role="menuitem"
                        className="live-dropdown-item"
                        data-testid="btn-game-podium"
                        disabled={students.length === 0}
                        title={
                          students.length === 0
                            ? 'Cần ít nhất 1 học sinh trong lớp để mở bục vinh danh'
                            : undefined
                        }
                        onClick={() => {
                          if (students.length === 0) return;
                          setOpenMenu(null);
                          onTriggerClassPodium();
                        }}
                      >
                        <Trophy size={15} />
                        <div className="live-dropdown-item-text">
                          <strong>Bục Vinh Danh 3D</strong>
                          <span>Tôn vinh Top 3 học sinh nhiều cúp nhất</span>
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {hasLocalUnsyncedAssets && (
              <button
                type="button"
                className="live-chip-btn is-primary"
                data-testid="btn-live-push-assets"
                onClick={onPushAssetsToRoom}
                disabled={isSyncingAssets}
                title="Gửi các trang đề / audio mới thay đổi cho cả lớp"
              >
                <UploadCloud size={14} />
                <span>
                  {isSyncingAssets ? 'Đang gửi...' : 'Cập nhật đề lên lớp'}
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="live-student-status-group">
            {controls.drawingLocked && (
              <span
                className="live-status-pill is-warning"
                data-testid="student-locked-banner"
              >
                <Lock size={13} />
                <span>Giáo viên đang tạm khóa vẽ</span>
              </span>
            )}
            {pageNavMode === 'follow' && (
              <span
                className="live-status-pill is-info"
                data-testid="student-page-follow-banner"
              >
                <RefreshCw size={13} />
                <span>Đang theo trang GV</span>
              </span>
            )}
            {pageNavMode === 'hold' && (
              <span
                className="live-status-pill is-warning"
                data-testid="student-page-locked-banner"
              >
                <BookLock size={13} />
                <span>Đang khóa tại trang này</span>
              </span>
            )}
            {Array.isArray(controls.allowedPageIds) && (
                <span
                  className="live-status-pill is-info"
                  data-testid="student-page-scope-badge"
                >
                  <Layers size={13} />
                  <span>Phạm vi: {visiblePagesCount} trang</span>
                </span>
              )}
            {toolScopeInfo.effectiveTools && (
              <span
                className="live-status-pill is-info"
                data-testid="student-tool-scope-badge"
              >
                <Wrench size={13} />
                <span>
                  {toolScopeInfo.isCustomForStudent
                    ? `Công cụ riêng: ${toolScopeInfo.effectiveTools.length}/${ALL_WORKSHEET_TOOLS.length}`
                    : `Công cụ: ${toolScopeInfo.effectiveTools.length}/${ALL_WORKSHEET_TOOLS.length}`}
                </span>
              </span>
            )}
            {controls.spotlightBoardKey && (
              <span
                className="live-status-pill is-spotlight"
                data-testid="student-spotlight-banner"
              >
                <Eye size={13} />
                <span>
                  {controls.spotlightBoardKey === selfParticipantId
                    ? `Bài của bạn (${selfName}) đang được chiếu cho cả lớp`
                    : `Đang xem bài của bạn: ${spotlightName}`}
                </span>
              </span>
            )}
            {controls.collaborationMode === 'shared' &&
              !controls.spotlightBoardKey && (
                <span className="live-status-pill is-info">
                  <Users size={13} />
                  <span>Bảng chung cả lớp</span>
                </span>
              )}

            {onToggleRaiseHand && (
              <button
                type="button"
                className={`live-chip-btn ${
                  isHandRaised ? 'is-hand-raised' : ''
                }`}
                data-testid="btn-student-raise-hand"
                onClick={() => onToggleRaiseHand(!isHandRaised)}
                title={
                  isHandRaised
                    ? 'Bấm để hạ tay xuống'
                    : 'Giơ tay báo giáo viên khi bạn cần hỗ trợ hoặc muốn phát biểu'
                }
              >
                <Hand size={14} />
                <span>{isHandRaised ? 'Đang giơ tay' : 'Giơ tay'}</span>
              </button>
            )}

            <button
              type="button"
              className={`live-chip-btn ${
                isSubmitted ? 'is-success' : 'is-primary'
              }`}
              data-testid="btn-student-submit"
              onClick={() => onSubmitWork(!isSubmitted)}
            >
              {isSubmitted ? <CheckCircle2 size={14} /> : <Send size={14} />}
              <span>{isSubmitted ? 'Đã nộp bài' : 'Nộp bài'}</span>
            </button>
          </div>
        )}

        <div className="live-bar-right-actions">
          {onRequestSync && (
            <button
              type="button"
              className="live-chip-btn"
              data-testid="btn-live-sync"
              disabled={connectionStatus !== 'connected' || isSyncingState}
              onClick={onRequestSync}
              title="Làm mới & đồng bộ lại dữ liệu lớp học mới nhất (không cần F5)"
            >
              <RefreshCw
                size={14}
                className={isSyncingState ? 'spin-icon' : ''}
              />
              <span>Làm mới</span>
            </button>
          )}

          {role === 'teacher' && onCloseAndDeleteRoom ? (
          <div className="live-dropdown-wrap is-right" ref={exitMenuRef}>
            <button
              type="button"
              className={`live-chip-btn is-leave ${
                openMenu === 'exit' ? 'is-active' : ''
              }`}
              data-testid="btn-live-exit-menu"
              onClick={() =>
                setOpenMenu((prev) => (prev === 'exit' ? null : 'exit'))
              }
              disabled={isClosingRoom}
              aria-expanded={openMenu === 'exit'}
              title="Rời phòng tạm thời hoặc đóng & xóa vĩnh viễn lớp học"
            >
              <LogOut size={14} />
              <span>{isClosingRoom ? 'Đang xóa...' : 'Rời / Đóng lớp'}</span>
              <ChevronDown size={13} />
            </button>

            {openMenu === 'exit' && (
              <div
                className="live-dropdown-popover is-align-right"
                data-testid="live-exit-popover"
                role="menu"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="live-dropdown-item"
                  data-testid="btn-live-leave"
                  onClick={() => {
                    setOpenMenu(null);
                    onLeaveRoom();
                  }}
                >
                  <LogOut size={15} />
                  <div className="live-dropdown-item-text">
                    <strong>Rời lớp tạm thời</strong>
                    <span>Phòng vẫn giữ 24 giờ để bạn vào lại sau</span>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="live-dropdown-item is-danger"
                  data-testid="btn-live-delete-room"
                  disabled={isClosingRoom}
                  onClick={() => {
                    setOpenMenu(null);
                    onCloseAndDeleteRoom();
                  }}
                >
                  <Trash2 size={15} />
                  <div className="live-dropdown-item-text">
                    <strong>Đóng &amp; xóa lớp học</strong>
                    <span>Ngắt kết nối HS và xóa dữ liệu lớp ngay</span>
                  </div>
                </button>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="live-chip-btn is-leave"
            data-testid="btn-live-leave"
            onClick={onLeaveRoom}
            title="Rời phòng học Live (phòng vẫn giữ tạm 24 giờ để mở lại)"
          >
            <LogOut size={14} />
            <span>Rời lớp</span>
          </button>
        )}
        </div>
      </div>

      {/* Persistent Teacher Spotlight Banner (stays visible even when inspecting another student) */}
      {role === 'teacher' && controls.spotlightBoardKey && (
        <div
          className="teacher-spotlight-banner"
          data-testid="teacher-spotlight-banner"
        >
          <div className="teacher-spotlight-info">
            <Eye size={15} />
            <span>
              Đang chiếu bài của <strong>{spotlightName}</strong> cho cả lớp xem
            </span>
          </div>
          <div className="teacher-spotlight-actions">
            {activeBoardKey !== controls.spotlightBoardKey && (
              <button
                type="button"
                className="live-chip-btn is-active"
                data-testid="btn-jump-to-spotlight"
                onClick={() => onSelectBoardKey(controls.spotlightBoardKey!)}
              >
                <Eye size={13} />
                <span>Xem bài đang chiếu</span>
              </button>
            )}
            <button
              type="button"
              className="live-chip-btn is-danger"
              data-testid="btn-stop-spotlight-now"
              onClick={() => onToggleSpotlight(null)}
            >
              <EyeOff size={13} />
              <span>Tắt chiếu ngay</span>
            </button>
          </div>
        </div>
      )}

      {/* Student Peer View / Peer Grading Switcher Row */}
      {role === 'student' &&
        controls.collaborationMode === 'individual' &&
        !controls.spotlightBoardKey &&
        (controls.peerGradingEnabled || controls.peerViewEnabled) &&
        onSelectStudentViewedBoardKey && (
          <div
            className="live-student-peer-row"
            data-testid="student-peer-roster"
          >
            <button
              type="button"
              className={`roster-chip ${
                studentViewedBoardKey === 'self' ? 'is-selected' : ''
              }`}
              data-testid="btn-student-view-self"
              onClick={() => onSelectStudentViewedBoardKey('self')}
            >
              <span>Bài của tôi</span>
            </button>

            {controls.peerGradingEnabled ? (
              (() => {
                const assignedId =
                  controls.peerGradingAssignments?.[selfParticipantId] ?? null;
                if (!assignedId) {
                  return (
                    <span className="live-roster-empty">
                      Chờ giáo viên phân công bài chấm chéo cho bạn...
                    </span>
                  );
                }
                const targetLabel = getPeerDisplayLabel(
                  assignedId,
                  students,
                  Boolean(controls.peerGradingAnonymous),
                  'student'
                );
                return (
                  <button
                    type="button"
                    className={`roster-chip ${
                      studentViewedBoardKey === assignedId ? 'is-selected' : ''
                    }`}
                    data-testid="btn-student-view-assigned-peer"
                    onClick={() => onSelectStudentViewedBoardKey(assignedId)}
                  >
                    <UserCheck size={13} />
                    <span>Chấm bài: {targetLabel}</span>
                  </button>
                );
              })()
            ) : (
              <>
                <span className="live-roster-label">Xem bài bạn:</span>
                <div className="live-roster-chips">
                  {students
                    .filter((st) => st.id !== selfParticipantId)
                    .map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        className={`roster-chip ${
                          studentViewedBoardKey === st.id ? 'is-selected' : ''
                        } ${st.online ? 'is-online' : 'is-offline'}`}
                        data-testid={`btn-student-peer-${st.id}`}
                        onClick={() => onSelectStudentViewedBoardKey(st.id)}
                      >
                        <span
                          className={`roster-dot ${
                            st.online ? 'is-online' : 'is-offline'
                          }`}
                        />
                        <span>{st.name}</span>
                      </button>
                    ))}
                </div>

                {studentViewedBoardKey !== 'self' &&
                  onToggleStudentCompareWithPeer && (
                    <button
                      type="button"
                      className={`live-chip-btn ${
                        studentCompareWithPeer ? 'is-active' : ''
                      }`}
                      data-testid="btn-student-compare-split"
                      onClick={onToggleStudentCompareWithPeer}
                      title="Đặt bài của bạn ở cột trái và bài của bạn cùng lớp ở cột phải để đối chiếu"
                    >
                      <Columns2 size={14} />
                      <span>
                        {studentCompareWithPeer
                          ? 'Đang so sánh 2 cột'
                          : 'So sánh 2 cột'}
                      </span>
                    </button>
                  )}
              </>
            )}
          </div>
        )}

      {/* Teacher Roster Row: switch between Teacher board & individual student boards */}
      {role === 'teacher' && (
        <div className="live-roster-row" data-testid="live-roster-row">
          <span className="live-roster-label">
            Học sinh ({onlineStudents.length}/{students.length} online):
          </span>

          {students.length > 0 && onOpenStudentManager && (
            <button
              type="button"
              className="roster-manage-btn"
              data-testid="btn-open-student-manager"
              onClick={() => {
                setOpenMenu(null);
                onOpenStudentManager();
              }}
              title="Mở bảng quản lý danh sách & thao tác hàng loạt cho nhiều học sinh"
            >
              <ListChecks size={13} />
              <span>Quản lý</span>
            </button>
          )}

          {students.length > 0 && onOpenClassOverview && (
            <button
              type="button"
              className="roster-manage-btn"
              data-testid="btn-open-class-overview"
              onClick={() => {
                setOpenMenu(null);
                onOpenClassOverview();
              }}
              title="Xem bảng tiến độ từng trang & lưới xem song song nhiều học sinh"
            >
              <LayoutGrid size={13} />
              <span>Tổng quan</span>
            </button>
          )}

          {raisedHandStudents.length > 0 && (
            <button
              type="button"
              className="roster-raised-alert-btn"
              data-testid="btn-raised-hand-jump"
              onClick={() => onSelectBoardKey(raisedHandStudents[0].id)}
              title={`Đang giơ tay: ${raisedHandStudents.map((s) => s.name).join(', ')} — bấm để xem bài của ${raisedHandStudents[0].name}`}
            >
              <Hand size={13} />
              <span>{raisedHandStudents.length} giơ tay</span>
            </button>
          )}

          <div className="live-roster-chips">
            <button
              type="button"
              className={`roster-chip ${
                activeBoardKey ===
                (controls.collaborationMode === 'shared' ? 'shared' : 'teacher')
                  ? 'is-selected'
                  : ''
              }`}
              data-testid="roster-teacher-board"
              onClick={() =>
                onSelectBoardKey(
                  controls.collaborationMode === 'shared' ? 'shared' : 'teacher'
                )
              }
            >
              <span>
                {controls.collaborationMode === 'shared'
                  ? 'Bảng chung'
                  : 'Bảng giáo viên'}
              </span>
            </button>

            {students.length === 0 ? (
              <span className="live-roster-empty">
                Chưa có học sinh nào vào lớp — gửi mã <strong>{roomCode}</strong> hoặc
                bấm <strong>Mời HS</strong>.
              </span>
            ) : (
              students.map((st) => {
                const isViewing = activeBoardKey === st.id;
                const isSpotlighted = controls.spotlightBoardKey === st.id;
                const studentCustomTools = perStudentToolMap[st.id];
                const isIndividuallyLocked = Boolean(perStudentLockMap[st.id]);
                const isStudentHandRaised = st.handRaisedAt != null;
                const studentTrophies = st.trophiesCount ?? 0;
                return (
                  <div key={st.id} className="roster-student-wrap">
                    <button
                      type="button"
                      className={`roster-chip ${isViewing ? 'is-selected' : ''} ${
                        isSpotlighted ? 'is-spotlighted' : ''
                      } ${isIndividuallyLocked ? 'is-locked' : ''} ${
                        isStudentHandRaised ? 'is-hand-raised' : ''
                      } ${st.online ? 'is-online' : 'is-offline'}`}
                      data-testid={`roster-student-${st.id}`}
                      onClick={() => onSelectBoardKey(st.id)}
                      title={`Xem & chấm bài của ${st.name}`}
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
                      {studentTrophies > 0 && (
                        <span
                          className="roster-trophy-tag"
                          data-testid={`roster-trophy-tag-${st.id}`}
                          title={`${st.name} hiện có ${studentTrophies} cúp khen ngợi`}
                        >
                          <Trophy size={10} />
                          {studentTrophies}
                        </span>
                      )}
                      {isStudentHandRaised && (
                        <span
                          className="roster-hand-tag"
                          data-testid={`roster-hand-tag-${st.id}`}
                          title={`${st.name} đang giơ tay`}
                        >
                          <Hand size={10} />
                        </span>
                      )}
                      {st.online && st.audioBlocked && (
                        <span
                          className="roster-audio-blocked-tag"
                          data-testid={`roster-audio-blocked-${st.id}`}
                          title={`${st.name} chưa bật được loa (trình duyệt chặn tự phát) — nhắc HS chạm vào màn hình`}
                        >
                          <VolumeX size={10} />
                        </span>
                      )}
                      {isIndividuallyLocked && (
                        <span
                          className="roster-lock-tag"
                          data-testid={`roster-lock-tag-${st.id}`}
                          title={`${st.name} đang bị khóa vẽ cá nhân`}
                        >
                          <Lock size={10} />
                        </span>
                      )}
                      {studentCustomTools && (
                        <span
                          className="roster-tool-tag"
                          data-testid={`roster-tool-tag-${st.id}`}
                          title={`Đang cấp riêng ${studentCustomTools.length}/${ALL_WORKSHEET_TOOLS.length} công cụ`}
                        >
                          <Wrench size={10} />
                          {studentCustomTools.length}
                        </span>
                      )}
                      {st.submittedAt && (
                        <span className="roster-submitted-tag">Đã nộp</span>
                      )}
                      {isSpotlighted && (
                        <span className="roster-spotlight-tag">Đang chiếu</span>
                      )}
                    </button>

                    {isViewing && (
                      <div
                        className="live-dropdown-wrap"
                        ref={studentActionMenuRef}
                      >
                        <button
                          type="button"
                          className={`roster-action-trigger-btn ${
                            openMenu === 'student-actions' ? 'is-active' : ''
                          }`}
                          data-testid={`btn-student-actions-${st.id}`}
                          aria-expanded={openMenu === 'student-actions'}
                          title={`Thao tác nhanh cho ${st.name}`}
                          onClick={(e) => {
                            const rect =
                              e.currentTarget.getBoundingClientRect();
                            setStudentActionAlignRight(
                              typeof window !== 'undefined' &&
                                rect.left > window.innerWidth - 320
                            );
                            setOpenMenu((prev) =>
                              prev === 'student-actions'
                                ? null
                                : 'student-actions'
                            );
                          }}
                        >
                          <MoreVertical size={13} />
                        </button>

                        {openMenu === 'student-actions' && (
                          <div
                            className={`live-dropdown-popover roster-actions-popover ${
                              studentActionAlignRight ? 'is-align-right' : ''
                            }`}
                            data-testid={`student-actions-popover-${st.id}`}
                            role="menu"
                          >
                            {onAwardTrophy && (
                              <button
                                type="button"
                                role="menuitem"
                                className="live-dropdown-item is-trophy-item"
                                data-testid={`btn-student-award-trophy-${st.id}`}
                                onClick={() => {
                                  setOpenMenu(null);
                                  onAwardTrophy([st.id], 1);
                                }}
                              >
                                <Trophy size={15} />
                                <div className="live-dropdown-item-text">
                                  <strong>Tặng cúp (+1)</strong>
                                  <span>
                                    Khen ngợi &amp; cộng 1 cúp cho {st.name}
                                  </span>
                                </div>
                                <span className="live-dropdown-pill is-trophy">
                                  🏆 {studentTrophies}
                                </span>
                              </button>
                            )}

                            {isStudentHandRaised && onLowerStudentHands && (
                              <button
                                type="button"
                                role="menuitem"
                                className="live-dropdown-item"
                                data-testid={`btn-student-lower-hand-${st.id}`}
                                onClick={() => {
                                  setOpenMenu(null);
                                  onLowerStudentHands([st.id]);
                                }}
                              >
                                <Hand size={15} />
                                <div className="live-dropdown-item-text">
                                  <strong>Hạ tay</strong>
                                  <span>
                                    Đánh dấu đã hỗ trợ xong {st.name}
                                  </span>
                                </div>
                                <span className="live-dropdown-pill is-warning">
                                  Đang giơ
                                </span>
                              </button>
                            )}

                            {onToggleStudentDrawingLock && (
                              <button
                                type="button"
                                role="menuitem"
                                className="live-dropdown-item"
                                data-testid={`btn-student-lock-${st.id}`}
                                onClick={() => {
                                  setOpenMenu(null);
                                  onToggleStudentDrawingLock(
                                    st.id,
                                    !isIndividuallyLocked
                                  );
                                }}
                              >
                                {isIndividuallyLocked ? (
                                  <Unlock size={15} />
                                ) : (
                                  <Lock size={15} />
                                )}
                                <div className="live-dropdown-item-text">
                                  <strong>
                                    {isIndividuallyLocked
                                      ? 'Mở khóa vẽ'
                                      : 'Khóa vẽ riêng'}
                                  </strong>
                                  <span>
                                    {isIndividuallyLocked
                                      ? `${st.name} đang bị khóa thao tác vẽ`
                                      : `Tạm khóa vẽ chỉ mình ${st.name}`}
                                  </span>
                                </div>
                                <span
                                  className={`live-dropdown-pill ${
                                    isIndividuallyLocked ? 'is-warning' : ''
                                  }`}
                                >
                                  {isIndividuallyLocked ? 'Đang khóa' : 'Đang mở'}
                                </span>
                              </button>
                            )}

                            {onOpenToolScopeModal && (
                              <button
                                type="button"
                                role="menuitem"
                                className="live-dropdown-item"
                                data-testid={`btn-student-tools-${st.id}`}
                                onClick={() => {
                                  setOpenMenu(null);
                                  onOpenToolScopeModal(st.id);
                                }}
                              >
                                <Wrench size={15} />
                                <div className="live-dropdown-item-text">
                                  <strong>Công cụ riêng</strong>
                                  <span>
                                    Giới hạn hoặc mở khóa công cụ cho {st.name}
                                  </span>
                                </div>
                                <span
                                  className={`live-dropdown-pill ${
                                    studentCustomTools ? 'is-active' : ''
                                  }`}
                                >
                                  {studentCustomTools
                                    ? `${studentCustomTools.length}/${ALL_WORKSHEET_TOOLS.length}`
                                    : 'Theo lớp'}
                                </span>
                              </button>
                            )}

                            {controls.collaborationMode === 'individual' && (
                              <button
                                type="button"
                                role="menuitem"
                                className="live-dropdown-item"
                                data-testid="btn-toggle-spotlight"
                                onClick={() => {
                                  setOpenMenu(null);
                                  onToggleSpotlight(
                                    isSpotlighted ? null : st.id
                                  );
                                }}
                              >
                                {isSpotlighted ? (
                                  <EyeOff size={15} />
                                ) : (
                                  <Eye size={15} />
                                )}
                                <div className="live-dropdown-item-text">
                                  <strong>
                                    {isSpotlighted
                                      ? 'Dừng chiếu lên lớp'
                                      : 'Chiếu bài lên lớp'}
                                  </strong>
                                  <span>
                                    {isSpotlighted
                                      ? 'Tắt chia sẻ màn hình bài này'
                                      : 'Cho cả lớp xem bài của bạn này'}
                                  </span>
                                </div>
                                {isSpotlighted && (
                                  <span className="live-dropdown-pill is-warning">
                                    Đang chiếu
                                  </span>
                                )}
                              </button>
                            )}

                            {onRequestRemoveStudent && (
                              <>
                                <div className="live-dropdown-divider" />
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="live-dropdown-item is-danger"
                                  data-testid={`btn-remove-student-${st.id}`}
                                  onClick={() => {
                                    setOpenMenu(null);
                                    onRequestRemoveStudent(st);
                                  }}
                                >
                                  <UserMinus size={15} />
                                  <div className="live-dropdown-item-text">
                                    <strong>Xóa khỏi lớp</strong>
                                    <span>
                                      Ngắt kết nối và xóa bài của {st.name}
                                    </span>
                                  </div>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
