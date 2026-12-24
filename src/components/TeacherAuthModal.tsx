import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { TeacherAccount } from '../types';
import {
  getAccountStatusMeta,
  normalizeUsername,
  validateNewPassword,
  validateTeacherRegistration,
} from '../utils/authLogic';
import {
  activatePendingAccount,
  clearAuthToken,
  fetchCurrentAccount,
  loginTeacherAccount,
  registerTeacherAccount,
  updateOwnAccountProfile,
} from '../utils/liveClient';

interface TeacherAuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  account: TeacherAccount | null;
  onAccountChanged: (account: TeacherAccount | null) => void;
  onClose: () => void;
}

export const TeacherAuthModal: React.FC<TeacherAuthModalProps> = ({
  isOpen,
  initialMode = 'login',
  account,
  onAccountChanged,
  onClose,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  // Signed-in profile / activation / password change states
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setErrorMessage(null);
    setNoticeMessage(null);
    setCurrentPassword('');
    setNewPassword('');
    setRedeemCodeInput('');
    if (account) {
      setEditDisplayName(account.displayName);
    }
  }, [isOpen, initialMode, account]);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setNoticeMessage(null);
    const cleanUsername = normalizeUsername(username);
    if (!cleanUsername || !password) {
      setErrorMessage('Vui lòng nhập tên đăng nhập và mật khẩu.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await loginTeacherAccount({
        username: cleanUsername,
        password,
      });
      onAccountChanged(res.user);
      setPassword('');
      if (res.user.status === 'active') {
        onClose();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Đăng nhập không thành công.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setNoticeMessage(null);
    const validationError = validateTeacherRegistration({
      username,
      password,
      displayName,
    });
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setIsBusy(true);
    try {
      const res = await registerTeacherAccount({
        username: normalizeUsername(username),
        displayName: displayName.trim() || normalizeUsername(username),
        password,
        inviteCode: inviteCode.trim() || undefined,
      });
      onAccountChanged(res.user);
      setPassword('');
      setInviteCode('');
      if (res.user.status === 'active') {
        setNoticeMessage('Đăng ký và kích hoạt tài khoản Giáo viên thành công!');
      } else {
        setNoticeMessage(
          'Tạo tài khoản thành công! Hiện tài khoản đang chờ Admin duyệt.'
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Đăng ký không thành công.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleRedeemInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCodeInput.trim()) return;
    setErrorMessage(null);
    setNoticeMessage(null);
    setIsBusy(true);
    try {
      const updated = await activatePendingAccount(redeemCodeInput.trim());
      onAccountChanged(updated);
      setRedeemCodeInput('');
      setNoticeMessage('Kích hoạt tài khoản thành công! Bạn đã có thể tạo lớp Live.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể kích hoạt bằng mã mời.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleRefreshStatus = async () => {
    setErrorMessage(null);
    setNoticeMessage(null);
    setIsBusy(true);
    try {
      const fresh = await fetchCurrentAccount();
      onAccountChanged(fresh);
      if (fresh?.status === 'active') {
        setNoticeMessage('Tài khoản của bạn đã được duyệt!');
      } else if (fresh?.status === 'pending') {
        setNoticeMessage('Tài khoản vẫn đang chờ Admin duyệt.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không kiểm tra được trạng thái.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    setErrorMessage(null);
    setNoticeMessage(null);

    if (newPassword) {
      const pwdErr = validateNewPassword(newPassword);
      if (pwdErr) {
        setErrorMessage(pwdErr);
        return;
      }
    }

    setIsBusy(true);
    try {
      const updated = await updateOwnAccountProfile({
        displayName: editDisplayName.trim() || account.displayName,
        ...(newPassword
          ? { currentPassword, newPassword }
          : {}),
      });
      onAccountChanged(updated);
      setCurrentPassword('');
      setNewPassword('');
      setNoticeMessage('Đã cập nhật thông tin tài khoản.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể cập nhật tài khoản.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleLogout = () => {
    clearAuthToken();
    onAccountChanged(null);
    onClose();
  };

  const statusMeta = account ? getAccountStatusMeta(account.status) : null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="teacher-auth-modal"
      onClick={onClose}
    >
      <div
        className="modal-card auth-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="live-modal-title-row">
            <UserCheck size={20} className="live-modal-icon" />
            <h2 className="modal-title">
              {account ? 'Tài khoản Giáo viên' : 'Đăng nhập / Đăng ký Giáo viên'}
            </h2>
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

        {errorMessage && (
          <div className="teacher-alert is-error" role="alert">
            {errorMessage}
          </div>
        )}

        {noticeMessage && (
          <div className="dashboard-alert is-success" role="status">
            <CheckCircle2 size={16} />
            <span>{noticeMessage}</span>
          </div>
        )}

        {!account ? (
          <>
            <div className="live-tab-switch" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={`live-tab-btn ${mode === 'login' ? 'is-active' : ''}`}
                data-testid="tab-auth-login"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setNoticeMessage(null);
                }}
              >
                <LogIn size={16} />
                <span>Đăng nhập</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={`live-tab-btn ${
                  mode === 'register' ? 'is-active' : ''
                }`}
                data-testid="tab-auth-register"
                onClick={() => {
                  setMode('register');
                  setErrorMessage(null);
                  setNoticeMessage(null);
                }}
              >
                <UserPlus size={16} />
                <span>Đăng ký tài khoản</span>
              </button>
            </div>

            {mode === 'login' ? (
              <form className="live-form" onSubmit={handleLogin}>
                <label className="live-field">
                  <span>Tên đăng nhập</span>
                  <input
                    type="text"
                    className="live-input"
                    data-testid="input-auth-username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="VD: co_mai_anh"
                    autoComplete="username"
                    required
                  />
                </label>

                <label className="live-field">
                  <span>Mật khẩu</span>
                  <input
                    type="password"
                    className="live-input"
                    data-testid="input-auth-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    autoComplete="current-password"
                    required
                  />
                </label>

                <p className="live-helper-text">
                  Chỉ giáo viên cần tài khoản để tạo Phòng học Live &amp; đồng bộ
                  danh sách lớp. Học sinh vẫn vào lớp bằng link + tên.
                </p>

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
                    data-testid="btn-auth-submit-login"
                    disabled={isBusy}
                  >
                    {isBusy ? (
                      <>
                        <Loader2 size={15} className="spin-icon" />
                        <span>Đang đăng nhập...</span>
                      </>
                    ) : (
                      <span>Đăng nhập</span>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <form className="live-form" onSubmit={handleRegister}>
                <label className="live-field">
                  <span>Tên đăng nhập (không dấu, 3–32 ký tự)</span>
                  <input
                    type="text"
                    className="live-input"
                    data-testid="input-auth-reg-username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="VD: giaovien_anh"
                    autoComplete="username"
                    required
                  />
                </label>

                <label className="live-field">
                  <span>Tên hiển thị khi dạy (tùy chọn)</span>
                  <input
                    type="text"
                    className="live-input"
                    data-testid="input-auth-reg-displayname"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="VD: Cô Mai Anh"
                    maxLength={60}
                  />
                </label>

                <label className="live-field">
                  <span>Mật khẩu (tối thiểu 6 ký tự)</span>
                  <input
                    type="password"
                    className="live-input"
                    data-testid="input-auth-reg-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    autoComplete="new-password"
                    required
                  />
                </label>

                <label className="live-field">
                  <span>Mã mời kích hoạt nhanh (nếu có)</span>
                  <input
                    type="text"
                    className="live-input"
                    data-testid="input-auth-reg-invite"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Bỏ trống nếu chờ Admin duyệt"
                    maxLength={40}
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
                    data-testid="btn-auth-submit-register"
                    disabled={isBusy}
                  >
                    {isBusy ? (
                      <>
                        <Loader2 size={15} className="spin-icon" />
                        <span>Đang tạo...</span>
                      </>
                    ) : (
                      <span>Đăng ký tài khoản</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </>
        ) : (
          <div className="auth-profile-panel">
            <div className="auth-account-summary">
              <div className="auth-account-identity">
                <strong>{account.displayName}</strong>
                <span>@{account.username}</span>
              </div>
              {statusMeta && (
                <span
                  className={`auth-status-badge is-${statusMeta.tone}`}
                  data-testid="auth-status-badge"
                >
                  {account.status === 'active' ? (
                    <CheckCircle2 size={13} />
                  ) : account.status === 'pending' ? (
                    <Clock size={13} />
                  ) : (
                    <ShieldAlert size={13} />
                  )}
                  <span>{statusMeta.label}</span>
                </span>
              )}
            </div>

            {statusMeta && (
              <p className="auth-status-desc">{statusMeta.description}</p>
            )}

            {account.status === 'pending' && (
              <div className="auth-pending-box">
                <form className="auth-invite-redeem-row" onSubmit={handleRedeemInvite}>
                  <input
                    type="text"
                    className="live-input"
                    data-testid="input-redeem-invite"
                    value={redeemCodeInput}
                    onChange={(e) => setRedeemCodeInput(e.target.value)}
                    placeholder="Nhập Mã mời để kích hoạt ngay..."
                  />
                  <button
                    type="submit"
                    className="live-copy-btn"
                    disabled={isBusy || !redeemCodeInput.trim()}
                  >
                    Kích hoạt
                  </button>
                </form>

                <button
                  type="button"
                  className="dashboard-btn is-secondary"
                  onClick={handleRefreshStatus}
                  disabled={isBusy}
                >
                  <RefreshCw size={14} className={isBusy ? 'spin-icon' : ''} />
                  <span>Kiểm tra lại trạng thái duyệt</span>
                </button>
              </div>
            )}

            <form className="live-form auth-profile-form" onSubmit={handleSaveProfile}>
              <label className="live-field">
                <span>Tên hiển thị</span>
                <input
                  type="text"
                  className="live-input"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  maxLength={60}
                />
              </label>

              <div className="auth-password-divider">
                <KeyRound size={14} />
                <span>Đổi mật khẩu (bỏ trống nếu giữ nguyên)</span>
              </div>

              <label className="live-field">
                <span>Mật khẩu hiện tại</span>
                <input
                  type="password"
                  className="live-input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Nhập mật khẩu cũ..."
                  autoComplete="current-password"
                />
              </label>

              <label className="live-field">
                <span>Mật khẩu mới</span>
                <input
                  type="password"
                  className="live-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  autoComplete="new-password"
                />
              </label>

              <div className="auth-profile-actions">
                <button
                  type="button"
                  className="dashboard-btn is-danger"
                  data-testid="btn-auth-logout"
                  onClick={handleLogout}
                  disabled={isBusy}
                >
                  <LogOut size={15} />
                  <span>Đăng xuất</span>
                </button>

                <button
                  type="submit"
                  className="modal-btn is-primary"
                  disabled={isBusy}
                >
                  {isBusy ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
