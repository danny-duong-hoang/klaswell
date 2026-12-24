import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  GraduationCap,
  Loader2,
  Lock,
  LogIn,
  Radio,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { CollaborationMode, TeacherAccount } from '../types';
import {
  activatePendingAccount,
  fetchCurrentAccount,
  getLiveApiBaseUrl,
} from '../utils/liveClient';

interface LiveClassroomModalProps {
  isOpen: boolean;
  initialTab?: 'create' | 'join';
  initialJoinCode?: string;
  hasLocalPages: boolean;
  hasLocalAudio: boolean;
  isBusy: boolean;
  busyStatus: string | null;
  errorMessage: string | null;
  teacherAccount: TeacherAccount | null;
  onOpenAuthModal: (mode?: 'login' | 'register') => void;
  onAccountUpdated: (account: TeacherAccount | null) => void;
  onCreateRoom: (params: {
    title: string;
    teacherName: string;
    collaborationMode: CollaborationMode;
    onCodeReady?: (code: string) => void;
  }) => Promise<{ code: string } | null>;
  onJoinRoom: (params: { code: string; studentName: string }) => Promise<boolean>;
  onClose: () => void;
}

export const LiveClassroomModal: React.FC<LiveClassroomModalProps> = ({
  isOpen,
  initialTab = 'create',
  initialJoinCode = '',
  hasLocalPages,
  hasLocalAudio,
  isBusy,
  busyStatus,
  errorMessage,
  teacherAccount,
  onOpenAuthModal,
  onAccountUpdated,
  onCreateRoom,
  onJoinRoom,
  onClose,
}) => {
  const [tab, setTab] = useState<'create' | 'join'>(initialTab);
  const [title, setTitle] = useState('Lớp học trực tuyến');
  const [teacherName, setTeacherName] = useState(
    teacherAccount?.displayName || 'Giáo viên'
  );
  const [collaborationMode, setCollaborationMode] =
    useState<CollaborationMode>('individual');

  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [studentName, setStudentName] = useState('');
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [inlineInviteCode, setInlineInviteCode] = useState('');
  const [authActionBusy, setAuthActionBusy] = useState(false);
  const [authActionError, setAuthActionError] = useState<string | null>(null);

  const [showEndpointConfig, setShowEndpointConfig] = useState(false);
  const [apiUrlInput, setApiUrlInput] = useState(() => getLiveApiBaseUrl());

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    if (initialJoinCode) {
      setJoinCode(initialJoinCode.toUpperCase());
    }
    setCreatedCode(null);
    setCopiedLink(false);
    setAuthActionError(null);
    setInlineInviteCode('');
    if (teacherAccount?.displayName) {
      setTeacherName(teacherAccount.displayName);
    }
  }, [isOpen, initialTab, initialJoinCode, teacherAccount?.displayName]);

  if (!isOpen) return null;

  const inviteUrl = createdCode
    ? `${window.location.origin}/?room=${createdCode}`
    : '';

  const handleSaveApiOverride = () => {
    const trimmed = apiUrlInput.trim().replace(/\/+$/, '');
    try {
      if (trimmed) {
        window.localStorage.setItem('klaswell.liveApiUrl', trimmed);
      } else {
        window.localStorage.removeItem('klaswell.liveApiUrl');
      }
    } catch {
      // Ignore
    }
    setShowEndpointConfig(false);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onCreateRoom({
      title: title.trim() || 'Phòng học Klaswell',
      teacherName: teacherName.trim() || 'Giáo viên',
      collaborationMode,
      onCodeReady: (code) => setCreatedCode(code),
    });
    if (res?.code) {
      setCreatedCode(res.code);
    } else {
      setCreatedCode(null);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onJoinRoom({
      code: joinCode.trim().toUpperCase(),
      studentName: studentName.trim(),
    });
    if (ok) {
      onClose();
    }
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const currentApiBase = getLiveApiBaseUrl();

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="live-classroom-modal"
    >
      <div className="modal-card live-modal-card">
        <div className="settings-modal-header">
          <div className="live-modal-title-row">
            <Radio size={20} className="live-modal-icon" />
            <h2 className="modal-title">Phòng học Online (Live)</h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {!createdCode && (
          <div className="live-tab-switch" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'create'}
              className={`live-tab-btn ${tab === 'create' ? 'is-active' : ''}`}
              data-testid="tab-create-room"
              onClick={() => setTab('create')}
            >
              <GraduationCap size={16} />
              <span>Giáo viên tạo lớp</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'join'}
              className={`live-tab-btn ${tab === 'join' ? 'is-active' : ''}`}
              data-testid="tab-join-room"
              onClick={() => setTab('join')}
            >
              <Users size={16} />
              <span>Học sinh vào lớp</span>
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="teacher-alert is-error" role="alert">
            {errorMessage}
          </div>
        )}

        {busyStatus && (
          <div className="teacher-alert is-loading">
            <Loader2 size={16} className="spin-icon" />
            <span>{busyStatus}</span>
          </div>
        )}

        {createdCode ? (
          <div className="live-created-panel" data-testid="live-room-created">
            <div className="live-created-badge">
              {isBusy ? 'Đang đồng bộ tài liệu...' : 'Phòng học đã sẵn sàng'}
            </div>
            <div className="live-code-box">
              <span className="live-code-label">Mã lớp học</span>
              <strong className="live-code-value" data-testid="created-room-code">
                {createdCode}
              </strong>
            </div>

            <div className="live-invite-row">
              <input
                type="text"
                readOnly
                value={inviteUrl}
                className="live-input live-invite-input"
                aria-label="Link mời học sinh"
              />
              <button
                type="button"
                className="live-copy-btn"
                data-testid="btn-copy-invite"
                onClick={handleCopyInvite}
              >
                {copiedLink ? <Check size={16} /> : <Copy size={16} />}
                <span>{copiedLink ? 'Đã chép' : 'Chép link'}</span>
              </button>
            </div>

            <p className="live-helper-text">
              Gửi link trên (hoặc mã <strong>{createdCode}</strong>) cho học sinh qua
              Zoom / Google Meet / Zalo. Học sinh chỉ cần nhập tên để vào làm bài ngay.
            </p>

            <div className="modal-actions">
              <button
                type="button"
                className="modal-btn is-primary"
                data-testid="btn-start-teaching"
                disabled={isBusy}
                onClick={onClose}
              >
                {isBusy ? 'Đang đồng bộ đề & audio...' : 'Bắt đầu dạy ngay'}
              </button>
            </div>
          </div>
        ) : tab === 'create' ? (
          !teacherAccount ? (
            <div className="live-auth-gate-card" data-testid="live-create-auth-gate">
              <div className="live-auth-gate-icon">
                <Lock size={24} />
              </div>
              <h3>Cần tài khoản Giáo viên để tạo lớp Live</h3>
              <p>
                Học sinh vẫn vào lớp tự do bằng link/mã lớp và ai cũng có thể
                dùng bảng dạy offline. Riêng việc tạo phòng học Live cần đăng
                nhập tài khoản Giáo viên đã được duyệt.
              </p>
              <div className="live-auth-gate-actions">
                <button
                  type="button"
                  className="modal-btn is-primary"
                  data-testid="btn-gate-login"
                  onClick={() => onOpenAuthModal('login')}
                >
                  <LogIn size={15} />
                  <span>Đăng nhập</span>
                </button>
                <button
                  type="button"
                  className="modal-btn is-cancel"
                  data-testid="btn-gate-register"
                  onClick={() => onOpenAuthModal('register')}
                >
                  <UserPlus size={15} />
                  <span>Đăng ký tài khoản GV</span>
                </button>
              </div>
            </div>
          ) : teacherAccount.status !== 'active' ? (
            <div className="live-auth-gate-card" data-testid="live-create-status-gate">
              <div
                className={`live-auth-gate-icon ${
                  teacherAccount.status === 'pending' ? 'is-warning' : 'is-danger'
                }`}
              >
                {teacherAccount.status === 'pending' ? (
                  <Clock size={24} />
                ) : (
                  <ShieldAlert size={24} />
                )}
              </div>
              <h3>
                {teacherAccount.status === 'pending'
                  ? `Tài khoản @${teacherAccount.username} đang chờ duyệt`
                  : `Tài khoản @${teacherAccount.username} đang bị tạm khóa`}
              </h3>
              <p>
                {teacherAccount.status === 'pending'
                  ? 'Bạn cần Admin duyệt tài khoản (hoặc nhập Mã mời từ Admin) để mở quyền tạo Phòng học Live.'
                  : 'Tài khoản này đã bị Admin tạm khóa quyền tạo phòng học Live.'}
              </p>

              {authActionError && (
                <div className="teacher-alert is-error" role="alert">
                  {authActionError}
                </div>
              )}

              {teacherAccount.status === 'pending' && (
                <form
                  className="auth-invite-redeem-row"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!inlineInviteCode.trim()) return;
                    setAuthActionBusy(true);
                    setAuthActionError(null);
                    try {
                      const updated = await activatePendingAccount(
                        inlineInviteCode.trim()
                      );
                      onAccountUpdated(updated);
                      setInlineInviteCode('');
                    } catch (err) {
                      setAuthActionError(
                        err instanceof Error
                          ? err.message
                          : 'Không thể kích hoạt bằng mã mời.'
                      );
                    } finally {
                      setAuthActionBusy(false);
                    }
                  }}
                >
                  <input
                    type="text"
                    className="live-input"
                    value={inlineInviteCode}
                    onChange={(e) => setInlineInviteCode(e.target.value)}
                    placeholder="Nhập Mã mời nếu có..."
                  />
                  <button
                    type="submit"
                    className="live-copy-btn"
                    disabled={authActionBusy || !inlineInviteCode.trim()}
                  >
                    Kích hoạt
                  </button>
                </form>
              )}

              <div className="live-auth-gate-actions">
                <button
                  type="button"
                  className="modal-btn is-cancel"
                  onClick={async () => {
                    setAuthActionBusy(true);
                    setAuthActionError(null);
                    try {
                      const fresh = await fetchCurrentAccount();
                      onAccountUpdated(fresh);
                    } catch (err) {
                      setAuthActionError(
                        err instanceof Error
                          ? err.message
                          : 'Không kiểm tra được trạng thái.'
                      );
                    } finally {
                      setAuthActionBusy(false);
                    }
                  }}
                  disabled={authActionBusy}
                >
                  <RefreshCw
                    size={14}
                    className={authActionBusy ? 'spin-icon' : ''}
                  />
                  <span>Kiểm tra lại</span>
                </button>
                <button
                  type="button"
                  className="modal-btn is-primary"
                  onClick={() => onOpenAuthModal('login')}
                >
                  <UserCheck size={15} />
                  <span>Quản lý tài khoản</span>
                </button>
              </div>
            </div>
          ) : (
            <form className="live-form" onSubmit={handleCreateSubmit}>
              <div className="live-signed-in-strip">
                <div className="live-signed-in-user">
                  <UserCheck size={15} />
                  <span>
                    Giáo viên: <strong>{teacherAccount.displayName}</strong> (
                    @{teacherAccount.username})
                  </span>
                </div>
                <button
                  type="button"
                  className="live-link-btn"
                  onClick={() => onOpenAuthModal('login')}
                >
                  Đổi tài khoản
                </button>
              </div>

              <label className="live-field">
                <span>Tên buổi học</span>
                <input
                  type="text"
                  className="live-input"
                  data-testid="input-room-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: YLE Movers - Listening Part 5"
                  maxLength={80}
                />
              </label>

              <label className="live-field">
                <span>Tên hiển thị của giáo viên</span>
                <input
                  type="text"
                  className="live-input"
                  data-testid="input-teacher-name"
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="Giáo viên"
                  maxLength={40}
                />
              </label>

              <div className="live-field">
                <span>Chế độ làm bài</span>
                <div className="live-mode-options">
                  <label
                    className={`live-mode-card ${
                      collaborationMode === 'individual' ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="collab-mode"
                      checked={collaborationMode === 'individual'}
                      onChange={() => setCollaborationMode('individual')}
                    />
                    <div>
                      <strong>Mỗi học sinh làm bài riêng</strong>
                      <p>
                        Phù hợp dạy cả lớp: học sinh không thấy bài nhau, giáo
                        viên bấm từng tên để theo dõi &amp; chấm trực tiếp.
                      </p>
                    </div>
                  </label>
                  <label
                    className={`live-mode-card ${
                      collaborationMode === 'shared' ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="collab-mode"
                      checked={collaborationMode === 'shared'}
                      onChange={() => setCollaborationMode('shared')}
                    />
                    <div>
                      <strong>Làm chung trên 1 bảng (Dạy 1-1)</strong>
                      <p>
                        Giáo viên và học sinh cùng tô, nối dây và viết trực tiếp
                        trên cùng một trang đề theo thời gian thực.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              <div className="live-assets-summary">
                {hasLocalPages
                  ? `Sẽ tự động đưa bộ đề hiện tại${hasLocalAudio ? ' và file audio' : ''} lên lớp học.`
                  : 'Bạn chưa nạp trang đề — vẫn có thể tạo phòng trước rồi tải PDF/ảnh lên sau.'}
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="modal-btn is-cancel"
                  onClick={onClose}
                  disabled={isBusy}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="modal-btn is-primary"
                  data-testid="btn-submit-create-room"
                  disabled={isBusy}
                >
                  {isBusy ? 'Đang tạo...' : 'Tạo lớp & Lấy mã'}
                </button>
              </div>
            </form>
          )
        ) : (
          <form className="live-form" onSubmit={handleJoinSubmit}>
            <label className="live-field">
              <span>Mã lớp học (6 ký tự)</span>
              <input
                type="text"
                className="live-input live-code-input"
                data-testid="input-join-code"
                value={joinCode}
                onChange={(e) =>
                  setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                }
                placeholder="VD: KW7M4P"
                maxLength={10}
                required
              />
            </label>

            <label className="live-field">
              <span>Tên của bạn (Học sinh)</span>
              <input
                type="text"
                className="live-input"
                data-testid="input-student-name"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Nhập tên của bạn..."
                maxLength={50}
                required
              />
            </label>

            <div className="modal-actions">
              <button
                type="button"
                className="modal-btn is-cancel"
                onClick={onClose}
                disabled={isBusy}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="modal-btn is-primary"
                data-testid="btn-submit-join-room"
                disabled={isBusy || !joinCode.trim() || !studentName.trim()}
              >
                {isBusy ? 'Đang vào lớp...' : 'Vào lớp ngay'}
              </button>
            </div>
          </form>
        )}

        <div className="live-endpoint-footer">
          <button
            type="button"
            className="live-link-btn"
            onClick={() => setShowEndpointConfig((prev) => !prev)}
          >
            {showEndpointConfig
              ? 'Ẩn cấu hình máy chủ Live'
              : `Máy chủ Live: ${currentApiBase || 'Chưa cấu hình'}`}
          </button>

          {showEndpointConfig && (
            <div className="live-endpoint-editor">
              <input
                type="url"
                className="live-input"
                value={apiUrlInput}
                onChange={(e) => setApiUrlInput(e.target.value)}
                placeholder="https://klaswell-live.<subdomain>.workers.dev"
              />
              <button
                type="button"
                className="live-copy-btn"
                onClick={handleSaveApiOverride}
              >
                Lưu
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
