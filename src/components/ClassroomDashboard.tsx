import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Volume2,
} from 'lucide-react';
import type { DashboardRoomItem, LiveRole } from '../types';
import {
  bulkDeleteAdminRooms,
  clearSavedAdminPassword,
  deleteAdminRoom,
  deleteLiveRoom,
  fetchAdminDashboardRooms,
  fetchAdminStatus,
  fetchMyDashboardRooms,
  getSavedAdminPassword,
  getTeacherTokenForRoom,
  removeTeacherTokenForRoom,
  requestAdminRoomTeacherAccess,
  saveAdminPassword,
  setAdminPassword,
  verifyAdminPassword,
} from '../utils/liveClient';
import { ConfirmModal } from './ConfirmModal';

interface ClassroomDashboardProps {
  currentRoomCode: string | null;
  currentRole: LiveRole | null;
  onBackToWorkspace: () => void;
  onOpenCreateRoom: () => void;
  onEnterRoomAsTeacher: (params: {
    code: string;
    teacherName: string;
    teacherToken: string;
  }) => void;
  onCurrentRoomDeleted: (code: string) => void;
}

function formatRelativeRemaining(expiresAt: number, now: number): string {
  const diffMs = Math.max(0, expiresAt - now);
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours >= 1) {
    return `${hours}h ${mins}p`;
  }
  return `${Math.max(1, mins)} phút`;
}

