import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Edit3,
  Eraser,
  Highlighter,
  MousePointer,
  StickyNote,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { COLOUR_PALETTE } from '../constants';
import type {
  ColourOption,
  LaserPointerState,
  TextAnnotationItem,
  ToolType,
  WorkSnapshot,
  WorksheetPage,
} from '../types';
import {
  buildAnnotatedParagraphs,
  resolveDomRangeToBodyOffsets,
  trimSelectionOffsets,
} from '../utils/readingTextLogic';

type ReadingBrushMode =
  | 'select'
  | 'quick-highlight'
  | 'quick-underline'
  | 'erase';

interface PendingSelectionState {
  start: number;
  end: number;
  selectedText: string;
  anchorX: number;
  anchorY: number;
}

interface ReadingTextStageProps {
  page: WorksheetPage;
  paneLabel?: string;
  isFocusedPane?: boolean;
  onFocusPane?: () => void;
  selectedColour: ColourOption;
  activeGlobalTool: ToolType;
  zoomFactor: number;
  snapshot: WorkSnapshot;
  onUpsertAnnotation: (annotation: TextAnnotationItem) => void;
  onDeleteAnnotation: (annotationId: string) => void;
  onUpdateQuestionAnswerLive: (questionId: string, value: string) => void;
  onFlushPendingGesture: () => void;
  isReadOnly?: boolean;
  isLaserMode?: boolean;
  laserPointer?: LaserPointerState | null;
  onLaserMove?: (state: {
    active: boolean;
    pageId: string;
    x: number;
    y: number;
  }) => void;
  onEditPageContent?: () => void;
}

const DEFAULT_EVIDENCE_TAGS = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'];
const QUICK_HIGHLIGHT_SWATCHES = [
  '#facc15', // Yellow
  '#4ade80', // Green
  '#60a5fa', // Blue
  '#f472b6', // Pink
  '#fb923c', // Orange
];

