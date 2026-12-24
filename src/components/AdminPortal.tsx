import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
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
  Map as MapIcon,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  AccountStatus,
  DashboardRoomItem,
  TeacherAccount,
} from '../types';
import { getAccountStatusMeta, normalizeUsername } from '../utils/authLogic';
import { KLASWELL_SITEMAP } from '../utils/routeLogic';
import {
  bulkDeleteAdminRooms,
  clearSavedAdminPassword,
  createAdminUser,
  deleteAdminRoom,
  deleteAdminUser,
  fetchAdminDashboardRooms,
  fetchAdminStatus,
  fetchAdminUsers,
  getLiveApiBaseUrl,
  getSavedAdminPassword,
  requestAdminRoomTeacherAccess,
  saveAdminPassword,
  setAdminInviteCode,
  setAdminPassword,
  updateAdminUser,
  verifyAdminPassword,
} from '../utils/liveClient';
import { ConfirmModal } from './ConfirmModal';

type AdminSection = 'overview' | 'users' | 'rooms' | 'settings';

interface AdminPortalProps {
  currentRoomCode: string | null;
  onNavigateWorkspace: () => void;
  onNavigateDashboard: () => void;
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
  if (hours >= 1) return `${hours}h ${mins}p`;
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

export const AdminPortal: React.FC<AdminPortalProps> = ({
  currentRoomCode,
  onNavigateWorkspace,
  onNavigateDashboard,
  onEnterRoomAsTeacher,
  onCurrentRoomDeleted,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [adminPassword, setAdminPasswordState] = useState<string | null>(() =>
    getSavedAdminPassword()
  );

  // Auth inputs
  const [passwordInput, setPasswordInput] = useState('');
  const [setupPasswordInput, setSetupPasswordInput] = useState('');
  const [currentPwdForChange, setCurrentPwdForChange] = useState('');
  const [newPwdForChange, setNewPwdForChange] = useState('');
  const [isAuthBusy, setIsAuthBusy] = useState(false);

  // Data
  const [rooms, setRooms] = useState<DashboardRoomItem[]>([]);
  const [users, setUsers] = useState<TeacherAccount[]>([]);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [savedInviteCode, setSavedInviteCode] = useState<string | null>(null);
  const [copiedInviteCode, setCopiedInviteCode] = useState(false);
  const [serverNow, setServerNow] = useState<number>(() => Date.now());
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  // Users filters & forms
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<
    'all' | AccountStatus
  >('all');
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [userPendingDelete, setUserPendingDelete] =
    useState<TeacherAccount | null>(null);
  const [isUserBusy, setIsUserBusy] = useState(false);

  // Rooms filters & actions
  const [roomSearch, setRoomSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState<'all' | 'active' | 'idle'>(
    'all'
  );
  const [copiedRoomCode, setCopiedRoomCode] = useState<string | null>(null);
  const [enteringRoomCode, setEnteringRoomCode] = useState<string | null>(null);
  const [roomPendingDelete, setRoomPendingDelete] =
    useState<DashboardRoomItem | null>(null);
  const [confirmCleanupIdle, setConfirmCleanupIdle] = useState(false);
  const [isDeletingRoom, setIsDeletingRoom] = useState(false);

  const showToast = useCallback((msg: string) => {
    setNoticeMessage(msg);
    window.setTimeout(() => {
      setNoticeMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const status = await fetchAdminStatus();
        if (!cancelled) setAdminConfigured(status.configured);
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
  }, []);

  const loadAllAdminData = useCallback(
    async (pwd: string, silent = false) => {
      if (!silent) setIsLoading(true);
      try {
        const [roomsRes, usersRes] = await Promise.all([
          fetchAdminDashboardRooms(pwd),
          fetchAdminUsers(pwd),
        ]);
        setRooms(roomsRes.rooms);
        setServerNow(roomsRes.serverTime || Date.now());
        setUsers(usersRes.users);
        setSavedInviteCode(usersRes.inviteCode);
        if (!silent) {
          setInviteCodeInput(usersRes.inviteCode ?? '');
          setErrorMessage(null);
        }
        setLastUpdatedAt(Date.now());
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể tải dữ liệu Quản trị.';
        if (msg.includes('không hợp lệ') || msg.includes('401')) {
          clearSavedAdminPassword();
          setAdminPasswordState(null);
        }
        if (!silent) setErrorMessage(msg);
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!adminPassword) return;
    void loadAllAdminData(adminPassword, false);
    const timer = window.setInterval(() => {
      void loadAllAdminData(adminPassword, true);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [adminPassword, loadAllAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwd = passwordInput.trim();
    if (!pwd) return;
    setIsAuthBusy(true);
    setErrorMessage(null);
    try {
      await verifyAdminPassword(pwd);
      saveAdminPassword(pwd);
      setAdminPasswordState(pwd);
      setPasswordInput('');
      showToast('Đã đăng nhập Cổng Quản trị Klaswell.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Mật khẩu Admin không đúng.'
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwd = setupPasswordInput.trim();
    if (pwd.length < 4) {
      setErrorMessage('Mật khẩu Admin phải có ít nhất 4 ký tự.');
      return;
    }
    setIsAuthBusy(true);
    setErrorMessage(null);
    try {
      await setAdminPassword({ newPassword: pwd });
      saveAdminPassword(pwd);
      setAdminConfigured(true);
      setAdminPasswordState(pwd);
      setSetupPasswordInput('');
      showToast('Đã thiết lập mật khẩu Admin lần đầu thành công.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể thiết lập mật khẩu.'
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentPwd = currentPwdForChange.trim() || adminPassword || '';
    const nextPwd = newPwdForChange.trim();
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
      setNewPwdForChange('');
      showToast('Đã cập nhật mật khẩu Admin mới.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể đổi mật khẩu Admin.'
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleLogout = () => {
    clearSavedAdminPassword();
    setAdminPasswordState(null);
    setRooms([]);
    setUsers([]);
    setErrorMessage(null);
  };

  // Computed KPIs
  const pendingUsers = useMemo(
    () => users.filter((u) => u.status === 'pending'),
    [users]
  );
  const activeUsersCount = useMemo(
    () => users.filter((u) => u.status === 'active').length,
    [users]
  );
  const roomStats = useMemo(() => {
    let onlineStudents = 0;
    let activeRooms = 0;
    let idleRooms = 0;
    for (const r of rooms) {
      onlineStudents += r.onlineStudents;
      if (r.onlineStudents > 0 || r.teacherOnline) activeRooms += 1;
      else idleRooms += 1;
    }
    return { onlineStudents, activeRooms, idleRooms };
  }, [rooms]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userStatusFilter !== 'all' && u.status !== userStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userStatusFilter]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      const isLive = r.onlineStudents > 0 || r.teacherOnline;
      if (roomFilter === 'active' && !isLive) return false;
      if (roomFilter === 'idle' && isLive) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.teacherName.toLowerCase().includes(q) ||
        r.students.some((s) => s.name.toLowerCase().includes(q))
      );
    });
  }, [rooms, roomSearch, roomFilter]);

  // User actions
  const handleSaveInviteCode = async (nextCode: string | null) => {
    if (!adminPassword || isUserBusy) return;
    setIsUserBusy(true);
    setErrorMessage(null);
    try {
      const res = await setAdminInviteCode(adminPassword, nextCode);
      setSavedInviteCode(res.inviteCode);
      setInviteCodeInput(res.inviteCode ?? '');
      showToast(
        res.inviteCode
          ? `Đã lưu Mã mời: ${res.inviteCode}`
          : 'Đã xóa Mã mời (chỉ Admin duyệt thủ công).'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể cập nhật Mã mời.'
      );
    } finally {
      setIsUserBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword || isUserBusy) return;
    setIsUserBusy(true);
    setErrorMessage(null);
    try {
      const created = await createAdminUser(adminPassword, {
        username: normalizeUsername(newUsername),
        displayName:
          newDisplayName.trim() || normalizeUsername(newUsername),
        password: newUserPassword,
        status: 'active',
      });
      setUsers((prev) => [created, ...prev]);
      setNewUsername('');
      setNewDisplayName('');
      setNewUserPassword('');
      showToast(`Đã tạo tài khoản @${created.username}.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể tạo tài khoản.'
      );
    } finally {
      setIsUserBusy(false);
    }
  };

  const handleChangeUserStatus = async (
    user: TeacherAccount,
    status: AccountStatus
  ) => {
    if (!adminPassword || isUserBusy) return;
    setIsUserBusy(true);
    setErrorMessage(null);
    try {
      const updated = await updateAdminUser(adminPassword, user.id, { status });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(
        status === 'active'
          ? `Đã kích hoạt tài khoản @${updated.username}.`
          : `Đã khóa tài khoản @${updated.username}.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.'
      );
    } finally {
      setIsUserBusy(false);
    }
  };

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword || !resettingUserId || isUserBusy) return;
    setIsUserBusy(true);
    setErrorMessage(null);
    try {
      const updated = await updateAdminUser(adminPassword, resettingUserId, {
        newPassword: resetPasswordInput,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setResettingUserId(null);
      setResetPasswordInput('');
      showToast(`Đã đặt lại mật khẩu mới cho @${updated.username}.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.'
      );
    } finally {
      setIsUserBusy(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!adminPassword || !userPendingDelete || isUserBusy) return;
    setIsUserBusy(true);
    setErrorMessage(null);
    try {
      await deleteAdminUser(adminPassword, userPendingDelete.id);
      setUsers((prev) => prev.filter((u) => u.id !== userPendingDelete.id));
      showToast(`Đã xóa tài khoản @${userPendingDelete.username}.`);
      setUserPendingDelete(null);
    } catch (err) {
      setUserPendingDelete(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể xóa tài khoản.'
      );
    } finally {
      setIsUserBusy(false);
    }
  };

  // Room actions
  const handleEnterRoom = async (room: DashboardRoomItem) => {
    if (!adminPassword) return;
    setEnteringRoomCode(room.code);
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
        err instanceof Error ? err.message : 'Không thể vào lớp học này.'
      );
    } finally {
      setEnteringRoomCode(null);
    }
  };

  const handleConfirmDeleteRoom = async () => {
    if (!adminPassword || !roomPendingDelete || isDeletingRoom) return;
    const target = roomPendingDelete;
    setIsDeletingRoom(true);
    setErrorMessage(null);
    try {
      await deleteAdminRoom(target.code, adminPassword);
      if (currentRoomCode === target.code) {
        onCurrentRoomDeleted(target.code);
      }
      setRooms((prev) => prev.filter((r) => r.code !== target.code));
      setRoomPendingDelete(null);
      showToast(`Đã đóng & xóa lớp ${target.code}.`);
    } catch (err) {
      setRoomPendingDelete(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể xóa lớp học.'
      );
    } finally {
      setIsDeletingRoom(false);
    }
  };

  const handleConfirmCleanupIdle = async () => {
    if (!adminPassword || isDeletingRoom) return;
    const idleCodes = rooms
      .filter((r) => !r.teacherOnline && r.onlineStudents === 0)
      .map((r) => r.code);
    if (idleCodes.length === 0) {
      setConfirmCleanupIdle(false);
      return;
    }
    setIsDeletingRoom(true);
    setErrorMessage(null);
    try {
      await bulkDeleteAdminRooms(idleCodes, adminPassword);
      const deletedSet = new Set(idleCodes);
      if (currentRoomCode && deletedSet.has(currentRoomCode)) {
        onCurrentRoomDeleted(currentRoomCode);
      }
      setRooms((prev) => prev.filter((r) => !deletedSet.has(r.code)));
      setConfirmCleanupIdle(false);
      showToast(`Đã dọn ${idleCodes.length} lớp học trống.`);
    } catch (err) {
      setConfirmCleanupIdle(false);
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể dọn các lớp trống.'
      );
    } finally {
      setIsDeletingRoom(false);
    }
  };

  return (
    <div className="admin-portal-shell" data-testid="admin-portal">
      {/* Dedicated Clean Admin Header */}
      <header className="admin-portal-header">
        <div className="admin-portal-brand">
          <div className="admin-portal-logo">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1>Klaswell Admin</h1>
            <span>Cổng quản trị hệ thống (/admin)</span>
          </div>
        </div>

        <div className="admin-portal-header-actions">
          <button
            type="button"
            className="dashboard-btn is-secondary"
            data-testid="btn-admin-to-workspace"
            onClick={onNavigateWorkspace}
          >
            <BookOpen size={15} />
            <span>Bảng dạy (/)</span>
          </button>

          <button
            type="button"
            className="dashboard-btn is-secondary"
            data-testid="btn-admin-to-dashboard"
            onClick={onNavigateDashboard}
          >
            <LayoutDashboard size={15} />
            <span>Dashboard GV</span>
          </button>

          {adminPassword && (
            <>
              <button
                type="button"
                className="dashboard-btn is-secondary"
                data-testid="btn-admin-refresh"
                disabled={isLoading}
                onClick={() => void loadAllAdminData(adminPassword, false)}
              >
                <RefreshCw
                  size={15}
                  className={isLoading ? 'spin-icon' : ''}
                />
                <span>
                  {lastUpdatedAt
                    ? `Làm mới (${formatTimeShort(lastUpdatedAt)})`
                    : 'Làm mới'}
                </span>
              </button>

              <button
                type="button"
                className="dashboard-btn is-danger"
                data-testid="btn-admin-lock"
                onClick={handleLogout}
              >
                <LogOut size={15} />
                <span>Khóa Admin</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="admin-portal-main">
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

        {!adminPassword ? (
          <div className="admin-portal-auth-wrap">
            <div className="dashboard-auth-card" data-testid="admin-auth-panel">
              <div className="dashboard-auth-icon">
                <Lock size={26} />
              </div>

              {adminConfigured === false ? (
                <>
                  <h2>Thiết lập mật khẩu Admin (Lần đầu)</h2>
                  <p>
                    Máy chủ chưa đặt mật khẩu Quản trị. Hãy đặt mật khẩu (tối
                    thiểu 4 ký tự) để mở trang quản trị tài khoản giáo viên và
                    các lớp học Live.
                  </p>
                  <form
                    className="dashboard-auth-form"
                    onSubmit={handleInitialSetup}
                  >
                    <input
                      type="password"
                      className="live-input"
                      data-testid="input-admin-setup-password"
                      value={setupPasswordInput}
                      onChange={(e) => setSetupPasswordInput(e.target.value)}
                      placeholder="Đặt mật khẩu Admin (tối thiểu 4 ký tự)..."
                      autoFocus
                      required
                    />
                    <button
                      type="submit"
                      className="dashboard-btn is-primary"
                      data-testid="btn-admin-setup-submit"
                      disabled={isAuthBusy || setupPasswordInput.trim().length < 4}
                    >
                      {isAuthBusy ? (
                        <Loader2 size={16} className="spin-icon" />
                      ) : (
                        <ShieldCheck size={16} />
                      )}
                      <span>Thiết lập &amp; Vào Admin</span>
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <h2>Đăng nhập Quản trị viên</h2>
                  <p>
                    Nhập mật khẩu Admin để duyệt giáo viên mới, quản lý mã mời
                    và theo dõi toàn bộ các lớp học Live trên hệ thống.
                  </p>
                  <form className="dashboard-auth-form" onSubmit={handleLogin}>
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
                      <span>Mở Cổng Admin</span>
                    </button>
                  </form>
                </>
              )}

              <button
                type="button"
                className="live-link-btn"
                onClick={onNavigateWorkspace}
              >
                <ArrowLeft size={13} />
                <span>Quay lại Bảng dạy học</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="admin-portal-layout">
            {/* Left Sidebar Navigation */}
            <aside className="admin-portal-sidebar" aria-label="Menu Quản trị">
              <button
                type="button"
                className={`admin-nav-item ${
                  section === 'overview' ? 'is-active' : ''
                }`}
                data-testid="admin-nav-overview"
                onClick={() => setSection('overview')}
              >
                <LayoutDashboard size={17} />
                <span>Tổng quan</span>
              </button>

              <button
                type="button"
                className={`admin-nav-item ${
                  section === 'users' ? 'is-active' : ''
                }`}
                data-testid="admin-nav-users"
                onClick={() => setSection('users')}
              >
                <UserCheck size={17} />
                <span>Giáo viên</span>
                {pendingUsers.length > 0 && (
                  <span className="admin-nav-badge is-warning">
                    {pendingUsers.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                className={`admin-nav-item ${
                  section === 'rooms' ? 'is-active' : ''
                }`}
                data-testid="admin-nav-rooms"
                onClick={() => setSection('rooms')}
              >
                <Users size={17} />
                <span>Lớp học Live</span>
                <span className="admin-nav-badge">{rooms.length}</span>
              </button>

              <button
                type="button"
                className={`admin-nav-item ${
                  section === 'settings' ? 'is-active' : ''
                }`}
                data-testid="admin-nav-settings"
                onClick={() => setSection('settings')}
              >
                <Settings size={17} />
                <span>Bảo mật &amp; Sitemap</span>
              </button>
            </aside>

            {/* Right Section Content */}
            <section className="admin-portal-content">
              {section === 'overview' && (
                <div className="admin-section-stack">
                  <div className="admin-section-head">
                    <h2>Tổng quan hệ thống</h2>
                    <p>
                      Số liệu nhanh về giáo viên và các phòng học Live đang hoạt
                      động.
                    </p>
                  </div>

                  <div className="dashboard-kpi-grid">
                    <div className="dashboard-kpi-card">
                      <div className="kpi-label">Giáo viên đang hoạt động</div>
                      <div className="kpi-value">{activeUsersCount}</div>
                      <div className="kpi-sub">
                        Tổng {users.length} tài khoản đã đăng ký
                      </div>
                    </div>

                    <div
                      className={`dashboard-kpi-card ${
                        pendingUsers.length > 0 ? 'is-submitted' : ''
                      }`}
                    >
                      <div className="kpi-label">Chờ Admin duyệt</div>
                      <div className="kpi-value">{pendingUsers.length}</div>
                      <div className="kpi-sub">
                        {pendingUsers.length > 0
                          ? 'Cần duyệt để tạo lớp Live'
                          : 'Không có yêu cầu chờ'}
                      </div>
                    </div>

                    <div className="dashboard-kpi-card">
                      <div className="kpi-label">Lớp Live đang mở</div>
                      <div className="kpi-value">{rooms.length}</div>
                      <div className="kpi-sub">
                        {roomStats.activeRooms} lớp đang dạy •{' '}
                        {roomStats.idleRooms} lớp trống
                      </div>
                    </div>

                    <div className="dashboard-kpi-card is-online">
                      <div className="kpi-label">
                        <span className="kpi-live-dot" />
                        Học sinh đang Online
                      </div>
                      <div className="kpi-value">{roomStats.onlineStudents}</div>
                      <div className="kpi-sub">Trên toàn bộ các lớp Live</div>
                    </div>
                  </div>

                  {/* Quick Pending Approval Queue */}
                  {pendingUsers.length > 0 && (
                    <div className="admin-users-card">
                      <div className="admin-users-list-header">
                        <h3>
                          Giáo viên mới đang chờ duyệt ({pendingUsers.length})
                        </h3>
                        <button
                          type="button"
                          className="dashboard-btn is-secondary"
                          onClick={() => setSection('users')}
                        >
                          Xem tất cả tài khoản
                        </button>
                      </div>
                      <div className="admin-users-list">
                        {pendingUsers.map((u) => (
                          <div
                            key={u.id}
                            className="admin-user-row is-pending"
                          >
                            <div className="admin-user-info">
                              <div className="admin-user-title-line">
                                <strong>{u.displayName}</strong>
                                <span className="admin-user-username">
                                  @{u.username}
                                </span>
                                <span className="auth-status-badge is-warning">
                                  Chờ duyệt
                                </span>
                              </div>
                            </div>
                            <div className="admin-user-actions">
                              <button
                                type="button"
                                className="dashboard-btn is-primary"
                                disabled={isUserBusy}
                                onClick={() =>
                                  void handleChangeUserStatus(u, 'active')
                                }
                              >
                                <Check size={14} />
                                <span>Duyệt ngay</span>
                              </button>
                              <button
                                type="button"
                                className="dashboard-btn is-danger"
                                disabled={isUserBusy}
                                onClick={() => setUserPendingDelete(u)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Invite Code Box */}
                  <div className="admin-users-card">
                    <div className="admin-users-card-head">
                      <h3>Mã mời đăng ký nhanh hiện tại</h3>
                      <p>
                        {savedInviteCode
                          ? `Giáo viên nhập mã "${savedInviteCode}" khi đăng ký sẽ được kích hoạt ngay.`
                          : 'Chưa đặt Mã mời — mọi giáo viên tự đăng ký sẽ cần Admin bấm duyệt.'}
                      </p>
                    </div>
                    <div className="admin-invite-form">
                      <input
                        type="text"
                        className="live-input"
                        value={inviteCodeInput}
                        onChange={(e) => setInviteCodeInput(e.target.value)}
                        placeholder="VD: KLASWELL2026"
                        maxLength={40}
                      />
                      <button
                        type="button"
                        className="dashboard-btn is-primary"
                        disabled={isUserBusy}
                        onClick={() =>
                          void handleSaveInviteCode(
                            inviteCodeInput.trim() || null
                          )
                        }
                      >
                        Lưu mã mời
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {section === 'users' && (
                <div className="admin-section-stack">
                  <div className="admin-section-head">
                    <h2>Quản lý Tài khoản Giáo viên</h2>
                    <p>
                      Duyệt tài khoản mới, cấp tài khoản trực tiếp, khóa hoặc
                      đặt lại mật khẩu khi giáo viên quên.
                    </p>
                  </div>

                  {/* Invite Code */}
                  <div className="admin-users-card">
                    <div className="admin-users-card-head">
                      <h3>Mã mời kích hoạt nhanh (Invite Code)</h3>
                      <p>
                        Giáo viên tự đăng ký không có mã mời sẽ ở trạng thái{' '}
                        <strong>Chờ Admin duyệt</strong>.
                      </p>
                    </div>
                    <form
                      className="admin-invite-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveInviteCode(
                          inviteCodeInput.trim() || null
                        );
                      }}
                    >
                      <input
                        type="text"
                        className="live-input"
                        data-testid="input-admin-invite-code"
                        value={inviteCodeInput}
                        onChange={(e) => setInviteCodeInput(e.target.value)}
                        placeholder="VD: KLASWELL2026 (bỏ trống nếu duyệt tay)"
                        maxLength={40}
                      />
                      <button
                        type="submit"
                        className="dashboard-btn is-primary"
                        data-testid="btn-save-invite-code"
                        disabled={isUserBusy}
                      >
                        Lưu mã mời
                      </button>
                      {savedInviteCode && (
                        <>
                          <button
                            type="button"
                            className="dashboard-btn is-secondary"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(
                                  savedInviteCode
                                );
                                setCopiedInviteCode(true);
                                window.setTimeout(
                                  () => setCopiedInviteCode(false),
                                  1800
                                );
                              } catch {
                                // Ignore
                              }
                            }}
                          >
                            {copiedInviteCode ? (
                              <Check size={14} />
                            ) : (
                              <Copy size={14} />
                            )}
                            <span>
                              {copiedInviteCode ? 'Đã chép' : 'Chép mã'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="dashboard-btn is-danger"
                            disabled={isUserBusy}
                            onClick={() => void handleSaveInviteCode(null)}
                          >
                            Xóa mã
                          </button>
                        </>
                      )}
                    </form>
                  </div>

                  {/* Quick Create Teacher */}
                  <div className="admin-users-card">
                    <div className="admin-users-card-head">
                      <h3>Tạo nhanh tài khoản Giáo viên</h3>
                    </div>
                    <form
                      className="admin-create-user-form"
                      onSubmit={handleCreateUser}
                      data-testid="admin-create-user-form"
                    >
                      <input
                        type="text"
                        className="live-input"
                        data-testid="input-admin-new-username"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="Tên đăng nhập (vd: co_lan)"
                        required
                      />
                      <input
                        type="text"
                        className="live-input"
                        data-testid="input-admin-new-displayname"
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        placeholder="Tên hiển thị (vd: Cô Lan)"
                      />
                      <input
                        type="text"
                        className="live-input"
                        data-testid="input-admin-new-password"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        placeholder="Mật khẩu (>= 6 ký tự)"
                        required
                      />
                      <button
                        type="submit"
                        className="dashboard-btn is-primary"
                        data-testid="btn-admin-create-user"
                        disabled={isUserBusy}
                      >
                        <UserPlus size={15} />
                        <span>Tạo tài khoản</span>
                      </button>
                    </form>
                  </div>

                  {/* Users List */}
                  <div className="admin-users-card">
                    <div className="admin-users-list-header">
                      <h3>Danh sách Giáo viên ({filteredUsers.length})</h3>
                      <div className="dashboard-filter-pills">
                        <button
                          type="button"
                          className={`dashboard-pill-btn ${
                            userStatusFilter === 'all' ? 'is-active' : ''
                          }`}
                          onClick={() => setUserStatusFilter('all')}
                        >
                          Tất cả ({users.length})
                        </button>
                        <button
                          type="button"
                          className={`dashboard-pill-btn ${
                            userStatusFilter === 'pending' ? 'is-active' : ''
                          }`}
                          onClick={() => setUserStatusFilter('pending')}
                        >
                          Chờ duyệt ({pendingUsers.length})
                        </button>
                        <button
                          type="button"
                          className={`dashboard-pill-btn ${
                            userStatusFilter === 'active' ? 'is-active' : ''
                          }`}
                          onClick={() => setUserStatusFilter('active')}
                        >
                          Hoạt động ({activeUsersCount})
                        </button>
                      </div>
                    </div>

                    <div className="dashboard-search-box">
                      <Search size={15} className="dashboard-search-icon" />
                      <input
                        type="text"
                        className="dashboard-search-input"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Tìm theo tên đăng nhập hoặc tên hiển thị..."
                      />
                    </div>

                    {filteredUsers.length === 0 ? (
                      <p className="admin-users-empty">
                        Không có tài khoản giáo viên nào phù hợp.
                      </p>
                    ) : (
                      <div className="admin-users-list">
                        {filteredUsers.map((user) => {
                          const meta = getAccountStatusMeta(user.status);
                          const isResetting = resettingUserId === user.id;
                          return (
                            <div
                              key={user.id}
                              className={`admin-user-row is-${user.status}`}
                              data-testid={`admin-user-row-${user.username}`}
                            >
                              <div className="admin-user-info">
                                <div className="admin-user-title-line">
                                  <strong>{user.displayName}</strong>
                                  <span className="admin-user-username">
                                    @{user.username}
                                  </span>
                                  <span
                                    className={`auth-status-badge is-${meta.tone}`}
                                  >
                                    {meta.label}
                                  </span>
                                </div>
                                <div className="admin-user-meta-line">
                                  <span>
                                    Tạo:{' '}
                                    {new Date(
                                      user.createdAt
                                    ).toLocaleDateString('vi-VN')}
                                  </span>
                                  {user.lastLoginAt && (
                                    <>
                                      <span>•</span>
                                      <span>
                                        Đăng nhập gần nhất:{' '}
                                        {new Date(
                                          user.lastLoginAt
                                        ).toLocaleString('vi-VN')}
                                      </span>
                                    </>
                                  )}
                                </div>

                                {isResetting && (
                                  <form
                                    className="admin-reset-pwd-inline"
                                    onSubmit={handleResetUserPassword}
                                  >
                                    <input
                                      type="text"
                                      className="live-input"
                                      value={resetPasswordInput}
                                      onChange={(e) =>
                                        setResetPasswordInput(e.target.value)
                                      }
                                      placeholder="Mật khẩu mới (>= 6 ký tự)..."
                                      autoFocus
                                      required
                                    />
                                    <button
                                      type="submit"
                                      className="dashboard-btn is-primary"
                                      disabled={isUserBusy}
                                    >
                                      Lưu
                                    </button>
                                    <button
                                      type="button"
                                      className="dashboard-btn is-secondary"
                                      onClick={() => {
                                        setResettingUserId(null);
                                        setResetPasswordInput('');
                                      }}
                                    >
                                      Hủy
                                    </button>
                                  </form>
                                )}
                              </div>

                              <div className="admin-user-actions">
                                {user.status !== 'active' && (
                                  <button
                                    type="button"
                                    className="dashboard-btn is-primary"
                                    disabled={isUserBusy}
                                    onClick={() =>
                                      void handleChangeUserStatus(
                                        user,
                                        'active'
                                      )
                                    }
                                  >
                                    <Check size={14} />
                                    <span>
                                      {user.status === 'pending'
                                        ? 'Duyệt'
                                        : 'Mở khóa'}
                                    </span>
                                  </button>
                                )}

                                {user.status === 'active' && (
                                  <button
                                    type="button"
                                    className="dashboard-btn is-secondary"
                                    disabled={isUserBusy}
                                    onClick={() =>
                                      void handleChangeUserStatus(
                                        user,
                                        'disabled'
                                      )
                                    }
                                  >
                                    <Lock size={14} />
                                    <span>Khóa</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  className="dashboard-btn is-secondary"
                                  disabled={isUserBusy}
                                  onClick={() => {
                                    setResettingUserId(user.id);
                                    setResetPasswordInput('');
                                  }}
                                >
                                  <KeyRound size={14} />
                                  <span>Đặt lại MK</span>
                                </button>

                                <button
                                  type="button"
                                  className="dashboard-btn is-danger"
                                  disabled={isUserBusy}
                                  onClick={() => setUserPendingDelete(user)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {section === 'rooms' && (
                <div className="admin-section-stack">
                  <div className="admin-section-head">
                    <h2>Toàn bộ Lớp học Live ({rooms.length})</h2>
                    <p>
                      Giám sát các phòng đang mở trên máy chủ, dọn lớp trống
                      hoặc vào điều hành trực tiếp.
                    </p>
                  </div>

                  {rooms.length > 0 && (
                    <div className="dashboard-filter-bar">
                      <div className="dashboard-search-box">
                        <Search size={15} className="dashboard-search-icon" />
                        <input
                          type="text"
                          className="dashboard-search-input"
                          value={roomSearch}
                          onChange={(e) => setRoomSearch(e.target.value)}
                          placeholder="Tìm theo mã lớp, tên buổi học, GV hoặc HS..."
                        />
                      </div>

                      <div className="dashboard-filter-pills">
                        <button
                          type="button"
                          className={`dashboard-pill-btn ${
                            roomFilter === 'all' ? 'is-active' : ''
                          }`}
                          onClick={() => setRoomFilter('all')}
                        >
                          Tất cả ({rooms.length})
                        </button>
                        <button
                          type="button"
                          className={`dashboard-pill-btn ${
                            roomFilter === 'active' ? 'is-active' : ''
                          }`}
                          onClick={() => setRoomFilter('active')}
                        >
                          Đang online ({roomStats.activeRooms})
                        </button>
                        <button
                          type="button"
                          className={`dashboard-pill-btn ${
                            roomFilter === 'idle' ? 'is-active' : ''
                          }`}
                          onClick={() => setRoomFilter('idle')}
                        >
                          Lớp trống ({roomStats.idleRooms})
                        </button>
                        {roomStats.idleRooms > 0 && (
                          <button
                            type="button"
                            className="dashboard-pill-btn is-danger"
                            onClick={() => setConfirmCleanupIdle(true)}
                          >
                            <Trash2 size={13} />
                            <span>Dọn {roomStats.idleRooms} lớp trống</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {filteredRooms.length === 0 ? (
                    <div className="dashboard-empty-card">
                      <Users size={30} className="dashboard-empty-icon" />
                      <h3>Không có lớp học Live nào</h3>
                      <p>
                        Các lớp học được giáo viên tạo sẽ xuất hiện tại đây
                        (và tự động dọn sau 24 giờ không hoạt động).
                      </p>
                    </div>
                  ) : (
                    <div className="dashboard-room-list">
                      {filteredRooms.map((room) => {
                        const isLive =
                          room.onlineStudents > 0 || room.teacherOnline;
                        return (
                          <article
                            key={room.code}
                            className="dashboard-room-card"
                          >
                            <div className="room-card-header">
                              <div className="room-card-identity">
                                <span className="room-code-pill">
                                  Lớp <strong>{room.code}</strong>
                                </span>
                                <span
                                  className={`room-activity-badge ${
                                    isLive ? 'is-live' : 'is-idle'
                                  }`}
                                >
                                  <span className="room-activity-dot" />
                                  {isLive ? 'Đang diễn ra' : 'Lớp trống'}
                                </span>
                              </div>
                              <div className="room-ttl-meta">
                                <Clock size={13} />
                                <span>
                                  Tự dọn sau{' '}
                                  {formatRelativeRemaining(
                                    room.expiresAt,
                                    serverNow
                                  )}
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
                                    {room.onlineStudents}/{room.totalStudents}{' '}
                                    HS online
                                  </span>
                                  <span>•</span>
                                  <span>
                                    Đã nộp: {room.submittedStudents}/
                                    {room.totalStudents}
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
                                </div>
                              </div>
                            </div>

                            <div className="room-card-actions">
                              <button
                                type="button"
                                className="dashboard-btn is-primary"
                                disabled={enteringRoomCode === room.code}
                                onClick={() => void handleEnterRoom(room)}
                              >
                                {enteringRoomCode === room.code ? (
                                  <Loader2 size={15} className="spin-icon" />
                                ) : (
                                  <LogIn size={15} />
                                )}
                                <span>Vào điều hành lớp</span>
                              </button>

                              <button
                                type="button"
                                className="dashboard-btn is-secondary"
                                onClick={async () => {
                                  const url = `${window.location.origin}/?room=${room.code}`;
                                  try {
                                    await navigator.clipboard.writeText(url);
                                    setCopiedRoomCode(room.code);
                                    window.setTimeout(
                                      () => setCopiedRoomCode(null),
                                      1800
                                    );
                                  } catch {
                                    // Ignore
                                  }
                                }}
                              >
                                {copiedRoomCode === room.code ? (
                                  <Check size={15} />
                                ) : (
                                  <Copy size={15} />
                                )}
                                <span>
                                  {copiedRoomCode === room.code
                                    ? 'Đã chép link'
                                    : 'Chép link HS'}
                                </span>
                              </button>

                              <button
                                type="button"
                                className="dashboard-btn is-danger"
                                onClick={() => setRoomPendingDelete(room)}
                              >
                                <Trash2 size={15} />
                                <span>Xóa lớp</span>
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {section === 'settings' && (
                <div className="admin-section-stack">
                  <div className="admin-section-head">
                    <h2>Bảo mật &amp; Sitemap Klaswell</h2>
                    <p>
                      Quản lý mật khẩu Quản trị viên và cấu trúc các trang của
                      Klaswell.
                    </p>
                  </div>

                  {/* Change Admin Password */}
                  <div className="admin-users-card">
                    <div className="admin-users-card-head">
                      <h3>Đổi mật khẩu Admin</h3>
                      <p>
                        Mật khẩu Admin bảo vệ trang <code>/admin</code>. Nếu đặt
                        biến môi trường <code>ADMIN_PASSWORD</code> trên Worker,
                        mật khẩu lưu tại đây sẽ được ưu tiên sử dụng.
                      </p>
                    </div>
                    <form
                      className="admin-create-user-form"
                      onSubmit={handleChangePassword}
                    >
                      <input
                        type="password"
                        className="live-input"
                        value={currentPwdForChange}
                        onChange={(e) => setCurrentPwdForChange(e.target.value)}
                        placeholder="Mật khẩu hiện tại (nếu đổi)"
                      />
                      <input
                        type="password"
                        className="live-input"
                        value={newPwdForChange}
                        onChange={(e) => setNewPwdForChange(e.target.value)}
                        placeholder="Mật khẩu Admin mới (>= 4 ký tự)"
                        required
                      />
                      <button
                        type="submit"
                        className="dashboard-btn is-primary"
                        disabled={isAuthBusy}
                      >
                        <KeyRound size={15} />
                        <span>Lưu mật khẩu Admin</span>
                      </button>
                    </form>
                  </div>

                  {/* Sitemap Overview */}
                  <div className="admin-users-card">
                    <div className="admin-users-card-head">
                      <h3 className="admin-sitemap-title">
                        <MapIcon size={16} />
                        <span>Sitemap hệ thống Klaswell</span>
                      </h3>
                      <p>
                        Worker Endpoint:{' '}
                        <code>{getLiveApiBaseUrl() || 'Chưa cấu hình'}</code>
                      </p>
                    </div>
                    <div className="admin-sitemap-grid">
                      {KLASWELL_SITEMAP.map((item) => (
                        <div key={item.path} className="admin-sitemap-item">
                          <div className="admin-sitemap-path">
                            <code>{item.path}</code>
                            <span>{item.audience}</span>
                          </div>
                          <strong>{item.title}</strong>
                          <p>{item.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Confirm Delete User */}
      <ConfirmModal
        isOpen={userPendingDelete !== null}
        title={`Xóa tài khoản @${userPendingDelete?.username ?? ''}?`}
        description={`Tài khoản của giáo viên "${
          userPendingDelete?.displayName ?? ''
        }" sẽ bị xóa khỏi hệ thống.`}
        confirmLabel={isUserBusy ? 'Đang xóa...' : 'Xóa tài khoản'}
        cancelLabel="Hủy"
        onConfirm={() => void handleConfirmDeleteUser()}
        onCancel={() => {
          if (!isUserBusy) setUserPendingDelete(null);
        }}
      />

      {/* Confirm Delete Room */}
      <ConfirmModal
        isOpen={roomPendingDelete !== null}
        title={`Đóng & xóa lớp ${roomPendingDelete?.code ?? ''}?`}
        description={`Lớp "${roomPendingDelete?.title ?? ''}" sẽ bị ngắt kết nối và xóa vĩnh viễn trên máy chủ.`}
        confirmLabel={isDeletingRoom ? 'Đang xóa...' : 'Đóng & xóa lớp'}
        cancelLabel="Hủy"
        onConfirm={() => void handleConfirmDeleteRoom()}
        onCancel={() => {
          if (!isDeletingRoom) setRoomPendingDelete(null);
        }}
      />

      {/* Confirm Cleanup Idle Rooms */}
      <ConfirmModal
        isOpen={confirmCleanupIdle}
        title={`Dọn ${roomStats.idleRooms} lớp học trống?`}
        description="Tất cả các lớp không có giáo viên hay học sinh online sẽ bị xóa khỏi máy chủ."
        confirmLabel={isDeletingRoom ? 'Đang dọn...' : 'Dọn lớp trống'}
        cancelLabel="Hủy"
        onConfirm={() => void handleConfirmCleanupIdle()}
        onCancel={() => {
          if (!isDeletingRoom) setConfirmCleanupIdle(false);
        }}
      />
    </div>
  );
};