function formatTimeShort(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const ClassroomDashboard: React.FC<ClassroomDashboardProps> = ({
  currentRoomCode,
  currentRole,
  onBackToWorkspace,
  onOpenCreateRoom,
  onEnterRoomAsTeacher,
  onCurrentRoomDeleted,
}) => {
  const [scopeTab, setScopeTab] = useState<'my' | 'admin'>('my');
  const [myRooms, setMyRooms] = useState<DashboardRoomItem[]>([]);
  const [adminRooms, setAdminRooms] = useState<DashboardRoomItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [serverNow, setServerNow] = useState<number>(() => Date.now());

  // Admin auth state
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [adminPassword, setAdminPasswordState] = useState<string | null>(() =>
    getSavedAdminPassword()
  );
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [currentPwdForChange, setCurrentPwdForChange] = useState<string>('');
  const [showChangePassword, setShowChangePassword] = useState<boolean>(false);
  const [isAuthBusy, setIsAuthBusy] = useState<boolean>(false);

  // Filters & actions
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'idle'>(
    'all'
  );
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [enteringCode, setEnteringCode] = useState<string | null>(null);
  const [roomPendingDelete, setRoomPendingDelete] =
    useState<DashboardRoomItem | null>(null);
  const [confirmCleanupIdle, setConfirmCleanupIdle] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setNoticeMessage(msg);
    window.setTimeout(() => {
      setNoticeMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const loadMyRooms = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const data = await fetchMyDashboardRooms();
      setMyRooms(data.rooms);
      setServerNow(data.serverTime || Date.now());
      setLastUpdatedAt(Date.now());
      if (!silent) setErrorMessage(null);
    } catch (err) {
      if (!silent) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách lớp học của bạn.'
        );
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  const loadAdminRooms = useCallback(
    async (pwd: string, silent = false) => {
      if (!silent) setIsLoading(true);
      try {
        const data = await fetchAdminDashboardRooms(pwd);
        setAdminRooms(data.rooms);
        setServerNow(data.serverTime || Date.now());
        setLastUpdatedAt(Date.now());
        if (!silent) setErrorMessage(null);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách lớp toàn hệ thống.';
        if (msg.includes('không hợp lệ') || msg.includes('401')) {
          clearSavedAdminPassword();
          setAdminPasswordState(null);
        }
        if (!silent) {
          setErrorMessage(msg);
        }
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    []
  );

  // Check admin configuration status when switching to Admin tab
  useEffect(() => {
    if (scopeTab !== 'admin') return;
    let cancelled = false;
    void (async () => {
      try {
        const status = await fetchAdminStatus();
        if (!cancelled) {
          setAdminConfigured(status.configured);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Không kiểm tra được trạng thái Admin.'
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scopeTab]);

  // Initial load + 5s live polling
  useEffect(() => {
    if (scopeTab === 'my') {
      void loadMyRooms(false);
      const timer = window.setInterval(() => {
        void loadMyRooms(true);
      }, 5000);
      return () => window.clearInterval(timer);
    }

    if (scopeTab === 'admin' && adminPassword) {
      void loadAdminRooms(adminPassword, false);
      const timer = window.setInterval(() => {
        void loadAdminRooms(adminPassword, true);
      }, 5000);
      return () => window.clearInterval(timer);
    }
    return undefined;
  }, [scopeTab, adminPassword, loadMyRooms, loadAdminRooms]);

  const handleManualRefresh = () => {
    setErrorMessage(null);
    if (scopeTab === 'my') {
      void loadMyRooms(false);
    } else if (adminPassword) {
      void loadAdminRooms(adminPassword, false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passwordInput.trim();
    if (!trimmed) return;
    setIsAuthBusy(true);
    setErrorMessage(null);
    try {
      await verifyAdminPassword(trimmed);
      saveAdminPassword(trimmed);
      setAdminPasswordState(trimmed);
      setPasswordInput('');
      showToast('Đã mở khóa chế độ Quản trị toàn hệ thống.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Mật khẩu Admin không đúng.'
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleAdminInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextPwd = newPasswordInput.trim();
    if (nextPwd.length < 4) {
      setErrorMessage('Mật khẩu Admin phải có ít nhất 4 ký tự.');
      return;
    }
    setIsAuthBusy(true);
    setErrorMessage(null);
    try {
      await setAdminPassword({ newPassword: nextPwd });
      saveAdminPassword(nextPwd);
      setAdminConfigured(true);
      setAdminPasswordState(nextPwd);
      setNewPasswordInput('');
      showToast('Đã thiết lập mật khẩu Admin thành công.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Không thể thiết lập mật khẩu Admin.'
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleAdminChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentPwd = currentPwdForChange.trim() || adminPassword || '';
    const nextPwd = newPasswordInput.trim();
    if (nextPwd.length < 4) {
      setErrorMessage('Mật khẩu mới phải có ít nhất 4 ký tự.');
      return;
    }
    setIsAuthBusy(true);
    setErrorMessage(null);
    try {
      await setAdminPassword({
        currentPassword: currentPwd,
        newPassword: nextPwd,
      });
      saveAdminPassword(nextPwd);
      setAdminPasswordState(nextPwd);
      setCurrentPwdForChange('');
      setNewPasswordInput('');
      setShowChangePassword(false);
      showToast('Đã cập nhật mật khẩu Admin mới.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể đổi mật khẩu Admin.'
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleAdminLogout = () => {
    clearSavedAdminPassword();
    setAdminPasswordState(null);
    setAdminRooms([]);
    setShowChangePassword(false);
    setErrorMessage(null);
  };

  const activeRoomsSource = scopeTab === 'my' ? myRooms : adminRooms;

  const summaryStats = useMemo(() => {
    let onlineStudents = 0;
    let totalStudents = 0;
    let submittedStudents = 0;
    let activeClassrooms = 0;
    let idleClassrooms = 0;

    for (const r of activeRoomsSource) {
      onlineStudents += r.onlineStudents;
      totalStudents += r.totalStudents;
      submittedStudents += r.submittedStudents;
      if (r.onlineStudents > 0 || r.teacherOnline) {
        activeClassrooms += 1;
      } else {
        idleClassrooms += 1;
      }
    }

    const submitRate =
      totalStudents > 0
        ? Math.round((submittedStudents / totalStudents) * 100)
        : 0;

    return {
      totalRooms: activeRoomsSource.length,
      onlineStudents,
      totalStudents,
      submittedStudents,
      submitRate,
      activeClassrooms,
      idleClassrooms,
    };
  }, [activeRoomsSource]);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeRoomsSource.filter((room) => {
      const isRoomActive = room.onlineStudents > 0 || room.teacherOnline;
      if (statusFilter === 'active' && !isRoomActive) return false;
      if (statusFilter === 'idle' && isRoomActive) return false;
      if (!q) return true;
      return (
        room.code.toLowerCase().includes(q) ||
        room.title.toLowerCase().includes(q) ||
        room.teacherName.toLowerCase().includes(q) ||
        room.students.some((s) => s.name.toLowerCase().includes(q))
      );
    });
  }, [activeRoomsSource, searchQuery, statusFilter]);

  const handleCopyInvite = async (code: string) => {
    const inviteUrl = `${window.location.origin}/?room=${code}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedCode(code);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleEnterRoom = async (room: DashboardRoomItem) => {
    if (currentRoomCode === room.code && currentRole === 'teacher') {
      onBackToWorkspace();
      return;
    }

    const localToken = getTeacherTokenForRoom(room.code);
    if (localToken) {
      onEnterRoomAsTeacher({
        code: room.code,
        teacherName: room.teacherName,
        teacherToken: localToken,
      });
      return;
    }

    if (scopeTab === 'admin' && adminPassword) {
      setEnteringCode(room.code);
      setErrorMessage(null);
      try {
        const issued = await requestAdminRoomTeacherAccess(
          room.code,
          adminPassword
        );
        onEnterRoomAsTeacher({
          code: issued.code,
          teacherName: room.teacherName,
          teacherToken: issued.teacherToken,
        });
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Không thể vào điều hành lớp học này.'
        );
      } finally {
        setEnteringCode(null);
      }
    }
  };

  const handleConfirmDeleteSingleRoom = async () => {
    if (!roomPendingDelete || isDeleting) return;
    const target = roomPendingDelete;
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      const localToken = getTeacherTokenForRoom(target.code);
      if (scopeTab === 'admin' && adminPassword) {
        await deleteAdminRoom(target.code, adminPassword);
      } else if (localToken) {
        await deleteLiveRoom(target.code, localToken);
      } else {
        throw new Error('Không tìm thấy quyền giáo viên để xóa lớp này.');
      }

      removeTeacherTokenForRoom(target.code);
      if (currentRoomCode === target.code) {
        onCurrentRoomDeleted(target.code);
      }
      setMyRooms((prev) => prev.filter((r) => r.code !== target.code));
      setAdminRooms((prev) => prev.filter((r) => r.code !== target.code));
      setRoomPendingDelete(null);
      showToast(`Đã đóng và xóa vĩnh viễn lớp ${target.code}.`);
    } catch (err) {
      setRoomPendingDelete(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể xóa lớp học lúc này.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmCleanupIdleRooms = async () => {
    if (isDeleting) return;
    const idleRooms = activeRoomsSource.filter(
      (r) => !r.teacherOnline && r.onlineStudents === 0
    );
    if (idleRooms.length === 0) {
      setConfirmCleanupIdle(false);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);
    try {
      const codes = idleRooms.map((r) => r.code);
      if (scopeTab === 'admin' && adminPassword) {
        await bulkDeleteAdminRooms(codes, adminPassword);
      } else {
        await Promise.allSettled(
          codes.map(async (code) => {
            const token = getTeacherTokenForRoom(code);
            if (token) {
              await deleteLiveRoom(code, token);
            }
          })
        );
      }

      const deletedSet = new Set(codes);
      for (const code of codes) {
        removeTeacherTokenForRoom(code);
        if (currentRoomCode === code) {
          onCurrentRoomDeleted(code);
        }
      }
      setMyRooms((prev) => prev.filter((r) => !deletedSet.has(r.code)));
      setAdminRooms((prev) => prev.filter((r) => !deletedSet.has(r.code)));
      setConfirmCleanupIdle(false);
      showToast(`Đã dọn sạch ${codes.length} lớp học trống.`);
    } catch (err) {
      setConfirmCleanupIdle(false);
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể dọn các lớp trống.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const showRoomDataView =
    scopeTab === 'my' || (scopeTab === 'admin' && Boolean(adminPassword));

  return (
    <main className="dashboard-main" data-testid="classroom-dashboard">
      <div className="dashboard-container">
        {/* Top Header */}
        <div className="dashboard-top-bar">
          <div className="dashboard-title-group">
            <div className="dashboard-title-badge">
              <LayoutDashboard size={20} />
              <h2>Dashboard Quản lý Lớp học Live</h2>
            </div>
            <p className="dashboard-subtitle">
              Theo dõi sĩ số học sinh đang online, tổng số học sinh tham gia và số
              bài đã nộp theo thời gian thực.
            </p>
          </div>

          <div className="dashboard-top-actions">
            <button
              type="button"
              className="dashboard-btn is-secondary"
              data-testid="btn-dashboard-back"
              onClick={onBackToWorkspace}
            >
              <ArrowLeft size={16} />
              <span>
                {currentRoomCode
                  ? `Quay lại lớp ${currentRoomCode}`
                  : 'Quay lại bảng dạy'}
              </span>
            </button>

            <button
              type="button"
              className="dashboard-btn is-secondary"
              data-testid="btn-dashboard-refresh"
              onClick={handleManualRefresh}
              disabled={isLoading || (scopeTab === 'admin' && !adminPassword)}
              title="Cập nhật số liệu ngay lập tức"
            >
              <RefreshCw size={15} className={isLoading ? 'spin-icon' : ''} />
              <span>
                {lastUpdatedAt
                  ? `Làm mới (${formatTimeShort(lastUpdatedAt)})`
                  : 'Làm mới'}
              </span>
            </button>

            <button
              type="button"
              className="dashboard-btn is-primary"
              data-testid="btn-dashboard-create-room"
              onClick={onOpenCreateRoom}
            >
              <Plus size={16} />
              <span>Tạo lớp Live mới</span>
            </button>
          </div>
        </div>

        {/* Scope Tabs: My Classrooms vs System Admin */}
        <div className="dashboard-scope-bar">
          <div className="dashboard-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={scopeTab === 'my'}
              className={`dashboard-tab-btn ${scopeTab === 'my' ? 'is-active' : ''}`}
              data-testid="tab-dashboard-my-rooms"
              onClick={() => {
                setErrorMessage(null);
                setScopeTab('my');
              }}
            >
              <Users size={16} />
              <span>Lớp của tôi (Trên máy này)</span>
              <span className="dashboard-tab-count">{myRooms.length}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={scopeTab === 'admin'}
              className={`dashboard-tab-btn ${
                scopeTab === 'admin' ? 'is-active' : ''
              }`}
              data-testid="tab-dashboard-admin"
              onClick={() => {
                setErrorMessage(null);
                setScopeTab('admin');
              }}
            >
              <ShieldCheck size={16} />
              <span>Toàn hệ thống (Admin)</span>
              {adminPassword && (
                <span className="dashboard-tab-count">{adminRooms.length}</span>
              )}
            </button>
          </div>

          {scopeTab === 'admin' && adminPassword && (
            <div className="dashboard-admin-session-actions">
              <button
                type="button"
                className="dashboard-link-btn"
                data-testid="btn-admin-toggle-change-pwd"
                onClick={() => setShowChangePassword((prev) => !prev)}
              >
                <KeyRound size={14} />
                <span>Đổi mật khẩu Admin</span>
              </button>
              <button
                type="button"
                className="dashboard-link-btn is-danger"
                data-testid="btn-admin-logout"
                onClick={handleAdminLogout}
              >
                <LogOut size={14} />
                <span>Khóa Admin</span>
              </button>
            </div>
          )}
        </div>

        {noticeMessage && (
          <div className="dashboard-alert is-success" role="status">
            <CheckCircle2 size={16} />
            <span>{noticeMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="dashboard-alert is-error" role="alert">
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Inline Change Admin Password Panel */}
        {scopeTab === 'admin' && adminPassword && showChangePassword && (
          <form
            className="dashboard-pwd-change-card"
            onSubmit={handleAdminChangePassword}
            data-testid="admin-change-password-form"
          >
            <div className="dashboard-pwd-fields">
              <label className="live-field">
                <span>Mật khẩu hiện tại</span>
                <input
                  type="password"
                  className="live-input"
                  value={currentPwdForChange}
                  onChange={(e) => setCurrentPwdForChange(e.target.value)}
                  placeholder="Nhập mật khẩu Admin hiện tại..."
                />
              </label>
              <label className="live-field">
                <span>Mật khẩu Admin mới (tối thiểu 4 ký tự)</span>
                <input
                  type="password"
                  className="live-input"
                  data-testid="input-admin-change-new-pwd"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="Nhập mật khẩu mới..."
                  required
                />
              </label>
            </div>
            <div className="dashboard-pwd-actions">
              <button
                type="button"
                className="dashboard-btn is-secondary"
                onClick={() => setShowChangePassword(false)}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="dashboard-btn is-primary"
                data-testid="btn-admin-save-new-pwd"
                disabled={isAuthBusy}
              >
                {isAuthBusy ? 'Đang lưu...' : 'Lưu mật khẩu mới'}
              </button>
            </div>
          </form>
        )}

        {/* Admin Lock Screen when not authenticated */}
        {scopeTab === 'admin' && !adminPassword && (
          <div className="dashboard-auth-card" data-testid="admin-auth-panel">
            <div className="dashboard-auth-icon">
              <Lock size={26} />
            </div>
            {adminConfigured === false ? (
              <>
                <h3>Thiết lập mật khẩu Quản trị (Lần đầu)</h3>
                <p>
                  Máy chủ chưa có mật khẩu Admin. Hãy đặt mật khẩu để bảo vệ chế độ
                  theo dõi và quản lý toàn bộ lớp học trên hệ thống.
                </p>
                <form
                  className="dashboard-auth-form"
                  onSubmit={handleAdminInitialSetup}
                >
                  <input
                    type="password"
                    className="live-input"
                    data-testid="input-admin-setup-password"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Đặt mật khẩu Admin (tối thiểu 4 ký tự)..."
                    autoFocus
                    required
                  />
                  <button
                    type="submit"
                    className="dashboard-btn is-primary"
                    data-testid="btn-admin-setup-submit"
                    disabled={isAuthBusy || newPasswordInput.trim().length < 4}
                  >
                    {isAuthBusy ? (
                      <Loader2 size={16} className="spin-icon" />
                    ) : (
                      <ShieldCheck size={16} />
                    )}
                    <span>Thiết lập &amp; Mở Dashboard Admin</span>
                  </button>
                </form>
              </>
            ) : (
              <>
                <h3>Chế độ Quản trị toàn hệ thống</h3>
                <p>
                  Nhập mật khẩu Admin để xem và điều hành toàn bộ các lớp học Live
                  đang tồn tại trên máy chủ từ bất kỳ thiết bị nào.
                </p>
                <form className="dashboard-auth-form" onSubmit={handleAdminLogin}>
                  <input
                    type="password"
                    className="live-input"
                    data-testid="input-admin-password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Nhập mật khẩu Admin..."
                    autoFocus
                    required
                  />
                  <button
                    type="submit"
                    className="dashboard-btn is-primary"
                    data-testid="btn-admin-login-submit"
                    disabled={isAuthBusy || !passwordInput.trim()}
                  >
                    {isAuthBusy ? (
                      <Loader2 size={16} className="spin-icon" />
                    ) : (
                      <KeyRound size={16} />
                    )}
                    <span>Mở khóa Admin</span>
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {/* Main KPI + Room Cards View */}
        {showRoomDataView && (
          <>
            {/* 4 Headline KPI Cards */}
            <div className="dashboard-kpi-grid" data-testid="dashboard-kpi-grid">
              <div className="dashboard-kpi-card">
                <div className="kpi-label">Lớp đang mở</div>
                <div className="kpi-value" data-testid="kpi-active-rooms">
                  {summaryStats.totalRooms}
                </div>
                <div className="kpi-sub">
                  {summaryStats.activeClassrooms} lớp đang có người online
                </div>
              </div>

              <div className="dashboard-kpi-card is-online">
                <div className="kpi-label">
                  <span className="kpi-live-dot" />
                  Học sinh đang Online
                </div>
                <div className="kpi-value" data-testid="kpi-online-students">
                  {summaryStats.onlineStudents}
                </div>
                <div className="kpi-sub">Kết nối trực tiếp lúc này</div>
              </div>

              <div className="dashboard-kpi-card">
                <div className="kpi-label">Tổng học sinh đã vào</div>
                <div className="kpi-value" data-testid="kpi-total-students">
                  {summaryStats.totalStudents}
                </div>
                <div className="kpi-sub">Tổng sĩ số đã tham gia các lớp</div>
              </div>

              <div className="dashboard-kpi-card is-submitted">
                <div className="kpi-label">Học sinh đã nộp bài</div>
                <div className="kpi-value" data-testid="kpi-submitted-students">
                  {summaryStats.submittedStudents}
                  <span className="kpi-value-denom">
                    {' '}
                    / {summaryStats.totalStudents}
                  </span>
                </div>
                <div className="kpi-sub">
                  Tỷ lệ hoàn thành: {summaryStats.submitRate}%
                </div>
              </div>
            </div>

            {/* Filter & Bulk Cleanup Bar */}
            {activeRoomsSource.length > 0 && (
              <div className="dashboard-filter-bar">
                <div className="dashboard-search-box">
                  <Search size={15} className="dashboard-search-icon" />
                  <input
                    type="text"
                    className="dashboard-search-input"
                    data-testid="input-dashboard-search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo mã lớp, tên buổi học, giáo viên hoặc học sinh..."
                  />
                </div>

                <div className="dashboard-filter-pills">
                  <button
                    type="button"
                    className={`dashboard-pill-btn ${
                      statusFilter === 'all' ? 'is-active' : ''
                    }`}
                    onClick={() => setStatusFilter('all')}
                  >
                    Tất cả ({summaryStats.totalRooms})
                  </button>
                  <button
                    type="button"
                    className={`dashboard-pill-btn ${
                      statusFilter === 'active' ? 'is-active' : ''
                    }`}
                    onClick={() => setStatusFilter('active')}
                  >
                    Đang online ({summaryStats.activeClassrooms})
                  </button>
                  <button
                    type="button"
                    className={`dashboard-pill-btn ${
                      statusFilter === 'idle' ? 'is-active' : ''
                    }`}
                    onClick={() => setStatusFilter('idle')}
                  >
                    Lớp trống ({summaryStats.idleClassrooms})
                  </button>

                  {summaryStats.idleClassrooms > 0 && (
                    <button
                      type="button"
                      className="dashboard-pill-btn is-danger"
                      data-testid="btn-cleanup-idle-rooms"
                      onClick={() => setConfirmCleanupIdle(true)}
                    >
                      <Trash2 size={13} />
                      <span>Dọn {summaryStats.idleClassrooms} lớp trống</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Room Cards List */}
            {isLoading && activeRoomsSource.length === 0 ? (
              <div className="dashboard-empty-card">
                <Loader2 size={26} className="spin-icon" />
                <p>Đang tải danh sách lớp học...</p>
              </div>
            ) : filteredRooms.length === 0 ? (
              <div
                className="dashboard-empty-card"
                data-testid="dashboard-empty-state"
              >
                <LayoutDashboard size={32} className="dashboard-empty-icon" />
                <h3>
                  {activeRoomsSource.length === 0
                    ? scopeTab === 'my'
                      ? 'Chưa có lớp học Live nào trên thiết bị này'
                      : 'Hiện không có lớp học Live nào trên máy chủ'
                    : 'Không tìm thấy lớp học phù hợp với bộ lọc'}
                </h3>
                <p>
                  {activeRoomsSource.length === 0
                    ? 'Khi bạn mở Lớp học Live, phòng học sẽ xuất hiện tại đây để theo dõi sĩ số online, tiến độ nộp bài và đóng lớp bất cứ lúc nào (các lớp không hoạt động cũng tự động dọn sau 24 giờ).'
                    : 'Hãy thử xóa từ khóa tìm kiếm hoặc chọn bộ lọc Tất cả.'}
                </p>
                {activeRoomsSource.length === 0 && (
                  <button
                    type="button"
                    className="dashboard-btn is-primary"
                    onClick={onOpenCreateRoom}
                  >
                    <Plus size={16} />
                    <span>Tạo lớp học Live ngay</span>
                  </button>
                )}
              </div>
            ) : (
              <div
                className="dashboard-room-list"
                data-testid="dashboard-room-list"
              >
                {filteredRooms.map((room) => {
                  const isLiveNow =
                    room.onlineStudents > 0 || room.teacherOnline;
                  const isCurrentHere = currentRoomCode === room.code;
                  const submitPercent =
                    room.totalStudents > 0
                      ? Math.round(
                          (room.submittedStudents / room.totalStudents) * 100
                        )
                      : 0;

                  return (
                    <article
                      key={room.code}
                      className={`dashboard-room-card ${
                        isCurrentHere ? 'is-current-room' : ''
                      }`}
                      data-testid={`dashboard-room-card-${room.code}`}
                    >
                      <div className="room-card-header">
                        <div className="room-card-identity">
                          <span className="room-code-pill">
                            Lớp <strong>{room.code}</strong>
                          </span>
                          <span
                            className={`room-activity-badge ${
                              isLiveNow ? 'is-live' : 'is-idle'
                            }`}
                          >
                            <span className="room-activity-dot" />
                            {isLiveNow ? 'Đang diễn ra' : 'Chưa có người online'}
                          </span>
                          {isCurrentHere && (
                            <span className="room-current-badge">
                              Đang mở trên tab này
                            </span>
                          )}
                        </div>

                        <div className="room-ttl-meta" title="Tự động dọn sau 24h không hoạt động">
                          <Clock size={13} />
                          <span>
                            Tự dọn sau{' '}
                            {formatRelativeRemaining(room.expiresAt, serverNow)}
                          </span>
                        </div>
                      </div>

                      <div className="room-card-title-row">
                        <div>
                          <h3 className="room-card-title">{room.title}</h3>
                          <div className="room-card-meta-tags">
                            <span>GV: {room.teacherName}</span>
                            <span>•</span>
                            <span>
                              {room.teacherOnline ? 'GV đang online' : 'GV tạm rời'}
                            </span>
                            <span>•</span>
                            <span>
                              {room.collaborationMode === 'shared'
                                ? 'Bảng chung (1-1)'
                                : 'Riêng từng HS'}
                            </span>
                            <span>•</span>
                            <span className="room-meta-inline">
                              <FileText size={13} />
                              {room.pagesCount} trang
                            </span>
                            {room.hasAudio && (
                              <>
                                <span>•</span>
                                <span className="room-meta-inline">
                                  <Volume2 size={13} />
                                  Audio
                                </span>
                              </>
                            )}
                            <span>•</span>
                            <span>Mở lúc {formatTimeShort(room.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      {/* 3 Student Metrics Boxes */}
                      <div className="room-metrics-grid">
                        <div
                          className={`room-metric-box ${
                            room.onlineStudents > 0 ? 'is-highlight-online' : ''
                          }`}
                        >
                          <div className="room-metric-label">
                            <UserCheck size={14} />
                            <span>HS đang Online</span>
                          </div>
                          <div
                            className="room-metric-value"
                            data-testid={`room-online-${room.code}`}
                          >
                            {room.onlineStudents}
                          </div>
                        </div>

                        <div className="room-metric-box">
                          <div className="room-metric-label">
                            <Users size={14} />
                            <span>Tổng HS đã vào</span>
                          </div>
                          <div
                            className="room-metric-value"
                            data-testid={`room-total-${room.code}`}
                          >
                            {room.totalStudents}
                          </div>
                        </div>

                        <div
                          className={`room-metric-box ${
                            room.submittedStudents > 0
                              ? 'is-highlight-submitted'
                              : ''
                          }`}
                        >
                          <div className="room-metric-label">
                            <CheckCircle2 size={14} />
                            <span>Đã nộp bài</span>
                          </div>
                          <div
                            className="room-metric-value"
                            data-testid={`room-submitted-${room.code}`}
                          >
                            {room.submittedStudents} / {room.totalStudents}
                          </div>
                          <div className="room-submit-progress">
                            <div
                              className="room-submit-progress-fill"
                              style={{ width: `${submitPercent}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Compact Student Roster Chips */}
                      {room.students.length > 0 && (
                        <div
                          className="room-students-strip"
                          data-testid={`room-students-${room.code}`}
                        >
                          {room.students.map((st) => (
                            <span
                              key={st.id}
                              className={`room-student-pill ${
                                st.online ? 'is-online' : 'is-offline'
                              }`}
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
                              {st.submittedAt !== null && (
                                <span className="roster-submitted-tag">
                                  Đã nộp
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Quick Management Actions */}
                      <div className="room-card-actions">
                        <button
                          type="button"
                          className="dashboard-btn is-primary"
                          data-testid={`btn-dashboard-enter-${room.code}`}
                          disabled={enteringCode === room.code}
                          onClick={() => void handleEnterRoom(room)}
                        >
                          {enteringCode === room.code ? (
                            <Loader2 size={15} className="spin-icon" />
                          ) : (
                            <LogIn size={15} />
                          )}
                          <span>
                            {isCurrentHere && currentRole === 'teacher'
                              ? 'Quay lại lớp này'
                              : 'Vào điều hành lớp'}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="dashboard-btn is-secondary"
                          data-testid={`btn-dashboard-copy-${room.code}`}
                          onClick={() => void handleCopyInvite(room.code)}
                        >
                          {copiedCode === room.code ? (
                            <Check size={15} />
                          ) : (
                            <Copy size={15} />
                          )}
                          <span>
                            {copiedCode === room.code
                              ? 'Đã chép link'
                              : 'Chép link mời HS'}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="dashboard-btn is-danger"
                          data-testid={`btn-dashboard-delete-${room.code}`}
                          onClick={() => setRoomPendingDelete(room)}
                        >
                          <Trash2 size={15} />
                          <span>Đóng &amp; xóa lớp</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Single Room Delete Confirmation */}
      <ConfirmModal
        isOpen={roomPendingDelete !== null}
        title={`Đóng & xóa lớp học ${roomPendingDelete?.code ?? ''}?`}
        description={`Lớp "${roomPendingDelete?.title ?? ''}" (${
          roomPendingDelete?.onlineStudents ?? 0
        } học sinh đang online) sẽ bị ngắt kết nối và toàn bộ dữ liệu trên máy chủ sẽ bị xóa ngay lập tức.`}
        confirmLabel={isDeleting ? 'Đang xóa...' : 'Đóng & xóa lớp'}
        cancelLabel="Hủy"
        onConfirm={() => {
          void handleConfirmDeleteSingleRoom();
        }}
        onCancel={() => {
          if (!isDeleting) setRoomPendingDelete(null);
        }}
      />

      {/* Bulk Idle Rooms Cleanup Confirmation */}
      <ConfirmModal
        isOpen={confirmCleanupIdle}
        title={`Dọn sạch ${summaryStats.idleClassrooms} lớp học trống?`}
        description="Tất cả các lớp hiện không có giáo viên và học sinh nào online trong danh sách này sẽ bị đóng và xóa khỏi máy chủ để giải phóng dung lượng."
        confirmLabel={isDeleting ? 'Đang dọn...' : 'Xóa các lớp trống'}
        cancelLabel="Hủy"
        onConfirm={() => {
          void handleConfirmCleanupIdleRooms();
        }}
        onCancel={() => {
          if (!isDeleting) setConfirmCleanupIdle(false);
        }}
      />
    </main>
  );
};
