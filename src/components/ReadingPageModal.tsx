import React, { useEffect, useState } from 'react';
import {
  BookOpenText,
  Columns2,
  FileText,
  HelpCircle,
  Sparkles,
  X,
} from 'lucide-react';
import type { ReadingTextDocument, WorksheetPage } from '../types';
import {
  SAMPLE_READING_PASSAGE,
  parseQuestionsFromLines,
} from '../utils/readingTextLogic';

type CreationMode = 'pair' | 'passage' | 'questions';

interface ReadingPageModalProps {
  isOpen: boolean;
  editingPage: WorksheetPage | null;
  hasExistingPages: boolean;
  onSavePages: (params: {
    documents: ReadingTextDocument[];
    openInSplitView: boolean;
    editingPageId?: string;
  }) => void;
  onClose: () => void;
}

export const ReadingPageModal: React.FC<ReadingPageModalProps> = ({
  isOpen,
  editingPage,
  hasExistingPages,
  onSavePages,
  onClose,
}) => {
  const [mode, setMode] = useState<CreationMode>('pair');
  const [passageTitle, setPassageTitle] = useState<string>('Bài đọc hiểu');
  const [passageBody, setPassageBody] = useState<string>('');

  const [questionsTitle, setQuestionsTitle] =
    useState<string>('Câu hỏi đọc hiểu');
  const [questionsIntro, setQuestionsIntro] = useState<string>(
    'Đọc đoạn văn và trả lời các câu hỏi bên dưới (gạch chân dẫn chứng Q1, Q2... trong bài đọc):'
  );
  const [questionsRaw, setQuestionsRaw] = useState<string>('');
  const [pairWithExistingPage, setPairWithExistingPage] =
    useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);

    if (editingPage?.pageKind === 'text' && editingPage.textDoc) {
      const doc = editingPage.textDoc;
      if (doc.kind === 'questions') {
        setMode('questions');
        setQuestionsTitle(doc.title);
        setQuestionsIntro(doc.body);
        setQuestionsRaw(
          (doc.questions ?? [])
            .map((q, idx) => `${idx + 1}. ${q.prompt}`)
            .join('\n')
        );
      } else {
        setMode('passage');
        setPassageTitle(doc.title);
        setPassageBody(doc.body);
      }
      return;
    }

    setMode(hasExistingPages ? 'passage' : 'pair');
    setPassageTitle('Bài đọc hiểu (Reading Passage)');
    setPassageBody('');
    setQuestionsTitle('Câu hỏi đọc hiểu (Questions)');
    setQuestionsIntro(
      'Đọc đoạn văn bên trái, bôi Highlight từ khóa, gạch chân dẫn chứng (Q1, Q2...) và điền câu trả lời:'
    );
    setQuestionsRaw('');
    setPairWithExistingPage(true);
  }, [isOpen, editingPage, hasExistingPages]);

  if (!isOpen) return null;

  const handleFillSample = () => {
    setFormError(null);
    setPassageTitle(SAMPLE_READING_PASSAGE.title);
    setPassageBody(SAMPLE_READING_PASSAGE.body);
    setQuestionsTitle(SAMPLE_READING_PASSAGE.questionsTitle);
    setQuestionsIntro(SAMPLE_READING_PASSAGE.questionsIntro);
    setQuestionsRaw(SAMPLE_READING_PASSAGE.questionsRaw);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (mode === 'pair' || mode === 'passage') {
      if (!passageBody.trim()) {
        setFormError('Vui lòng nhập hoặc dán nội dung đoạn văn bài đọc.');
        return;
      }
    }

    if (mode === 'pair' || mode === 'questions') {
      if (!questionsRaw.trim() && !questionsIntro.trim()) {
        setFormError('Vui lòng nhập danh sách câu hỏi hoặc yêu cầu bài tập.');
        return;
      }
    }

    const docs: ReadingTextDocument[] = [];
    if (mode === 'pair' || mode === 'passage') {
      docs.push({
        kind: 'passage',
        title: passageTitle.trim() || 'Bài đọc hiểu',
        body: passageBody.trim(),
      });
    }

    if (mode === 'pair' || mode === 'questions') {
      const parsedQuestions = parseQuestionsFromLines(questionsRaw);
      docs.push({
        kind: 'questions',
        title: questionsTitle.trim() || 'Câu hỏi đọc hiểu',
        body: questionsIntro.trim(),
        questions: parsedQuestions,
      });
    }

    onSavePages({
      documents: docs,
      openInSplitView:
        mode === 'pair' || (hasExistingPages && pairWithExistingPage),
      editingPageId: editingPage?.id,
    });
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="reading-page-modal"
    >
      <div className="modal-card reading-creator-modal-card">
        <div className="settings-modal-header">
          <div className="live-modal-title-row">
            <BookOpenText size={20} className="live-modal-icon" />
            <h2 className="modal-title">
              {editingPage
                ? 'Chỉnh sửa trang Văn bản tương tác'
                : 'Soạn Bài đọc & Câu hỏi tương tác (Text)'}
            </h2>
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

        {!editingPage && (
          <div className="reading-creator-top-row">
            <div className="live-tab-switch" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'pair'}
                className={`live-tab-btn ${mode === 'pair' ? 'is-active' : ''}`}
                data-testid="tab-text-mode-pair"
                onClick={() => setMode('pair')}
              >
                <Columns2 size={15} />
                <span>Bài đọc + Câu hỏi (2 cột)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'passage'}
                className={`live-tab-btn ${
                  mode === 'passage' ? 'is-active' : ''
                }`}
                data-testid="tab-text-mode-passage"
                onClick={() => setMode('passage')}
              >
                <FileText size={15} />
                <span>Chỉ trang Bài đọc</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'questions'}
                className={`live-tab-btn ${
                  mode === 'questions' ? 'is-active' : ''
                }`}
                data-testid="tab-text-mode-questions"
                onClick={() => setMode('questions')}
              >
                <HelpCircle size={15} />
                <span>Chỉ trang Câu hỏi</span>
              </button>
            </div>

            <button
              type="button"
              className="reading-sample-btn"
              data-testid="btn-fill-sample-reading"
              onClick={handleFillSample}
            >
              <Sparkles size={14} />
              <span>Điền bài mẫu thử nghiệm</span>
            </button>
          </div>
        )}

        {formError && (
          <div className="teacher-alert is-error" role="alert">
            {formError}
          </div>
        )}

        <form className="reading-creator-form" onSubmit={handleSubmit}>
          <div
            className={`reading-creator-columns ${
              mode === 'pair' ? 'is-two-cols' : ''
            }`}
          >
            {(mode === 'pair' || mode === 'passage') && (
              <div className="reading-creator-pane">
                <label className="live-field">
                  <span>Tiêu đề Bài đọc</span>
                  <input
                    type="text"
                    className="live-input"
                    data-testid="input-reading-title"
                    value={passageTitle}
                    onChange={(e) => setPassageTitle(e.target.value)}
                    placeholder="VD: Part 4 - The Rainforest Explorer"
                  />
                </label>

                <label className="live-field">
                  <span>
                    Nội dung đoạn văn (Học sinh &amp; GV có thể bôi Highlight,
                    gạch chân dẫn chứng Q1/Q2 và gắn Note từ vựng)
                  </span>
                  <textarea
                    className="live-input reading-textarea"
                    data-testid="textarea-reading-body"
                    rows={10}
                    value={passageBody}
                    onChange={(e) => setPassageBody(e.target.value)}
                    placeholder="Dán nội dung bài đọc tiếng Anh vào đây (xuống dòng để tách đoạn)..."
                  />
                </label>
              </div>
            )}

            {(mode === 'pair' || mode === 'questions') && (
              <div className="reading-creator-pane">
                <label className="live-field">
                  <span>Tiêu đề Trang Câu hỏi</span>
                  <input
                    type="text"
                    className="live-input"
                    data-testid="input-questions-title"
                    value={questionsTitle}
                    onChange={(e) => setQuestionsTitle(e.target.value)}
                    placeholder="VD: Reading Comprehension Questions"
                  />
                </label>

                <label className="live-field">
                  <span>Hướng dẫn / Yêu cầu đề bài (Tùy chọn)</span>
                  <textarea
                    className="live-input"
                    rows={2}
                    value={questionsIntro}
                    onChange={(e) => setQuestionsIntro(e.target.value)}
                    placeholder="VD: Answer the questions below based on the text..."
                  />
                </label>

                <label className="live-field">
                  <span>
                    Danh sách câu hỏi (Mỗi dòng 1 câu hỏi — tự động tạo ô trả lời
                    Q1, Q2, Q3...)
                  </span>
                  <textarea
                    className="live-input reading-textarea"
                    data-testid="textarea-questions-list"
                    rows={7}
                    value={questionsRaw}
                    onChange={(e) => setQuestionsRaw(e.target.value)}
                    placeholder={`1. Where did Maya travel last summer?\n2. Why did the blue frog use its vivid colour?\n3. Why is protecting these habitats essential?`}
                  />
                </label>
              </div>
            )}
          </div>

          {!editingPage && mode !== 'pair' && hasExistingPages && (
            <label className="reading-split-checkbox">
              <input
                type="checkbox"
                checked={pairWithExistingPage}
                onChange={(e) => setPairWithExistingPage(e.target.checked)}
              />
              <span>
                Tự động mở chế độ <strong>Chia đôi màn hình (2 cột)</strong> ghép
                với trang đề PDF/Ảnh hiện tại
              </span>
            </label>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="modal-btn cancel"
              onClick={onClose}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="modal-btn is-primary"
              data-testid="btn-save-reading-pages"
            >
              {editingPage
                ? 'Lưu thay đổi'
                : mode === 'pair'
                  ? 'Tạo Bài đọc + Câu hỏi (Mở 2 cột)'
                  : 'Thêm vào bộ đề'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