export const ReadingTextStage: React.FC<ReadingTextStageProps> = ({
  page,
  paneLabel,
  isFocusedPane = true,
  onFocusPane,
  selectedColour,
  activeGlobalTool,
  zoomFactor,
  snapshot,
  onUpsertAnnotation,
  onDeleteAnnotation,
  onUpdateQuestionAnswerLive,
  onFlushPendingGesture,
  isReadOnly = false,
  isLaserMode = false,
  laserPointer = null,
  onLaserMove,
  onEditPageContent,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const [brushMode, setBrushMode] = useState<ReadingBrushMode>('select');
  const [quickEvidenceTag, setQuickEvidenceTag] = useState<string>('Q1');
  const [pendingSelection, setPendingSelection] =
    useState<PendingSelectionState | null>(null);
  const [showVocabInput, setShowVocabInput] = useState<boolean>(false);
  const [vocabDraft, setVocabDraft] = useState<string>('');
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(
    null
  );
  const [editingNoteDraft, setEditingNoteDraft] = useState<string>('');

  const doc = page.textDoc ?? {
    kind: 'passage' as const,
    title: page.name,
    body: '',
  };

  const annotations = useMemo(
    () => snapshot.textAnnotations ?? [],
    [snapshot.textAnnotations]
  );
  const questionAnswers = snapshot.questionAnswers ?? {};

  const paragraphs = useMemo(
    () => buildAnnotatedParagraphs(doc.body, annotations),
    [doc.body, annotations]
  );

  const effectiveEraseMode =
    !isReadOnly && (brushMode === 'erase' || activeGlobalTool === 'eraser');

  // Prefer warm highlight colour if global selectedColour is dark black/grey
  const effectiveHighlightColor = useMemo(() => {
    if (selectedColour.id === 'black' || selectedColour.id === 'grey') {
      return '#facc15';
    }
    return selectedColour.strokeHex || COLOUR_PALETTE[3].strokeHex;
  }, [selectedColour]);

  const effectiveUnderlineColor = useMemo(() => {
    return selectedColour.textHex || '#1d4ed8';
  }, [selectedColour]);

  const inspectedAnnotation = useMemo(
    () => annotations.find((a) => a.id === activeAnnotationId) ?? null,
    [annotations, activeAnnotationId]
  );

  useEffect(() => {
    if (inspectedAnnotation) {
      setEditingNoteDraft(inspectedAnnotation.note ?? '');
    }
  }, [inspectedAnnotation]);

  // Clear popovers if switched to read-only
  useEffect(() => {
    if (isReadOnly) {
      setPendingSelection(null);
      setShowVocabInput(false);
    }
  }, [isReadOnly]);

  const clearNativeSelection = () => {
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // Ignore
    }
  };

  const createAnnotationId = () =>
    `tann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const applyNewAnnotation = useCallback(
    (params: {
      start: number;
      end: number;
      kind: 'highlight' | 'underline' | 'vocab';
      color: string;
      evidenceLabel?: string;
      note?: string;
    }) => {
      if (isReadOnly) return;
      onUpsertAnnotation({
        id: createAnnotationId(),
        start: params.start,
        end: params.end,
        kind: params.kind,
        color: params.color,
        evidenceLabel: params.evidenceLabel,
        note: params.note,
      });
      setPendingSelection(null);
      setShowVocabInput(false);
      setVocabDraft('');
      clearNativeSelection();
    },
    [isReadOnly, onUpsertAnnotation]
  );

  const handlePassageMouseUp = () => {
    onFocusPane?.();
    if (isReadOnly || isLaserMode || effectiveEraseMode) return;

    const bodyEl = bodyRef.current;
    const cardEl = cardRef.current;
    const sel = window.getSelection();
    if (!bodyEl || !cardEl || !sel || sel.rangeCount === 0 || sel.isCollapsed) {
      return;
    }

    const range = sel.getRangeAt(0);
    const rawOffsets = resolveDomRangeToBodyOffsets(bodyEl, range);
    if (!rawOffsets) return;

    const trimmed = trimSelectionOffsets(
      doc.body,
      rawOffsets.start,
      rawOffsets.end
    );
    if (!trimmed) return;

    // Continuous Quick Brush Modes apply immediately!
    if (brushMode === 'quick-highlight') {
      applyNewAnnotation({
        start: trimmed.start,
        end: trimmed.end,
        kind: 'highlight',
        color: effectiveHighlightColor,
      });
      return;
    }

    if (brushMode === 'quick-underline') {
      applyNewAnnotation({
        start: trimmed.start,
        end: trimmed.end,
        kind: 'underline',
        color: effectiveUnderlineColor,
        evidenceLabel: quickEvidenceTag || undefined,
      });
      return;
    }

    // Floating Selection Menu mode ('select')
    const rect = range.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const relX = Math.max(
      140,
      Math.min(
        cardRect.width - 140,
        rect.left - cardRect.left + rect.width / 2
      )
    );
    const relY = Math.max(52, rect.top - cardRect.top + cardEl.scrollTop - 10);

    setActiveAnnotationId(null);
    setShowVocabInput(false);
    setVocabDraft('');
    setPendingSelection({
      start: trimmed.start,
      end: trimmed.end,
      selectedText: doc.body.slice(trimmed.start, trimmed.end),
      anchorX: relX,
      anchorY: relY,
    });
  };

  const handleSegmentClick = (
    e: React.MouseEvent,
    segmentAnnotations: TextAnnotationItem[]
  ) => {
    if (segmentAnnotations.length === 0) return;

    // If user actively dragged a non-empty text selection, let mouseup handle the selection
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      return;
    }

    e.stopPropagation();
    onFocusPane?.();

    const topAnn = segmentAnnotations[segmentAnnotations.length - 1];
    if (effectiveEraseMode && !isReadOnly) {
      onDeleteAnnotation(topAnn.id);
      setActiveAnnotationId(null);
      return;
    }

    setPendingSelection(null);
    setActiveAnnotationId((prev) => (prev === topAnn.id ? null : topAnn.id));
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isLaserMode || !onLaserMove || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(
      0,
      Math.min(
        page.naturalWidth,
        ((e.clientX - rect.left) / rect.width) * page.naturalWidth
      )
    );
    const ny = Math.max(
      0,
      Math.min(
        page.naturalHeight,
        ((e.clientY - rect.top) / rect.height) * page.naturalHeight
      )
    );
    onLaserMove({
      active: true,
      pageId: page.id,
      x: nx,
      y: ny,
    });
  };

  const handleCardPointerLeave = () => {
    if (!isLaserMode || !onLaserMove) return;
    onLaserMove({
      active: false,
      pageId: page.id,
      x: 0,
      y: 0,
    });
  };

  const fontSizePx = Math.round(
    Math.max(14, Math.min(34, 18 * zoomFactor))
  );

  const vocabList = useMemo(
    () => annotations.filter((a) => a.kind === 'vocab'),
    [annotations]
  );
  const evidenceList = useMemo(
    () => annotations.filter((a) => Boolean(a.evidenceLabel?.trim())),
    [annotations]
  );

  const showLaserDot =
    laserPointer && laserPointer.active && laserPointer.pageId === page.id;

  return (
    <div
      className={`worksheet-viewport reading-stage-viewport ${
        isFocusedPane ? 'is-focused-pane' : 'is-unfocused-pane'
      }`}
      data-testid="reading-text-stage"
      onPointerDown={() => onFocusPane?.()}
    >
      <div
        ref={cardRef}
        className={`reading-paper-card ${
          effectiveEraseMode ? 'is-erase-cursor' : ''
        } ${isLaserMode ? 'is-laser-cursor' : ''}`}
        onPointerMove={handleCardPointerMove}
        onPointerLeave={handleCardPointerLeave}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setPendingSelection(null);
            setActiveAnnotationId(null);
          }
        }}
      >
        {paneLabel && <div className="pane-floating-badge">{paneLabel}</div>}

        {/* Top Reading Toolbar Strip */}
        <div className="reading-card-topbar">
          <div className="reading-doc-badge">
            <BookMarked size={15} />
            <span>
              {doc.kind === 'questions'
                ? 'Câu hỏi đọc hiểu'
                : 'Bài đọc tương tác'}
            </span>
          </div>

          {!isReadOnly && (
            <div
              className="reading-mode-bar"
              data-testid="reading-mode-bar"
              role="toolbar"
              aria-label="Công cụ tương tác văn bản"
            >
              <button
                type="button"
                className={`reading-mode-btn ${
                  brushMode === 'select' && !effectiveEraseMode
                    ? 'is-active'
                    : ''
                }`}
                data-testid="reading-tool-select"
                onClick={() => setBrushMode('select')}
                title="Quét chọn chữ để mở menu nổi (Highlight, Gạch chân Q1/Q2, Gắn Note từ vựng)"
              >
                <MousePointer size={14} />
                <span>Bôi chữ (Menu)</span>
              </button>

              <button
                type="button"
                className={`reading-mode-btn ${
                  brushMode === 'quick-highlight' && !effectiveEraseMode
                    ? 'is-active'
                    : ''
                }`}
                data-testid="reading-tool-quick-highlight"
                onClick={() => {
                  setPendingSelection(null);
                  setBrushMode('quick-highlight');
                }}
                title="Chế độ bút quét nhanh: quét chuột tới đâu tự tô Highlight ngay tới đó"
              >
                <Highlighter size={14} />
                <span>Quét Highlight</span>
                <span
                  className="reading-color-dot"
                  style={{ backgroundColor: effectiveHighlightColor }}
                />
              </button>

              <div className="reading-quick-underline-group">
                <button
                  type="button"
                  className={`reading-mode-btn ${
                    brushMode === 'quick-underline' && !effectiveEraseMode
                      ? 'is-active'
                      : ''
                  }`}
                  data-testid="reading-tool-quick-underline"
                  onClick={() => {
                    setPendingSelection(null);
                    setBrushMode('quick-underline');
                  }}
                  title="Chế độ bút gạch chân dẫn chứng liên tục"
                >
                  <Underline size={14} />
                  <span>Quét Gạch chân</span>
                </button>
                {brushMode === 'quick-underline' && !effectiveEraseMode && (
                  <select
                    className="reading-evidence-select"
                    data-testid="select-quick-evidence-tag"
                    value={quickEvidenceTag}
                    onChange={(e) => setQuickEvidenceTag(e.target.value)}
                    aria-label="Nhãn dẫn chứng khi quét gạch chân"
                  >
                    <option value="">Không nhãn</option>
                    {DEFAULT_EVIDENCE_TAGS.map((tag) => (
                      <option key={tag} value={tag}>
                        Nhãn {tag}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <button
                type="button"
                className={`reading-mode-btn ${
                  effectiveEraseMode ? 'is-danger' : ''
                }`}
                data-testid="reading-tool-erase"
                onClick={() =>
                  setBrushMode((prev) => (prev === 'erase' ? 'select' : 'erase'))
                }
                title="Bấm vào từ đã đánh dấu để xóa"
              >
                <Eraser size={14} />
                <span>Xóa dấu</span>
              </button>

              {onEditPageContent && (
                <button
                  type="button"
                  className="reading-mode-btn is-edit-doc"
                  data-testid="btn-edit-reading-doc"
                  onClick={onEditPageContent}
                  title="Chỉnh sửa nội dung văn bản hoặc câu hỏi của trang này"
                >
                  <Edit3 size={14} />
                  <span>Sửa đề</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Document Title */}
        <header className="reading-doc-header">
          <h2 className="reading-doc-title" data-testid="reading-doc-title">
            {doc.title}
          </h2>
        </header>

        {/* Floating Selection Popover (Menu nổi khi bôi chữ) */}
        {pendingSelection && !isReadOnly && (
          <div
            className="reading-selection-popover"
            data-testid="reading-selection-popover"
            style={{
              left: `${pendingSelection.anchorX}px`,
              top: `${pendingSelection.anchorY}px`,
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {!showVocabInput ? (
              <div className="selection-popover-main">
                <div className="selection-popover-row">
                  {QUICK_HIGHLIGHT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className="popover-swatch-btn"
                      data-testid={`btn-popover-highlight-${hex.slice(1)}`}
                      style={{ backgroundColor: hex }}
                      title="Highlight màu này"
                      onClick={() =>
                        applyNewAnnotation({
                          start: pendingSelection.start,
                          end: pendingSelection.end,
                          kind: 'highlight',
                          color: hex,
                        })
                      }
                    />
                  ))}
                  <button
                    type="button"
                    className="popover-action-btn"
                    data-testid="btn-selection-highlight"
                    onClick={() =>
                      applyNewAnnotation({
                        start: pendingSelection.start,
                        end: pendingSelection.end,
                        kind: 'highlight',
                        color: effectiveHighlightColor,
                      })
                    }
                  >
                    <Highlighter size={14} />
                    <span>Highlight</span>
                  </button>

                  <button
                    type="button"
                    className="popover-action-btn"
                    data-testid="btn-selection-underline"
                    onClick={() =>
                      applyNewAnnotation({
                        start: pendingSelection.start,
                        end: pendingSelection.end,
                        kind: 'underline',
                        color: effectiveUnderlineColor,
                      })
                    }
                  >
                    <Underline size={14} />
                    <span>Gạch chân</span>
                  </button>

                  <button
                    type="button"
                    className="popover-action-btn is-vocab"
                    data-testid="btn-selection-vocab"
                    onClick={() => {
                      setShowVocabInput(true);
                      setVocabDraft('');
                    }}
                  >
                    <StickyNote size={14} />
                    <span>Note từ vựng</span>
                  </button>

                  <button
                    type="button"
                    className="popover-close-btn"
                    onClick={() => setPendingSelection(null)}
                    aria-label="Đóng menu"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="selection-popover-evidence-row">
                  <span className="evidence-row-label">Dẫn chứng:</span>
                  {DEFAULT_EVIDENCE_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="evidence-tag-btn"
                      data-testid={`btn-selection-evidence-${tag}`}
                      onClick={() =>
                        applyNewAnnotation({
                          start: pendingSelection.start,
                          end: pendingSelection.end,
                          kind: 'underline',
                          color: effectiveUnderlineColor,
                          evidenceLabel: tag,
                        })
                      }
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form
                className="selection-vocab-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!vocabDraft.trim()) return;
                  applyNewAnnotation({
                    start: pendingSelection.start,
                    end: pendingSelection.end,
                    kind: 'vocab',
                    color: '#7c3aed',
                    note: vocabDraft.trim(),
                  });
                }}
              >
                <div className="vocab-target-word">
                  Từ/cụm: <strong>“{pendingSelection.selectedText.slice(0, 45)}”</strong>
                </div>
                <div className="vocab-input-row">
                  <input
                    type="text"
                    className="vocab-note-input"
                    data-testid="input-vocab-note"
                    value={vocabDraft}
                    onChange={(e) => setVocabDraft(e.target.value)}
                    placeholder="Nhập nghĩa, phiên âm hoặc ghi chú..."
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="popover-action-btn is-primary"
                    data-testid="btn-save-vocab-note"
                    disabled={!vocabDraft.trim()}
                  >
                    <Check size={14} />
                    <span>Lưu</span>
                  </button>
                  <button
                    type="button"
                    className="popover-close-btn"
                    onClick={() => setShowVocabInput(false)}
                  >
                    <X size={14} />
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Selectable Passage / Intro Text Body */}
        {doc.body.trim().length > 0 && (
          <div
            ref={bodyRef}
            className="reading-passage-body"
            data-testid="reading-passage-body"
            style={{ fontSize: `${fontSizePx}px` }}
            onMouseUp={handlePassageMouseUp}
          >
            {paragraphs.map((para) =>
              para.isEmpty ? (
                <div key={para.index} className="reading-paragraph-gap" />
              ) : (
                <p key={para.index} className="reading-paragraph">
                  {para.segments.map((seg) => {
                    const hasAny = seg.allAnnotations.length > 0;
                    const inlineStyle: React.CSSProperties = {};
                    if (seg.highlight) {
                      inlineStyle.backgroundColor = `${seg.highlight.color}55`;
                    }
                    if (seg.underline) {
                      inlineStyle.textDecorationLine = 'underline';
                      inlineStyle.textDecorationColor = seg.underline.color;
                      inlineStyle.textDecorationThickness = '2.5px';
                      inlineStyle.textUnderlineOffset = '4px';
                    } else if (seg.vocab) {
                      inlineStyle.borderBottom = `2px dashed ${seg.vocab.color}`;
                    }

                    return (
                      <React.Fragment key={`${seg.start}-${seg.end}`}>
                        <span
                          data-char-start={seg.start}
                          data-char-end={seg.end}
                          className={`reading-segment ${
                            hasAny ? 'has-annotation' : ''
                          } ${seg.vocab ? 'has-vocab' : ''}`}
                          style={inlineStyle}
                          title={
                            seg.vocab?.note
                              ? `Từ vựng: ${seg.vocab.note}`
                              : undefined
                          }
                          onClick={(e) =>
                            handleSegmentClick(e, seg.allAnnotations)
                          }
                        >
                          {seg.text}
                        </span>

                        {seg.endingEvidence.map((ev) => (
                          <span
                            key={`ev-${ev.id}`}
                            data-ignore-offset="true"
                            className="reading-evidence-badge"
                            data-testid={`evidence-badge-${ev.evidenceLabel}`}
                            style={{
                              backgroundColor: ev.color,
                            }}
                            onClick={(e) => handleSegmentClick(e, [ev])}
                            title={`Dẫn chứng ${ev.evidenceLabel}`}
                          >
                            {ev.evidenceLabel}
                          </span>
                        ))}

                        {seg.endingVocab.map((vb) => (
                          <span
                            key={`vb-${vb.id}`}
                            data-ignore-offset="true"
                            className="reading-vocab-badge"
                            data-testid="vocab-inline-badge"
                            onClick={(e) => handleSegmentClick(e, [vb])}
                            title={vb.note || 'Ghi chú từ vựng'}
                          >
                            <StickyNote size={12} />
                            {vb.note && (
                              <span className="vocab-inline-preview">
                                {vb.note}
                              </span>
                            )}
                          </span>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </p>
              )
            )}
          </div>
        )}

        {/* Active Inspected Annotation Inspector Card */}
        {inspectedAnnotation && (
          <div
            className="reading-inspector-bar"
            data-testid="reading-annotation-inspector"
          >
            <div className="inspector-quote">
              <strong>
                “{doc.body
                  .slice(inspectedAnnotation.start, inspectedAnnotation.end)
                  .slice(0, 60)}”
              </strong>
              {inspectedAnnotation.evidenceLabel && (
                <span className="inspector-tag">
                  Dẫn chứng {inspectedAnnotation.evidenceLabel}
                </span>
              )}
            </div>

            {inspectedAnnotation.kind === 'vocab' && (
              <div className="inspector-note-edit">
                {!isReadOnly ? (
                  <>
                    <input
                      type="text"
                      className="vocab-note-input"
                      value={editingNoteDraft}
                      onChange={(e) => setEditingNoteDraft(e.target.value)}
                      placeholder="Ghi chú từ vựng..."
                    />
                    <button
                      type="button"
                      className="popover-action-btn is-primary"
                      onClick={() => {
                        onUpsertAnnotation({
                          ...inspectedAnnotation,
                          note: editingNoteDraft.trim(),
                        });
                        setActiveAnnotationId(null);
                      }}
                    >
                      <Check size={13} />
                      <span>Cập nhật</span>
                    </button>
                  </>
                ) : (
                  <span className="inspector-readonly-note">
                    {inspectedAnnotation.note}
                  </span>
                )}
              </div>
            )}

            <div className="inspector-actions">
              {!isReadOnly && (
                <button
                  type="button"
                  className="popover-action-btn is-danger"
                  data-testid="btn-remove-annotation"
                  onClick={() => {
                    onDeleteAnnotation(inspectedAnnotation.id);
                    setActiveAnnotationId(null);
                  }}
                >
                  <Trash2 size={13} />
                  <span>Xóa đánh dấu</span>
                </button>
              )}
              <button
                type="button"
                className="popover-close-btn"
                onClick={() => setActiveAnnotationId(null)}
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Interactive Questions & Answer Inputs (for Questions Page) */}
        {doc.questions && doc.questions.length > 0 && (
          <section
            className="reading-questions-list"
            data-testid="reading-questions-list"
          >
            {doc.questions.map((q) => {
              const answerVal = questionAnswers[q.id] ?? '';
              return (
                <div
                  key={q.id}
                  className="reading-question-card"
                  data-testid={`reading-question-card-${q.numberLabel}`}
                >
                  <label
                    className="reading-question-prompt"
                    htmlFor={`q-input-${page.id}-${q.id}`}
                    style={{ fontSize: `${Math.max(15, fontSizePx - 1)}px` }}
                  >
                    <span className="question-num-chip">{q.numberLabel}</span>
                    <span>{q.prompt}</span>
                  </label>
                  <textarea
                    id={`q-input-${page.id}-${q.id}`}
                    className="reading-question-textarea"
                    data-testid={`question-answer-${q.numberLabel}`}
                    rows={2}
                    disabled={isReadOnly}
                    value={answerVal}
                    style={{ fontSize: `${Math.max(14, fontSizePx - 2)}px` }}
                    placeholder={
                      isReadOnly
                        ? 'Chưa có câu trả lời'
                        : `Nhập câu trả lời cho ${q.numberLabel}...`
                    }
                    onFocus={() => onFocusPane?.()}
                    onChange={(e) =>
                      onUpdateQuestionAnswerLive(q.id, e.target.value)
                    }
                    onBlur={() => onFlushPendingGesture()}
                  />
                </div>
              );
            })}
          </section>
        )}

        {/* Summary Tray: Saved Vocabulary Notes & Underlined Evidence */}
        {(vocabList.length > 0 || evidenceList.length > 0) && (
          <footer
            className="reading-summary-panel"
            data-testid="reading-summary-panel"
          >
            {vocabList.length > 0 && (
              <div className="reading-summary-block">
                <h4>
                  <StickyNote size={14} />
                  <span>Sổ từ vựng đã gắn ({vocabList.length})</span>
                </h4>
                <div className="reading-vocab-chips">
                  {vocabList.map((v) => (
                    <div
                      key={v.id}
                      className="vocab-summary-chip"
                      data-testid="vocab-summary-item"
                    >
                      <strong>
                        {doc.body.slice(v.start, v.end).replace(/\s+/g, ' ')}
                      </strong>
                      {v.note && <span>: {v.note}</span>}
                      {!isReadOnly && (
                        <button
                          type="button"
                          className="chip-remove-btn"
                          onClick={() => onDeleteAnnotation(v.id)}
                          aria-label="Xóa note từ vựng"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {evidenceList.length > 0 && (
              <div className="reading-summary-block">
                <h4>
                  <Underline size={14} />
                  <span>Dẫn chứng đã gạch chân ({evidenceList.length})</span>
                </h4>
                <div className="reading-evidence-chips">
                  {evidenceList.map((ev) => (
                    <div
                      key={ev.id}
                      className="evidence-summary-chip"
                      data-testid={`evidence-summary-${ev.evidenceLabel}`}
                    >
                      <span
                        className="evidence-chip-tag"
                        style={{ backgroundColor: ev.color }}
                      >
                        {ev.evidenceLabel}
                      </span>
                      <span className="evidence-chip-quote">
                        “{doc.body.slice(ev.start, ev.end).slice(0, 70)}”
                      </span>
                      {!isReadOnly && (
                        <button
                          type="button"
                          className="chip-remove-btn"
                          onClick={() => onDeleteAnnotation(ev.id)}
                          aria-label="Xóa dẫn chứng"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </footer>
        )}

        {/* Remote / Teacher Laser Pointer Overlay */}
        {showLaserDot && (
          <div
            className="laser-dot-overlay"
            style={{
              left: `${(laserPointer.x / page.naturalWidth) * 100}%`,
              top: `${(laserPointer.y / page.naturalHeight) * 100}%`,
            }}
          />
        )}
      </div>
    </div>
  );
};
