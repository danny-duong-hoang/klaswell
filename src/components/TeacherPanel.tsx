import React, { useRef, useState } from 'react';
import {
  BookOpenText,
  FileAudio,
  FilePlus2,
  FolderHeart,
  ImagePlus,
  Loader2,
  Maximize,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AudioAsset, WorksheetPage } from '../types';

interface TeacherPanelProps {
  pages: WorksheetPage[];
  activePage: WorksheetPage | null;
  audio: AudioAsset | null;
  loadingStatus: string | null;
  errorMessage: string | null;
  onUploadWorksheets: (files: File[], append: boolean) => void;
  onUploadAudio: (file: File) => void;
  onRemoveAudio: () => void;
  onOpenCreateReadingText?: () => void;
  onOpenLessonLibrary?: () => void;
  onEnterStudentFullscreen?: () => void;
  onClosePanel?: () => void;
  variant: 'onboarding' | 'drawer';
}

export const TeacherPanel: React.FC<TeacherPanelProps> = ({
  pages,
  activePage,
  audio,
  loadingStatus,
  errorMessage,
  onUploadWorksheets,
  onUploadAudio,
  onRemoveAudio,
  onOpenCreateReadingText,
  onOpenLessonLibrary,
  onEnterStudentFullscreen,
  onClosePanel,
  variant,
}) => {
  const worksheetInputRef = useRef<HTMLInputElement | null>(null);
  const appendInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const [dragImageOver, setDragImageOver] = useState(false);
  const [dragAudioOver, setDragAudioOver] = useState(false);

  const handleWorksheetFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    append: boolean
  ) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      onUploadWorksheets(Array.from(fileList), append);
    }
    e.target.value = '';
  };

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadAudio(file);
    }
    e.target.value = '';
  };

  const hasPages = pages.length > 0;
  const textPageCount = pages.filter((p) => p.pageKind === 'text').length;
  const rasterPageCount = pages.length - textPageCount;
  const mixedSummaryParts: string[] = [];
  if (rasterPageCount > 0) {
    mixedSummaryParts.push(`${rasterPageCount} PDF/Ảnh`);
  }
  if (textPageCount > 0) {
    mixedSummaryParts.push(`${textPageCount} Văn bản`);
  }
  const pageBreakdownLabel =
    mixedSummaryParts.length > 0 ? mixedSummaryParts.join(' • ') : '';

  return (
    <section
      className={`teacher-panel ${
        variant === 'onboarding' ? 'is-onboarding' : 'is-drawer'
      }`}
      data-testid="teacher-panel"
    >
      <div className="teacher-panel-header">
        <div>
          <span className="teacher-badge">Dành cho giáo viên</span>
          <h2>
            {variant === 'onboarding'
              ? 'Chuẩn bị bài giảng tương tác trên Klaswell'
              : 'Thiết lập đề bài (PDF / Ảnh) & File nghe'}
          </h2>
          {variant === 'onboarding' && (
            <p className="teacher-subtitle">
              Tải <strong>PDF / Ảnh đề</strong> hoặc soạn <strong>Bài đọc Text</strong> để bắt đầu giảng dạy tương tác.
            </p>
          )}
        </div>
        <div className="teacher-drawer-header-btns">
          {onOpenLessonLibrary && (
            <button
              type="button"
              className="teacher-library-btn"
              data-testid="btn-open-lesson-library"
              onClick={onOpenLessonLibrary}
              title="Lưu trọn bộ bài giảng thành file .klaswell / Thư viện hoặc mở lại giáo án cũ"
            >
              <FolderHeart size={16} />
              <span>{hasPages ? 'Lưu / Mở giáo án (.klaswell)' : 'Mở giáo án (.klaswell)'}</span>
            </button>
          )}
          {variant === 'drawer' && onEnterStudentFullscreen && (
            <button
              type="button"
              className="teacher-fullscreen-btn"
              onClick={onEnterStudentFullscreen}
              title="Mở toàn màn hình chỉ hiển thị công cụ cho học sinh"
            >
              <Maximize size={16} />
              <span>Chế độ Học sinh (Full màn hình)</span>
            </button>
          )}
          {variant === 'drawer' && onClosePanel && (
            <button
              type="button"
              className="teacher-done-btn"
              onClick={onClosePanel}
            >
              Thu gọn
            </button>
          )}
        </div>
      </div>

      {loadingStatus && (
        <div className="teacher-loading-alert" data-testid="upload-loading">
          <Loader2 size={18} className="spin-icon" />
          <span>{loadingStatus}</span>
        </div>
      )}

      {errorMessage && (
        <div
          className="teacher-error-alert"
          role="alert"
          data-testid="upload-error"
        >
          {errorMessage}
        </div>
      )}

      <div className="teacher-upload-grid">
        {/* Step 1: Worksheet PDF / Image Upload */}
        <div
          className={`upload-card ${dragImageOver ? 'is-dragover' : ''} ${
            hasPages ? 'has-file' : ''
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragImageOver(true);
          }}
          onDragLeave={() => setDragImageOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragImageOver(false);
            const files = e.dataTransfer.files;
            if (files && files.length > 0) {
              onUploadWorksheets(Array.from(files), hasPages);
            }
          }}
        >
          <div className="upload-card-icon image-icon">
            <ImagePlus size={26} />
          </div>
          <div className="upload-card-body">
            <h3>1. Đề bài &amp; Bài đọc (Bắt buộc)</h3>
            <p className="upload-hint">
              Hỗ trợ <strong>PDF nhiều trang</strong>, <strong>ảnh PNG / JPEG</strong> và <strong>Bài đọc Text</strong>.
            </p>
            {hasPages && activePage ? (
              <div
                className="uploaded-file-pill"
                data-testid="uploaded-worksheet-info"
              >
                <span className="file-name" title={activePage.name}>
                  {pages.length > 1
                    ? `${pages.length} trang • ${activePage.name}`
                    : activePage.name}
                </span>
                <span className="file-meta">
                  {pages.length > 1 && pageBreakdownLabel
                    ? pageBreakdownLabel
                    : activePage.pageKind === 'text'
                    ? 'Văn bản tương tác'
                    : `${activePage.naturalWidth} × ${activePage.naturalHeight} px`}
                </span>
              </div>
            ) : (
              <p className="upload-status-empty">Chưa tải đề bài lên</p>
            )}
          </div>
          <div className="upload-card-actions">
            <input
              ref={worksheetInputRef}
              type="file"
              multiple
              accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"
              onChange={(e) => handleWorksheetFileChange(e, false)}
              className="sr-only-input"
              data-testid="worksheet-file-input"
            />
            <input
              ref={appendInputRef}
              type="file"
              multiple
              accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"
              onChange={(e) => handleWorksheetFileChange(e, true)}
              className="sr-only-input"
              data-testid="worksheet-append-file-input"
            />

            {!hasPages ? (
              <button
                type="button"
                className="upload-trigger-btn primary"
                disabled={Boolean(loadingStatus)}
                onClick={() => worksheetInputRef.current?.click()}
              >
                <Upload size={17} />
                <span>Tải đề bài (PDF/PNG/JPEG)</span>
              </button>
            ) : (
              <button
                type="button"
                className="upload-trigger-btn primary"
                data-testid="btn-append-pdf-image"
                disabled={Boolean(loadingStatus)}
                onClick={() => appendInputRef.current?.click()}
                title="Thêm trang PDF hoặc ảnh PNG/JPEG vào cùng bài giảng hiện tại (không mất trang Text sẵn có)"
              >
                <FilePlus2 size={17} />
                <span>+ Thêm PDF / Ảnh</span>
              </button>
            )}

            {onOpenCreateReadingText && (
              <button
                type="button"
                className="upload-append-btn is-reading-btn"
                data-testid="btn-open-reading-creator"
                disabled={Boolean(loadingStatus)}
                onClick={onOpenCreateReadingText}
                title="Soạn trang Bài đọc & Câu hỏi tương tác bằng chữ (Text)"
              >
                <BookOpenText size={16} />
                <span>
                  {hasPages ? '+ Thêm bài đọc Text' : 'Soạn bài đọc Text'}
                </span>
              </button>
            )}

            {hasPages && (
              <button
                type="button"
                className="upload-append-btn"
                data-testid="btn-replace-all-worksheets"
                disabled={Boolean(loadingStatus)}
                onClick={() => worksheetInputRef.current?.click()}
                title="Xóa toàn bộ các trang hiện tại và thay bằng bộ PDF/Ảnh mới"
              >
                <Upload size={15} />
                <span>Thay toàn bộ đề mới</span>
              </button>
            )}
          </div>
        </div>

        {/* Step 2: Audio File Upload */}
        <div
          className={`upload-card ${dragAudioOver ? 'is-dragover' : ''} ${
            audio ? 'has-file' : ''
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragAudioOver(true);
          }}
          onDragLeave={() => setDragAudioOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragAudioOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) onUploadAudio(file);
          }}
        >
          <div className="upload-card-icon audio-icon">
            <FileAudio size={26} />
          </div>
          <div className="upload-card-body">
            <h3>2. File nghe (Tùy chọn)</h3>
            <p className="upload-hint">
              MP3, WAV, OGG, M4A cho bài Listening (có thể bỏ qua).
            </p>
            {audio ? (
              <div
                className="uploaded-file-pill"
                data-testid="uploaded-audio-info"
              >
                <span className="file-name" title={audio.name}>
                  {audio.name}
                </span>
              </div>
            ) : (
              <p className="upload-status-empty">Chưa tải file audio lên</p>
            )}
          </div>
          <div className="upload-card-actions">
            <input
              ref={audioInputRef}
              type="file"
              accept=".mp3,audio/mpeg,audio/*"
              onChange={handleAudioFileChange}
              className="sr-only-input"
              data-testid="audio-file-input"
            />
            <button
              type="button"
              className="upload-trigger-btn secondary"
              onClick={() => audioInputRef.current?.click()}
            >
              <Upload size={17} />
              <span>{audio ? 'Đổi file audio' : 'Tải file audio (MP3)'}</span>
            </button>
            {audio && (
              <button
                type="button"
                className="upload-remove-btn"
                onClick={onRemoveAudio}
                title="Gỡ bỏ file audio hiện tại"
              >
                <Trash2 size={16} />
                <span>Gỡ audio</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="privacy-footnote">
        <ShieldCheck size={15} />
        <span>
          File PDF, ảnh và audio được xử lý cục bộ trên trình duyệt (chỉ đồng bộ khi bạn mở Lớp học Live).
        </span>
      </p>
    </section>
  );
};
