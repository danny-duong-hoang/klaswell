import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Lock,
  LogOut,
  MousePointerClick,
  RefreshCw,
  Send,
  Unlock,
  UploadCloud,
  Users,
  Volume2,
} from 'lucide-react';
import type { LiveRole, ParticipantInfo, RoomControls } from '../types';
import type { ConnectionStatus } from '../hooks/useClassroom';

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
  onSelectBoardKey: (boardKey: string) => void;
  onToggleCollaborationMode: () => void;
  onToggleLockDrawing: () => void;
  onToggleFollowTeacher: () => void;
  onToggleSyncAudio: () => void;
  onToggleSpotlight: (boardKey: string | null) => void;
  onToggleLaserMode: () => void;
  onPushAssetsToRoom: () => void;
  onSubmitWork: (submitted: boolean) => void;
  onLeaveRoom: () => void;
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
  onSelectBoardKey,
  onToggleCollaborationMode,
  onToggleLockDrawing,
  onToggleFollowTeacher,
  onToggleSyncAudio,
  onToggleSpotlight,
  onToggleLaserMode,
  onPushAssetsToRoom,
  onSubmitWork,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState(false);

  const students = participants.filter((p) => p.role === 'student');
  const onlineStudents = students.filter((p) => p.online);
  const selfInfo = students.find((p) => p.id === selfParticipantId);
  const isSubmitted = Boolean(selfInfo?.submittedAt);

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
              title="Khóa hoặc mở quyền vẽ/viết của học sinh"
            >
              {controls.drawingLocked ? <Lock size={14} /> : <Unlock size={14} />}
              <span>{controls.drawingLocked ? 'Đang khóa HS' : 'Khóa vẽ HS'}</span>
            </button>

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
              <span className="live-status-pill is-warning" data-testid="student-locked-banner">
                <Lock size={13} />
                <span>Giáo viên đang tạm khóa vẽ</span>
              </span>
            )}
            {controls.spotlightBoardKey &&
              controls.spotlightBoardKey !== selfParticipantId && (
                <span className="live-status-pill is-info">
                  <Eye size={13} />
                  <span>Đang xem bài giáo viên chiếu</span>
                </span>
              )}
            {controls.collaborationMode === 'shared' && !controls.spotlightBoardKey && (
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
          title="Rời phòng học Live"
        >
          <LogOut size={14} />
          <span>Rời lớp</span>
        </button>
      </div>

      {/* Teacher Roster Row: switch between Teacher board & individual student boards */}
      {role === 'teacher' && (
        <div className="live-roster-row" data-testid="live-roster-row">
          <span className="live-roster-label">
            Học sinh ({onlineStudents.length}/{students.length} online):
          </span>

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
                return (
                  <div key={st.id} className="roster-student-wrap">
                    <button
                      type="button"
                      className={`roster-chip ${isViewing ? 'is-selected' : ''} ${
                        st.online ? 'is-online' : 'is-offline'
                      }`}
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
                      {st.submittedAt && (
                        <span className="roster-submitted-tag">Đã nộp</span>
                      )}
                    </button>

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
                        <Eye size={13} />
                        <span>{isSpotlighted ? 'Đang chiếu' : 'Chiếu lớp'}</span>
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
