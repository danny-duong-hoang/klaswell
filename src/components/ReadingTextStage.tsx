import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Edit3,
  Eraser,
  Highlighter,
  MousePointer,
  Pencil,
  StickyNote,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { COLOUR_PALETTE } from '../constants';
import type {
  ColourOption,
  LaserPointerState,
  RemoteCursorItem,
  TextAnnotationItem,
  ToolType,
  WorkSnapshot,
  WorksheetPage,
} from '../types';
import { RemoteCursorsOverlay } from './RemoteCursorsOverlay';
import {
  buildAnnotatedParagraphs,
  getAnnotationTargetKey,
  getDocumentTargetText,
  resolveDomRangeToBodyOffsets,
  trimSelectionOffsets,
} from '../utils/readingTextLogic';
import { isVeryDarkColor } from '../utils/colorUtils';

type ReadingBrushMode =
  | 'select'
  | 'quick-highlight'
  | 'quick-underline'
  | 'erase';

interface PendingSelectionState {
  targetId: string;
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
  ctrlWheelZoom?: boolean;
  onWheelZoomStep?: (direction: 1 | -1) => void;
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
  remoteCursorsEnabled?: boolean;
  cursorBoardKey?: string;
  selfParticipantId?: string | null;
  subscribeCursors?: (cb: () => void) => () => void;
  getCursorsSnapshot?: () => Record<string, RemoteCursorItem>;
  onCursorMove?: (state: {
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
const UNDERLINE_SWATCHES = [
  '#1d4ed8', // Blue
  '#dc2626', // Red
  '#0f172a', // Dark slate
  '#059669', // Green
  '#9333ea', // Purple
];

export const ReadingTextStage: React.FC<ReadingTextStageProps> = ({
  page,
  paneLabel,
  isFocusedPane = true,
  onFocusPane,
  selectedColour,
  activeGlobalTool,
  zoomFactor,
  ctrlWheelZoom = true,
  onWheelZoomStep,
  snapshot,
  onUpsertAnnotation,
  onDeleteAnnotation,
  onUpdateQuestionAnswerLive,
  onFlushPendingGesture,
  isReadOnly = false,
  isLaserMode = false,
  laserPointer = null,
  onLaserMove,
  remoteCursorsEnabled = false,
  cursorBoardKey = '',
  selfParticipantId = null,
  subscribeCursors,
  getCursorsSnapshot,
  onCursorMove,
  onEditPageContent,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const [brushMode, setBrushMode] = useState<ReadingBrushMode>('select');
  const [quickEvidenceTag, setQuickEvidenceTag] = useState<string>('Q1');
  const [pendingSelection, setPendingSelection] =
    useState<PendingSelectionState | null>(null);
  const [showVocabInput, setShowVocabInput] = useState<boolean>(false);
  const [vocabDraft, setVocabDraft] = useState<string>('');
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(
    null
  );
  const [flashingAnnotationId, setFlashingAnnotationId] = useState<
    string | null
  >(null);
  const [editingNoteDraft, setEditingNoteDraft] = useState<string>('');

  const doc = useMemo(
    () =>
      page.textDoc ?? {
        kind: 'passage' as const,
        title: page.name,
        body: '',
      },
    [page.textDoc, page.name]
  );

  const annotations = useMemo(
    () => snapshot.textAnnotations ?? [],
    [snapshot.textAnnotations]
  );
  const questionAnswers = snapshot.questionAnswers ?? {};

  const annotationsByTarget = useMemo(() => {
    const map = new Map<string, TextAnnotationItem[]>();
    for (const ann of annotations) {
      const key = getAnnotationTargetKey(ann);
      const bucket = map.get(key);
      if (bucket) bucket.push(ann);
      else map.set(key, [ann]);
    }
    return map;
  }, [annotations]);

  const bodyParagraphs = useMemo(
    () =>
      buildAnnotatedParagraphs(
        doc.body,
        annotationsByTarget.get('body') ?? []
      ),
    [doc.body, annotationsByTarget]
  );

  const questionParagraphsMap = useMemo(() => {
    const result = new Map<string, ReturnType<typeof buildAnnotatedParagraphs>>();
    for (const q of doc.questions ?? []) {
      const targetId = `question:${q.id}`;
      result.set(
        q.id,
        buildAnnotatedParagraphs(
          q.prompt,
          annotationsByTarget.get(targetId) ?? []
        )
      );
    }
    return result;
  }, [doc.questions, annotationsByTarget]);

  const effectiveEraseMode =
    !isReadOnly && (brushMode === 'erase' || activeGlobalTool === 'eraser');

  // Prefer warm highlight colour if global selectedColour is dark black/grey
  const effectiveHighlightColor = useMemo(() => {
    if (
      selectedColour.id === 'grey' ||
      isVeryDarkColor(selectedColour.swatchHex)
    ) {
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

  useEffect(() => {
    const viewportEl = viewportRef.current;
    if (!viewportEl || !ctrlWheelZoom || !onWheelZoomStep) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.deltaY === 0) return;
      onFocusPane?.();
      onWheelZoomStep(e.deltaY < 0 ? 1 : -1);
    };

    viewportEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewportEl.removeEventListener('wheel', handleWheel);
  }, [ctrlWheelZoom, onWheelZoomStep, onFocusPane]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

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
      targetId: string;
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
        ...(params.targetId !== 'body' ? { targetId: params.targetId } : {}),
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

  const handleTargetMouseUp = (targetId: string, containerEl: HTMLElement) => {
    onFocusPane?.();
    if (isReadOnly || isLaserMode || effectiveEraseMode) return;

    const cardEl = cardRef.current;
    const sel = window.getSelection();
    if (!cardEl || !sel || sel.rangeCount === 0 || sel.isCollapsed) {
      return;
    }

    const range = sel.getRangeAt(0);
    const rawOffsets = resolveDomRangeToBodyOffsets(containerEl, range);
    if (!rawOffsets) return;

    const sourceText = getDocumentTargetText(doc, targetId);
    const trimmed = trimSelectionOffsets(
      sourceText,
      rawOffsets.start,
      rawOffsets.end
    );
    if (!trimmed) return;

    // Continuous Quick Brush Modes apply immediately!
    if (brushMode === 'quick-highlight') {
      applyNewAnnotation({
        targetId,
        start: trimmed.start,
        end: trimmed.end,
        kind: 'highlight',
        color: effectiveHighlightColor,
      });
      return;
    }

    if (brushMode === 'quick-underline') {
      applyNewAnnotation({
        targetId,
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
    const relY = Math.max(58, rect.top - cardRect.top - 10);

    setActiveAnnotationId(null);
    setShowVocabInput(false);
    setVocabDraft('');
    setPendingSelection({
      targetId,
      start: trimmed.start,
      end: trimmed.end,
      selectedText: sourceText.slice(trimmed.start, trimmed.end),
      anchorX: relX,
      anchorY: relY,
    });
  };

  const clearFlashGlow = useCallback(() => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    setFlashingAnnotationId(null);
  }, []);

  const triggerFlashGlow = useCallback((annotationId: string) => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    setFlashingAnnotationId(annotationId);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashingAnnotationId((prev) => (prev === annotationId ? null : prev));
      flashTimerRef.current = null;
    }, 2400);

    // Scroll first matching segment cleanly into center view
    window.requestAnimationFrame(() => {
      const cardEl = cardRef.current;
      if (!cardEl) return;
      const segments = cardEl.querySelectorAll<HTMLElement>(
        '[data-annotation-ids]'
      );
      for (const el of segments) {
        const ids = (el.dataset.annotationIds || '').split(/\s+/);
        if (ids.includes(annotationId)) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
    });
  }, []);

  const handleFocusAndEditAnnotation = useCallback(
    (ann: TextAnnotationItem) => {
      setPendingSelection(null);
      setActiveAnnotationId(ann.id);
      setEditingNoteDraft(ann.note ?? '');
      triggerFlashGlow(ann.id);
    },
    [triggerFlashGlow]
  );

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
    setActiveAnnotationId((prev) => {
      const next = prev === topAnn.id ? null : topAnn.id;
      if (next) {
        triggerFlashGlow(next);
      }
      return next;
    });
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const wantsLaser = isLaserMode && Boolean(onLaserMove);
    const wantsCursor = !wantsLaser && remoteCursorsEnabled && Boolean(onCursorMove);
    if ((!wantsLaser && !wantsCursor) || !cardRef.current) return;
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
    if (wantsLaser && onLaserMove) {
      onLaserMove({
        active: true,
        pageId: page.id,
        x: nx,
        y: ny,
      });
    } else if (wantsCursor && onCursorMove) {
      onCursorMove({
        active: true,
        pageId: page.id,
        x: nx,
        y: ny,
      });
    }
  };

  const handleCardPointerLeave = () => {
    if (isLaserMode && onLaserMove) {
      onLaserMove({
        active: false,
        pageId: page.id,
        x: 0,
        y: 0,
      });
    }
    if (remoteCursorsEnabled && onCursorMove) {
      onCursorMove({
        active: false,
        pageId: page.id,
        x: 0,
        y: 0,
      });
    }
  };

  const getTargetDisplayLabel = useCallback(
    (ann: TextAnnotationItem): string => {
      const targetKey = getAnnotationTargetKey(ann);
      if (targetKey.startsWith('question:')) {
        const qId = targetKey.slice('question:'.length);
        const match = doc.questions?.find((q) => q.id === qId);
        return match?.numberLabel ?? 'Câu hỏi';
      }
      return 'Bài đọc';
    },
    [doc.questions]
  );

  const fontSizePx = Math.round(
    Math.max(10, Math.min(44, 18 * zoomFactor))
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

  const renderAnnotatedParagraphs = (
    paragraphs: ReturnType<typeof buildAnnotatedParagraphs>,
    keyPrefix: string
  ) =>
    paragraphs.map((para) =>
      para.isEmpty ? (
        <div key={`${keyPrefix}-gap-${para.index}`} className="reading-paragraph-gap" />
      ) : (
        <p key={`${keyPrefix}-p-${para.index}`} className="reading-paragraph">
          {para.segments.map((seg) => {
            const hasAny = seg.allAnnotations.length > 0;
            const isSelectedForEdit = Boolean(
              activeAnnotationId &&
                seg.allAnnotations.some((a) => a.id === activeAnnotationId)
            );
            const isFlashing = Boolean(
              flashingAnnotationId &&
                seg.allAnnotations.some((a) => a.id === flashingAnnotationId)
            );

            // Multi-channel orthogonal CSS styling so Highlight + Evidence Underline + Vocab Note
            // NEVER visually overwrite each other even when overlapping on exact same words:
            //  1) Highlight -> backgroundColor fill
            //  2) Underline / Evidence -> solid crisp inset underline hugging letters (box-shadow)
            //  3) Vocab Note -> violet wavy underline positioned on lower offset track + tiny corner dot
            const inlineStyle: React.CSSProperties = {};
            if (seg.highlight) {
              inlineStyle.backgroundColor = `${seg.highlight.color}55`;
            }
            if (seg.underline) {
              inlineStyle.boxShadow = `inset 0 -2.5px 0 ${seg.underline.color}`;
              inlineStyle.paddingBottom = '2px';
            }
            if (seg.vocab) {
              inlineStyle.textDecorationLine = 'underline';
              inlineStyle.textDecorationStyle = 'wavy';
              inlineStyle.textDecorationColor = seg.vocab.color;
              inlineStyle.textDecorationThickness = '1.8px';
              inlineStyle.textUnderlineOffset = seg.underline ? '6px' : '4px';
            }

            const tooltipParts: string[] = [];
            if (seg.vocab?.note) {
              tooltipParts.push(`Từ vựng: ${seg.vocab.note}`);
            }
            if (seg.underline?.evidenceLabel) {
              tooltipParts.push(`Dẫn chứng ${seg.underline.evidenceLabel}`);
            }
            if (seg.highlight) {
              tooltipParts.push('Highlight');
            }

            return (
              <React.Fragment key={`${keyPrefix}-${seg.start}-${seg.end}`}>
                <span
                  data-char-start={seg.start}
                  data-char-end={seg.end}
                  data-annotation-ids={
                    hasAny
                      ? seg.allAnnotations.map((a) => a.id).join(' ')
                      : undefined
                  }
                  data-flashing={isFlashing ? 'true' : undefined}
                  className={`reading-segment ${
                    hasAny ? 'has-annotation' : ''
                  } ${seg.underline ? 'has-underline' : ''} ${
                    seg.vocab ? 'has-vocab' : ''
                  } ${isSelectedForEdit ? 'is-inspected' : ''} ${
                    isFlashing ? 'is-flashing-glow' : ''
                  }`}
                  style={inlineStyle}
                  title={
                    tooltipParts.length > 0
                      ? tooltipParts.join(' • ')
                      : undefined
                  }
                  onClick={(e) => handleSegmentClick(e, seg.allAnnotations)}
                >
                  {seg.text}
                </span>

                {seg.endingEvidence.map((ev) => (
                  <span
                    key={`ev-${ev.id}`}
                    data-ignore-offset="true"
                    className={`reading-evidence-badge ${
                      flashingAnnotationId === ev.id ? 'is-flashing-glow' : ''
                    }`}
                    data-testid={`evidence-badge-${ev.evidenceLabel}`}
                    style={{
                      backgroundColor: ev.color,
                    }}
                    onClick={(e) => handleSegmentClick(e, [ev])}
                    title={`Dẫn chứng ${ev.evidenceLabel} (bấm để sửa/xóa)`}
                  >
                    {ev.evidenceLabel}
                  </span>
                ))}

                {seg.endingVocab.map((vb) => (
                  <span
                    key={`vb-${vb.id}`}
                    data-ignore-offset="true"
                    className={`reading-vocab-dot-marker ${
                      flashingAnnotationId === vb.id ? 'is-flashing-glow' : ''
                    }`}
                    data-testid="vocab-dot-marker"
                    style={{ backgroundColor: vb.color }}
                    onClick={(e) => handleSegmentClick(e, [vb])}
                    title={
                      vb.note
                        ? `Từ vựng: ${vb.note} (bấm để sửa)`
                        : 'Ghi chú từ vựng (bấm để sửa)'
                    }
                    aria-label={
                      vb.note ? `Từ vựng: ${vb.note}` : 'Ghi chú từ vựng'
                    }
                  />
                ))}
              </React.Fragment>
            );
          })}
        </p>
      )
    );

  return (
    <div
      ref={viewportRef}
      className={`stage-viewport reading-stage-viewport ${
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
        {/* Top Reading Toolbar Strip */}
        <div className="reading-card-topbar">
          <div className="reading-topbar-left">
            {paneLabel && (
              <span
                className={`reading-pane-pill ${
                  isFocusedPane ? 'is-focused' : ''
                }`}
              >
                {paneLabel}
              </span>
            )}
            <div className="reading-doc-badge">
              <BookMarked size={15} />
              <span>
                {doc.kind === 'questions'
                  ? 'Câu hỏi đọc hiểu'
                  : 'Bài đọc tương tác'}
              </span>
            </div>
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
                title="Quét chọn chữ trên bài đọc hoặc câu hỏi để mở menu nổi"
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
          <h2
            className="reading-doc-title"
            data-testid="reading-doc-title"
            style={{ fontSize: `${Math.round(fontSizePx * 1.28)}px` }}
          >
            {doc.title}
          </h2>
        </header>

        {/* Floating Selection Popover (Menu nổi khi bôi chữ ở cả Bài đọc & Câu hỏi) */}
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
                          targetId: pendingSelection.targetId,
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
                        targetId: pendingSelection.targetId,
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
                        targetId: pendingSelection.targetId,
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
                          targetId: pendingSelection.targetId,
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
                    targetId: pendingSelection.targetId,
                    start: pendingSelection.start,
                    end: pendingSelection.end,
                    kind: 'vocab',
                    color: '#7c3aed',
                    note: vocabDraft.trim(),
                  });
                }}
              >
                <div className="vocab-target-word">
                  Từ/cụm:{' '}
                  <strong>
                    “{pendingSelection.selectedText.slice(0, 45)}”
                  </strong>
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
            className="reading-passage-body"
            data-testid="reading-passage-body"
            style={{ fontSize: `${fontSizePx}px` }}
            onMouseUp={(e) => handleTargetMouseUp('body', e.currentTarget)}
          >
            {renderAnnotatedParagraphs(bodyParagraphs, 'body')}
          </div>
        )}

        {/* Interactive Questions & Answer Inputs (Question prompts ALSO support full text annotation!) */}
        {doc.questions && doc.questions.length > 0 && (
          <section
            className="reading-questions-list"
            data-testid="reading-questions-list"
          >
            {doc.questions.map((q) => {
              const answerVal = questionAnswers[q.id] ?? '';
              const qTargetId = `question:${q.id}`;
              const qParagraphs = questionParagraphsMap.get(q.id) ?? [];
              return (
                <div
                  key={q.id}
                  className="reading-question-card"
                  data-testid={`reading-question-card-${q.numberLabel}`}
                >
                  <div
                    className="reading-question-prompt"
                    style={{ fontSize: `${Math.max(15, fontSizePx - 1)}px` }}
                  >
                    <label
                      className="question-num-chip"
                      htmlFor={`q-input-${page.id}-${q.id}`}
                    >
                      {q.numberLabel}
                    </label>
                    <div
                      className="reading-question-text"
                      data-testid={`reading-question-text-${q.numberLabel}`}
                      onMouseUp={(e) =>
                        handleTargetMouseUp(qTargetId, e.currentTarget)
                      }
                    >
                      {renderAnnotatedParagraphs(
                        qParagraphs,
                        `q-${q.numberLabel}`
                      )}
                    </div>
                  </div>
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

        {/* Active Inspected Annotation Inspector / Editor (sticky so always reachable after clicking Summary chips) */}
        {inspectedAnnotation && (
          <div
            className="reading-inspector-bar"
            data-testid="reading-annotation-inspector"
          >
            <div className="inspector-quote">
              <span className="inspector-source-pill">
                {getTargetDisplayLabel(inspectedAnnotation)}
              </span>
              <strong>
                “
                {getDocumentTargetText(
                  doc,
                  getAnnotationTargetKey(inspectedAnnotation)
                )
                  .slice(inspectedAnnotation.start, inspectedAnnotation.end)
                  .slice(0, 60)}
                ”
              </strong>
              {inspectedAnnotation.evidenceLabel && (
                <span className="inspector-tag">
                  Dẫn chứng {inspectedAnnotation.evidenceLabel}
                </span>
              )}
            </div>

            {!isReadOnly && (
              <div className="inspector-edit-controls">
                {/* Color Swatches */}
                <div className="inspector-swatches">
                  {(inspectedAnnotation.kind === 'underline'
                    ? UNDERLINE_SWATCHES
                    : QUICK_HIGHLIGHT_SWATCHES
                  ).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className={`inspector-swatch-btn ${
                        inspectedAnnotation.color.toLowerCase() ===
                        hex.toLowerCase()
                          ? 'is-selected'
                          : ''
                      }`}
                      style={{ backgroundColor: hex }}
                      title="Đổi màu đánh dấu"
                      onClick={() => {
                        onUpsertAnnotation({
                          ...inspectedAnnotation,
                          color: hex,
                        });
                        triggerFlashGlow(inspectedAnnotation.id);
                      }}
                    />
                  ))}
                </div>

                {/* Evidence tag editor for underline/evidence */}
                {inspectedAnnotation.kind === 'underline' && (
                  <select
                    className="reading-evidence-select"
                    data-testid="inspector-evidence-select"
                    value={inspectedAnnotation.evidenceLabel ?? ''}
                    onChange={(e) => {
                      onUpsertAnnotation({
                        ...inspectedAnnotation,
                        evidenceLabel: e.target.value || undefined,
                      });
                      triggerFlashGlow(inspectedAnnotation.id);
                    }}
                    aria-label="Đổi nhãn dẫn chứng"
                  >
                    <option value="">Chỉ gạch chân</option>
                    {DEFAULT_EVIDENCE_TAGS.map((tag) => (
                      <option key={tag} value={tag}>
                        Dẫn chứng {tag}
                      </option>
                    ))}
                  </select>
                )}

                {/* Note editor (always available for vocab, and optional memo for evidence/highlight) */}
                <form
                  className="inspector-note-edit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onUpsertAnnotation({
                      ...inspectedAnnotation,
                      note: editingNoteDraft.trim() || undefined,
                    });
                    clearFlashGlow();
                    setActiveAnnotationId(null);
                  }}
                >
                  <input
                    type="text"
                    className="vocab-note-input"
                    data-testid="inspector-note-input"
                    value={editingNoteDraft}
                    onChange={(e) => setEditingNoteDraft(e.target.value)}
                    placeholder={
                      inspectedAnnotation.kind === 'vocab'
                        ? 'Sửa ghi chú từ vựng...'
                        : 'Thêm ghi chú / giải thích (tùy chọn)...'
                    }
                  />
                  <button
                    type="submit"
                    className="popover-action-btn is-primary"
                    data-testid="btn-update-annotation"
                  >
                    <Check size={13} />
                    <span>Lưu sửa</span>
                  </button>
                </form>
              </div>
            )}

            {isReadOnly && inspectedAnnotation.note && (
              <span className="inspector-readonly-note">
                {inspectedAnnotation.note}
              </span>
            )}

            <div className="inspector-actions">
              <button
                type="button"
                className="popover-action-btn is-subtle-locate"
                data-testid="btn-locate-annotation"
                onClick={() => triggerFlashGlow(inspectedAnnotation.id)}
                title="Phát sáng vị trí trong bài"
              >
                <span>Tìm vị trí</span>
              </button>
              {!isReadOnly && (
                <button
                  type="button"
                  className="popover-action-btn is-danger"
                  data-testid="btn-remove-annotation"
                  onClick={() => {
                    onDeleteAnnotation(inspectedAnnotation.id);
                    clearFlashGlow();
                    setActiveAnnotationId(null);
                  }}
                >
                  <Trash2 size={13} />
                  <span>Xóa dấu</span>
                </button>
              )}
              <button
                type="button"
                className="popover-close-btn"
                onClick={() => {
                  clearFlashGlow();
                  setActiveAnnotationId(null);
                }}
                aria-label="Đóng thanh chỉnh sửa"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Summary Tray: Clickable Vocab & Evidence Chips (click -> scroll & glow + open editor!) */}
        {(vocabList.length > 0 || evidenceList.length > 0) && (
          <footer
            className="reading-summary-panel"
            data-testid="reading-summary-panel"
          >
            {vocabList.length > 0 && (
              <div className="reading-summary-block">
                <h4>
                  <StickyNote size={14} />
                  <span>
                    Sổ từ vựng đã gắn ({vocabList.length}) — bấm để xem & sửa
                  </span>
                </h4>
                <div className="reading-vocab-chips">
                  {vocabList.map((v) => {
                    const sourceText = getDocumentTargetText(
                      doc,
                      getAnnotationTargetKey(v)
                    );
                    const quote = sourceText
                      .slice(v.start, v.end)
                      .replace(/\s+/g, ' ');
                    const targetLabel = getTargetDisplayLabel(v);
                    const isSelected = activeAnnotationId === v.id;
                    return (
                      <div
                        key={v.id}
                        role="button"
                        tabIndex={0}
                        className={`vocab-summary-chip is-clickable ${
                          isSelected ? 'is-selected' : ''
                        }`}
                        data-testid="vocab-summary-item"
                        onClick={() => handleFocusAndEditAnnotation(v)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleFocusAndEditAnnotation(v);
                          }
                        }}
                        title="Bấm để phát sáng vị trí trong bài & chỉnh sửa note"
                      >
                        {targetLabel !== 'Bài đọc' && (
                          <span className="summary-source-tag">
                            {targetLabel}
                          </span>
                        )}
                        <strong>{quote}</strong>
                        {v.note && <span>: {v.note}</span>}
                        {!isReadOnly && (
                          <Pencil size={11} className="chip-edit-icon" />
                        )}
                        {!isReadOnly && (
                          <button
                            type="button"
                            className="chip-remove-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteAnnotation(v.id);
                              if (activeAnnotationId === v.id) {
                                setActiveAnnotationId(null);
                              }
                            }}
                            aria-label="Xóa note từ vựng"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {evidenceList.length > 0 && (
              <div className="reading-summary-block">
                <h4>
                  <Underline size={14} />
                  <span>
                    Dẫn chứng đã gạch chân ({evidenceList.length}) — bấm để xem
                    & sửa
                  </span>
                </h4>
                <div className="reading-evidence-chips">
                  {evidenceList.map((ev) => {
                    const sourceText = getDocumentTargetText(
                      doc,
                      getAnnotationTargetKey(ev)
                    );
                    const quote = sourceText.slice(ev.start, ev.end).slice(0, 70);
                    const targetLabel = getTargetDisplayLabel(ev);
                    const isSelected = activeAnnotationId === ev.id;
                    return (
                      <div
                        key={ev.id}
                        role="button"
                        tabIndex={0}
                        className={`evidence-summary-chip is-clickable ${
                          isSelected ? 'is-selected' : ''
                        }`}
                        data-testid={`evidence-summary-${ev.evidenceLabel}`}
                        onClick={() => handleFocusAndEditAnnotation(ev)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleFocusAndEditAnnotation(ev);
                          }
                        }}
                        title="Bấm để phát sáng vị trí trong bài & chỉnh sửa dẫn chứng"
                      >
                        <span
                          className="evidence-chip-tag"
                          style={{ backgroundColor: ev.color }}
                        >
                          {ev.evidenceLabel}
                        </span>
                        {targetLabel !== 'Bài đọc' && (
                          <span className="summary-source-tag">
                            {targetLabel}
                          </span>
                        )}
                        <span className="evidence-chip-quote">“{quote}”</span>
                        {ev.note && (
                          <span className="evidence-chip-note">
                            — {ev.note}
                          </span>
                        )}
                        {!isReadOnly && (
                          <Pencil size={11} className="chip-edit-icon" />
                        )}
                        {!isReadOnly && (
                          <button
                            type="button"
                            className="chip-remove-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteAnnotation(ev.id);
                              if (activeAnnotationId === ev.id) {
                                setActiveAnnotationId(null);
                              }
                            }}
                            aria-label="Xóa dẫn chứng"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    );
                  })}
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

        {/* Isolated Live Remote Cursors Overlay */}
        <RemoteCursorsOverlay
          enabled={remoteCursorsEnabled}
          boardKey={cursorBoardKey}
          pageId={page.id}
          naturalWidth={page.naturalWidth}
          naturalHeight={page.naturalHeight}
          selfParticipantId={selfParticipantId}
          subscribeCursors={subscribeCursors}
          getCursorsSnapshot={getCursorsSnapshot}
        />
      </div>
    </div>
  );
};
