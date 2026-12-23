import React, { useState } from 'react';
import {
  BookLock,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  LogOut,
  MousePointerClick,
  RefreshCw,
  Send,
  Timer,
  Trash2,
  Unlock,
  UploadCloud,
  UserCheck,
  Users,
  Volume2,
  Wrench,
} from 'lucide-react';
import type { LiveRole, ParticipantInfo, RoomControls } from '../types';
import type { ConnectionStatus } from '../hooks/useClassroom';
import { getPeerDisplayLabel } from '../utils/peerClassroomLogic';
import {
  ALL_WORKSHEET_TOOLS,
  resolveEffectiveToolScope,
  sanitizeAllowedToolsByStudent,
} from '../utils/toolScopeLogic';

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
  silentStudentInspection?: boolean;
  onSelectBoardKey: (boardKey: string) => void;
  onToggleCollaborationMode: () => void;
  onToggleLockDrawing: () => void;
  onTogglePageLock: () => void;
  onOpenPageScopeModal?: () => void;
  onOpenToolScopeModal?: (targetId?: string) => void;
  onOpenPeerViewModal?: () => void;
  onOpenPeerGradingModal?: () => void;
  studentViewedBoardKey?: string;
  studentCompareWithPeer?: boolean;
  onSelectStudentViewedBoardKey?: (boardKey: string) => void;
  onToggleStudentCompareWithPeer?: () => void;
  onToggleFollowTeacher: () => void;
  onToggleSyncAudio: () => void;
  onToggleSpotlight: (boardKey: string | null) => void;
  onToggleLaserMode: () => void;
  onToggleTimerWidget?: () => void;
  onPushAssetsToRoom: () => void;
  onSubmitWork: (submitted: boolean) => void;
  onLeaveRoom: () => void;
  onCloseAndDeleteRoom?: () => void;
  isClosingRoom?: boolean;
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
  silentStudentInspection = true,
  onSelectBoardKey,
  onToggleCollaborationMode,
  onToggleLockDrawing,
  onTogglePageLock,
  onOpenPageScopeModal,
  onOpenToolScopeModal,
  onOpenPeerViewModal,
  onOpenPeerGradingModal,
  studentViewedBoardKey = 'self',
  studentCompareWithPeer = false,
  onSelectStudentViewedBoardKey,
  onToggleStudentCompareWithPeer,
  onToggleFollowTeacher,
  onToggleSyncAudio,
  onToggleSpotlight,
  onToggleLaserMode,
  onToggleTimerWidget,
  onPushAssetsToRoom,
  onSubmitWork,
  onLeaveRoom,
  onCloseAndDeleteRoom,
  isClosingRoom = false,
}) => {
  const [copied, setCopied] = useState(false);

  const students = participants.filter((p) => p.role === 'student');
  const onlineStudents = students.filter((p) => p.online);
  const hasMultipleStudents = students.length > 1;
  const selfInfo = students.find((p) => p.id === selfParticipantId);
  const isSubmitted = Boolean(selfInfo?.submittedAt);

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
  const classToolsCount = Array.isArray(controls.allowedTools)
    ? controls.allowedTools.length
    : null;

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
            <span className="live-student-name-chip" data-testid="live-student-badge">
              Học sinh: <strong>{selfName}</strong>
            </span>
          )}
        </div>

        {role === 'teacher' ? (
          <div className="live-teacher-actions">
            <button
              type="button"
              className={`live-chip-btn ${
                controls.collaborationMode === 'shared' ? 'is-active' : ''
              }`}
              data-testid="btn-live-collab-mode"
              onClick={onToggleCollaborationMode}
              title="Chuyển giữa chế độ làm riêng từng học sinh và bảng chung 1-1"
            >
              <Users size={14} />
              <span>
                {controls.collaborationMode === 'shared'
                  ? 'Bảng chung (1-1)'
                  : 'Riêng từng HS'}
              </span>
            </button>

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
              <span>{controls.drawingLocked ? 'Đang khóa vẽ HS' : 'Khóa vẽ HS'}</span>
            </button>

            <button
              type="button"
              className={`live-chip-btn ${
                controls.pageLock ? 'is-warning' : ''
              }`}
              data-testid="btn-live-page-lock"
              onClick={onTogglePageLock}
              title="Khóa không cho học sinh tự chuyển sang trang khác"
            >
              <BookLock size={14} />
              <span>{controls.pageLock ? 'Đang khóa trang' : 'Khóa trang HS'}</span>
            </button>

            {totalPagesCount > 1 && onOpenPageScopeModal && (
              <button
                type="button"
                className={`live-chip-btn ${
                  Array.isArray(controls.allowedPageIds) ? 'is-warning' : ''
                }`}
                data-testid="btn-live-page-scope"
                onClick={onOpenPageScopeModal}
                title="Chọn các trang học sinh được phép xem và làm bài (ẩn các trang còn lại)"
              >
                <Layers size={14} />
                <span>
                  {Array.isArray(controls.allowedPageIds)
                    ? `Trang HS: ${visiblePagesCount}/${totalPagesCount}`
                    : 'Trang HS: Tất cả'}
                </span>
              </button>
            )}

            {onOpenToolScopeModal && (
              <button
                type="button"
                className={`live-chip-btn ${
                  toolScopeInfo.hasAnyRoomRestriction ? 'is-warning' : ''
                }`}
                data-testid="btn-live-tool-scope"
                onClick={() => onOpenToolScopeModal('class')}
                title="Giới hạn công cụ vẽ/viết cho cả lớp hoặc cấp riêng từng học sinh"
              >
                <Wrench size={14} />
                <span>
                  {classToolsCount !== null
                    ? `Công cụ HS: ${classToolsCount}/${ALL_WORKSHEET_TOOLS.length}${
                        perStudentToolCount > 0 ? ` (+${perStudentToolCount})` : ''
                      }`
                    : perStudentToolCount > 0
                      ? `Công cụ HS: Riêng (${perStudentToolCount} HS)`
                      : 'Công cụ HS: Tất cả'}
                </span>
              </button>
            )}

            {controls.collaborationMode === 'individual' &&
              onOpenPeerViewModal &&
              (hasMultipleStudents || Boolean(controls.peerViewEnabled)) && (
                <button
                  type="button"
                  className={`live-chip-btn ${
                    controls.peerViewEnabled ? 'is-active' : ''
                  }`}
                  data-testid="btn-live-peer-view"
                  onClick={onOpenPeerViewModal}
                  title="Cho phép học sinh xem và so sánh bài của các bạn khác"
                >
                  <Eye size={14} />
                  <span>
                    {controls.peerViewEnabled ? 'Đang mở Xem bài' : 'Xem bài bạn'}
                  </span>
                </button>
              )}

            {controls.collaborationMode === 'individual' &&
              onOpenPeerGradingModal &&
              (hasMultipleStudents || Boolean(controls.peerGradingEnabled)) && (
                <button
                  type="button"
                  className={`live-chip-btn ${
                    controls.peerGradingEnabled ? 'is-warning' : ''
                  }`}
                  data-testid="btn-live-peer-grading"
                  onClick={onOpenPeerGradingModal}
                  title="Ghép cặp học sinh chấm điểm chéo 1-1 cho nhau"
                >
                  <UserCheck size={14} />
                  <span>
                    {controls.peerGradingEnabled ? 'Đang Chấm chéo' : 'Chấm chéo'}
                  </span>
                </button>
              )}

            <button
              type="button"
              className={`live-chip-btn ${
                controls.followTeacher ? 'is-active' : ''
              }`}
              data-testid="btn-live-follow"
              onClick={onToggleFollowTeacher}
              title="Học sinh tự động chuyển trang theo giáo viên"
            >
              <RefreshCw size={14} />
              <span>Theo trang GV</span>
            </button>

            {hasAudio && (
              <button
                type="button"
                className={`live-chip-btn ${
                  controls.syncAudio ? 'is-active' : ''
                }`}
                data-testid="btn-live-sync-audio"
                onClick={onToggleSyncAudio}
                title="Đồng bộ Play/Pause/Tua Audio từ giáo viên tới học sinh"
              >
                <Volume2 size={14} />
                <span>Đồng bộ Audio</span>
              </button>
            )}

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

            {onToggleTimerWidget && (
              <button
                type="button"
                className={`live-chip-btn ${
                  controls.timer?.visible
                    ? controls.timer.running
                      ? 'is-warning'
                      : 'is-active'
                    : ''
                }`}
                data-testid="btn-live-timer"
                onClick={onToggleTimerWidget}
                title="Bật/tắt đồng hồ đếm ngược / đếm xuôi cho cả lớp"
              >
                <Timer size={14} />
                <span>Đồng hồ</span>
              </button>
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
                <span>{isSyncingAssets ? 'Đang gửi...' : 'Cập nhật đề lên lớp'}</span>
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
            {controls.pageLock && (
              <span
                className="live-status-pill is-warning"
                data-testid="student-page-locked-banner"
              >
                <BookLock size={13} />
                <span>Đang khóa chuyển trang</span>
              </span>
            )}
            {Array.isArray(controls.allowedPageIds) &&
              visiblePagesCount < totalPagesCount && (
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

        {role === 'teacher' && onCloseAndDeleteRoom && (
          <button
            type="button"
            className="live-chip-btn is-danger"
            data-testid="btn-live-delete-room"
            onClick={onCloseAndDeleteRoom}
            disabled={isClosingRoom}
            title="Đóng lớp học ngay và xóa toàn bộ dữ liệu lớp trên máy chủ"
          >
            <Trash2 size={14} />
            <span>{isClosingRoom ? 'Đang xóa...' : 'Đóng & xóa lớp học'}</span>
          </button>
        )}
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

          {silentStudentInspection &&
            activeBoardKey !== 'teacher' &&
            activeBoardKey !== 'shared' &&
            controls.spotlightBoardKey !== activeBoardKey && (
              <span
                className="silent-inspection-pill"
                data-testid="silent-inspection-badge"
                title="Bạn có thể tự do lật trang và chấm bài cho học sinh này mà không làm nhảy trang bên màn hình của học sinh"
              >
                <Eye size={12} />
                <span>Chấm tự do (không kéo trang HS)</span>
              </span>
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
                return (
                  <div key={st.id} className="roster-student-wrap">
                    <button
                      type="button"
                      className={`roster-chip ${isViewing ? 'is-selected' : ''} ${
                        isSpotlighted ? 'is-spotlighted' : ''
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

                    {isViewing && onOpenToolScopeModal && (
                      <button
                        type="button"
                        className={`roster-spotlight-btn ${
                          studentCustomTools ? 'is-active' : ''
                        }`}
                        data-testid={`btn-student-tools-${st.id}`}
                        onClick={() => onOpenToolScopeModal(st.id)}
                        title={`Cấp công cụ riêng cho ${st.name}`}
                      >
                        <Wrench size={12} />
                        <span>Công cụ</span>
                      </button>
                    )}

                    {isViewing && controls.collaborationMode === 'individual' && (
                      <button
                        type="button"
                        className={`roster-spotlight-btn ${
                          isSpotlighted ? 'is-active' : ''
                        }`}
                        data-testid="btn-toggle-spotlight"
                        onClick={() =>
                          onToggleSpotlight(isSpotlighted ? null : st.id)
                        }
                        title={
                          isSpotlighted
                            ? 'Dừng chiếu bài này cho cả lớp'
                            : 'Chiếu bài học sinh này cho cả lớp xem'
                        }
                      >
                        {isSpotlighted ? <EyeOff size={13} /> : <Eye size={13} />}
                        <span>{isSpotlighted ? 'Tắt chiếu' : 'Chiếu lớp'}</span>
                      </button>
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
