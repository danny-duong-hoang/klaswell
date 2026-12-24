import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Download,
  FileAudio,
  FileUp,
  FolderHeart,
  Layers,
  Loader2,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteSavedLesson,
  formatPackageBytes,
  listSavedLessons,
  type SavedLessonSummary,
} from '../utils/lessonLibraryDb';

interface LessonLibraryModalProps {
  isOpen: boolean;
  hasCurrentPages: boolean;
  defaultTitle: string;
  pagesCount: number;
  hasAudio: boolean;
  bookmarksCount: number;
  onSaveToLibrary: (title: string, includeTeacherNotes: boolean) => Promise<void>;
  onExportFile: (title: string, includeTeacherNotes: boolean) => Promise<void>;
  onImportFile: (file: File) => Promise<void>;
  onLoadSavedLesson: (id: string) => Promise<void>;
  onExportSavedLesson: (id: string, title: string) => Promise<void>;
  onClose: () => void;
}

export const LessonLibraryModal: React.FC<LessonLibraryModalProps> = ({
  isOpen,
  hasCurrentPages,
  defaultTitle,
  pagesCount,
  hasAudio,
  bookmarksCount,
  onSaveToLibrary,
  onExportFile,
  onImportFile,
  onLoadSavedLesson,
  onExportSavedLesson,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState(defaultTitle);
  const [includeTeacherNotes, setIncludeTeacherNotes] = useState(true);
  const [savedLessons, setSavedLessons] = useState<SavedLessonSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshLibrary = async () => {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const items = await listSavedLessons();
      setSavedLessons(items);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách giáo án đã lưu.'
      );
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setTitle(defaultTitle || 'Bài giảng Klaswell');
    setErrorMsg(null);
    setBusyAction(null);
    void refreshLibrary();
  }, [isOpen, defaultTitle]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busyAction, onClose]);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (busyAction || !hasCurrentPages) return;
    setBusyAction('Đang đóng gói và lưu vào thư viện...');
    setErrorMsg(null);
    try {
      await onSaveToLibrary(title, includeTeacherNotes);
      await refreshLibrary();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể lưu gói bài giảng.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExport = async () => {
    if (busyAction || !hasCurrentPages) return;
    setBusyAction('Đang xuất file .klaswell...');
    setErrorMsg(null);
    try {
      await onExportFile(title, includeTeacherNotes);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể xuất file .klaswell.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busyAction) return;
    setBusyAction('Đang mở gói bài giảng .klaswell...');
    setErrorMsg(null);
    try {
      await onImportFile(file);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể đọc file .klaswell.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenSaved = async (id: string) => {
    if (busyAction) return;
    setBusyAction('Đang nạp giáo án lên bảng dạy...');
    setErrorMsg(null);
    try {
      await onLoadSavedLesson(id);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể mở giáo án đã lưu.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    if (busyAction) return;
    try {
      await deleteSavedLesson(id);
      setSavedLessons((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể xóa giáo án.'
      );
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={() => !busyAction && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-library-title"
      data-testid="lesson-library-modal"
    >
      <div
        className="modal-card lesson-library-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-wrap">
            <FolderHeart size={20} className="modal-title-icon" />
            <div>
              <h3 id="lesson-library-title">Thư viện &amp; Gói bài giảng (.klaswell)</h3>
              <p className="modal-subtitle">
                Lưu trọn bộ đề PDF/Ảnh, Engine từng trang, Bài đọc Text, Audio &amp;
                Mốc Listening để dạy lại chỉ với 1 click.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={Boolean(busyAction)}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {busyAction && (
          <div className="teacher-loading-alert">
            <Loader2 size={16} className="spin-icon" />
            <span>{busyAction}</span>
          </div>
        )}

        {errorMsg && (
          <div className="teacher-error-alert" role="alert">
            {errorMsg}
          </div>
        )}

        {/* Save / Export Current Workspace */}
        {hasCurrentPages && (
          <div className="lesson-save-card" data-testid="lesson-save-card">
            <div className="lesson-save-head">
              <strong>Lưu bài giảng đang mở</strong>
              <span className="lesson-save-meta">
                {pagesCount} trang
                {hasAudio ? ' • Audio' : ''}
                {bookmarksCount > 0 ? ` • ${bookmarksCount} mốc` : ''}
              </span>
            </div>

            <input
              type="text"
              className="lesson-title-input"
              placeholder="Tên giáo án (VD: Movers Test 1 Listening)..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              data-testid="input-lesson-title"
            />

            <label className="lesson-include-check">
              <input
                type="checkbox"
                checked={includeTeacherNotes}
                onChange={(e) => setIncludeTeacherNotes(e.target.checked)}
              />
              <span>Lưu kèm bài viết / ghi chú trên Bảng giáo viên</span>
            </label>

            <div className="lesson-save-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleSave()}
                disabled={Boolean(busyAction)}
                data-testid="btn-save-lesson-library"
              >
                <Save size={15} />
                <span>Lưu vào Thư viện trình duyệt</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void handleExport()}
                disabled={Boolean(busyAction)}
                data-testid="btn-export-klaswell-file"
              >
                <Download size={15} />
                <span>Xuất file .klaswell</span>
              </button>
            </div>
          </div>
        )}

        {/* Import .klaswell file + Saved Browser Library */}
        <div className="lesson-library-section">
          <div className="lesson-library-section-head">
            <strong>Giáo án đã lưu trên máy ({savedLessons.length})</strong>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".klaswell"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only-input"
                data-testid="input-import-klaswell"
              />
              <button
                type="button"
                className="scope-chip-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={Boolean(busyAction)}
                data-testid="btn-import-klaswell-file"
              >
                <FileUp size={14} />
                <span>Mở file .klaswell từ máy</span>
              </button>
            </div>
          </div>

          <div className="lesson-saved-list" data-testid="lesson-saved-list">
            {loadingList ? (
              <div className="student-manager-empty">
                Đang tải thư viện giáo án...
              </div>
            ) : savedLessons.length === 0 ? (
              <div className="student-manager-empty">
                Chưa có giáo án nào lưu trong trình duyệt. Bạn có thể lưu bài đang
                mở hoặc nhập file <code>.klaswell</code> từ máy.
              </div>
            ) : (
              savedLessons.map((item) => (
                <div
                  key={item.id}
                  className="lesson-saved-row"
                  data-testid={`lesson-saved-row-${item.id}`}
                >
                  <div className="lesson-saved-info">
                    <strong>{item.title}</strong>
                    <div className="lesson-saved-badges">
                      <span className="student-manager-pill is-info">
                        <Layers size={10} />
                        {item.pagesCount} trang
                      </span>
                      {item.hasAudio && (
                        <span className="student-manager-pill is-warning">
                          <FileAudio size={10} />
                          Audio
                        </span>
                      )}
                      {item.bookmarksCount > 0 && (
                        <span className="student-manager-pill is-trophy">
                          <Bookmark size={10} />
                          {item.bookmarksCount} mốc
                        </span>
                      )}
                      <span className="student-manager-pill is-muted">
                        {formatPackageBytes(item.sizeBytes)} •{' '}
                        {new Date(item.savedAt).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  </div>

                  <div className="lesson-saved-actions">
                    <button
                      type="button"
                      className="btn-primary lesson-open-btn"
                      onClick={() => void handleOpenSaved(item.id)}
                      disabled={Boolean(busyAction)}
                      data-testid={`btn-open-saved-lesson-${item.id}`}
                    >
                      Mở dạy
                    </button>
                    <button
                      type="button"
                      className="student-manager-jump-btn"
                      onClick={() => void onExportSavedLesson(item.id, item.title)}
                      disabled={Boolean(busyAction)}
                      title="Tải xuống file .klaswell"
                    >
                      <Download size={13} />
                    </button>
                    <button
                      type="button"
                      className="audio-bookmark-del-btn"
                      onClick={() => void handleDeleteSaved(item.id)}
                      disabled={Boolean(busyAction)}
                      title="Xóa khỏi thư viện"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
