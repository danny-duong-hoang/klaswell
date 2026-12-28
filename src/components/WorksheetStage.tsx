import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Italic,
  Minus,
  Pencil,
  Pin,
  Plus,
  StickyNote,
  Trash2,
  Underline,
  WrapText,
  X,
} from 'lucide-react';
import {
  COLOUR_PALETTE,
  HIGHLIGHTER_OPACITY,
  WORKSHEET_FONT_FAMILY,
  WORKSHEET_FONT_WEIGHT,
  WORKSHEET_LINE_HEIGHT,
  toNaturalSize,
} from '../constants';
import type {
  ColourOption,
  LaserPointerState,
  LineItem,
  PinNoteItem,
  Point,
  RemoteCursorItem,
  StampItem,
  StampKind,
  StrokeItem,
  TextAlign,
  TextItem,
  ToolType,
  WorkSnapshot,
  WorksheetPage,
} from '../types';
import { RemoteCursorsOverlay } from './RemoteCursorsOverlay';
import {
  clampPointToWorksheet,
  clientToNaturalPoint,
  constrainPointToAxis,
  drawSingleStroke,
  getTickPoints,
  renderStrokesLayer,
  type LockedAxis,
} from '../utils/canvasRender';
import {
  MAX_TEXT_LINE_HEIGHT,
  MIN_TEXT_BOX_WIDTH,
  MIN_TEXT_LINE_HEIGHT,
  TEXT_LINE_HEIGHT_PRESETS,
  applyColorToTextRange,
  clampTextBoxWidth,
  computeAutoMaxTextBoxWidth,
  getColorAtTextOffset,
  getTextColorSegments,
  normalizeTextLineHeight,
  shiftTextColorSpansOnEdit,
} from '../utils/textLayout';
import { buildCustomColourOption, normalizeHex } from '../utils/colorUtils';

export type SelectedEntity =
  | { kind: 'text'; id: string }
  | { kind: 'line'; id: string }
  | { kind: 'stamp'; id: string }
  | null;

interface WorksheetStageProps {
  page: WorksheetPage;
  paneLabel?: string;
  isFocusedPane?: boolean;
  onFocusPane?: () => void;
  activeTool: ToolType;
  selectedColour: ColourOption;
  logicalBrushSize: number;
  logicalLineWidth: number;
  logicalStampSize: number;
  logicalTextSize: number;
  textLineHeight?: number;
  onChangeDefaultTextLineHeight?: (nextLineHeight: number) => void;
  recentCustomColours?: ColourOption[];
  onCommitCustomColour?: (colour: ColourOption) => void;
  activeTextSelection?: { textId: string; start: number; end: number } | null;
  onTextSelectionChange?: (
    selection: { textId: string; start: number; end: number } | null
  ) => void;
  activeTextTypingColor?: string | null;
  onChangeActiveTextTypingColor?: (color: string | null) => void;
  zoomFactor: number;
  snapshot: WorkSnapshot;
  selectedEntity: SelectedEntity;
  editingTextId: string | null;
  onSelectEntity: (entity: SelectedEntity) => void;
  onEditTextId: (id: string | null) => void;
  onBeginGesture: () => void;
  onFlushPendingGesture: () => void;
  onAddStroke: (stroke: StrokeItem) => void;
  onAddLine: (line: LineItem) => void;
  onUpdateLineLive: (id: string, updater: (line: LineItem) => LineItem) => void;
  onDeleteLine: (id: string) => void;
  onAddStamp: (stamp: StampItem) => void;
  onUpdateStampLive: (id: string, updater: (stamp: StampItem) => StampItem) => void;
  onCommitStampChange: (id: string, updater: (stamp: StampItem) => StampItem) => void;
  onDeleteStamp: (id: string) => void;
  onCreateTextDraft: (item: TextItem) => void;
  onUpdateTextLive: (id: string, updater: (item: TextItem) => TextItem) => void;
  onCommitTextChange: (id: string, updater: (item: TextItem) => TextItem) => void;
  onDeleteText: (id: string) => void;
  onUpsertPinNote: (pin: PinNoteItem) => void;
  onUpdatePinNoteLive: (id: string, updater: (prev: PinNoteItem) => PinNoteItem) => void;
  onDeletePinNote: (id: string) => void;
  ctrlWheelZoom: boolean;
  shiftAxisLock: boolean;
  onWheelZoomStep: (direction: 1 | -1) => void;
  onCanvasHoverChange?: (hovered: boolean) => void;
  isReadOnly?: boolean;
  notesOnlyMode?: boolean;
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
}

interface DragTextState {
  id: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  initialX: number;
  initialY: number;
  boxWidth?: number;
  hasMoved: boolean;
  wasAlreadySelected: boolean;
}

interface ResizeTextState {
  id: string;
  pointerId: number;
  startClientX: number;
  initialWidth: number;
  x: number;
}

interface DragLineState {
  id: string;
  mode: 'move' | 'p1' | 'p2';
  pointerId: number;
  startNat: Point;
  initialLine: LineItem;
  hasMoved: boolean;
}

interface DragStampState {
  id: string;
  pointerId: number;
  startNat: Point;
  initialCx: number;
  initialCy: number;
  hasMoved: boolean;
}

interface DraftStampCreation {
  pointerId: number;
  startNat: Point;
  stamp: StampItem;
}

interface DraftLineCreation {
  pointerId: number;
  rawTarget: Point;
  line: LineItem;
}

interface ShiftStrokeLockState {
  anchor: Point;
  lockedAxis: LockedAxis | null;
}

interface PanState {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  initialScrollLeft: number;
  initialScrollTop: number;
}

interface ZoomAnchor {
  fracX: number;
  fracY: number;
  clientX: number;
  clientY: number;
}

const isStampTool = (tool: ToolType): tool is StampKind =>
  tool === 'tick' || tool === 'cross' || tool === 'circle';

const isStrokeTool = (
  tool: ToolType
): tool is 'colour' | 'highlighter' | 'eraser' =>
  tool === 'colour' || tool === 'highlighter' || tool === 'eraser';

const isTextTool = (tool: ToolType): boolean =>
  tool === 'text' || tool === 'letter';

const PIN_NOTE_SWATCHES = [
  '#7c3aed', // Violet (Vocab)
  '#2563eb', // Blue (Evidence)
  '#dc2626', // Red (Important)
  '#16a34a', // Green
  '#d97706', // Amber
];

const PIN_EVIDENCE_TAGS = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'];

interface PendingPinDraft {
  id?: string;
  x: number;
  y: number;
  term: string;
  note: string;
  evidenceLabel: string;
  color: string;
}

interface DragPinState {
  id: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  initialX: number;
  initialY: number;
  hasMoved: boolean;
}

export const WorksheetStage: React.FC<WorksheetStageProps> = ({
  page,
  paneLabel,
  isFocusedPane = true,
  onFocusPane,
  activeTool: requestedTool,
  selectedColour,
  logicalBrushSize,
  logicalLineWidth,
  logicalStampSize,
  logicalTextSize,
  textLineHeight = WORKSHEET_LINE_HEIGHT,
  onChangeDefaultTextLineHeight,
  recentCustomColours = [],
  onCommitCustomColour,
  activeTextSelection,
  onTextSelectionChange,
  activeTextTypingColor,
  onChangeActiveTextTypingColor,
  zoomFactor,
  snapshot,
  selectedEntity,
  editingTextId,
  onSelectEntity,
  onEditTextId,
  onBeginGesture,
  onFlushPendingGesture,
  onAddStroke,
  onAddLine,
  onUpdateLineLive,
  onDeleteLine,
  onAddStamp,
  onUpdateStampLive,
  onCommitStampChange,
  onDeleteStamp,
  onCreateTextDraft,
  onUpdateTextLive,
  onCommitTextChange,
  onDeleteText,
  onUpsertPinNote,
  onUpdatePinNoteLive,
  onDeletePinNote,
  ctrlWheelZoom,
  shiftAxisLock,
  onWheelZoomStep,
  onCanvasHoverChange,
  isReadOnly = false,
  notesOnlyMode = false,
  isLaserMode = false,
  laserPointer = null,
  onLaserMove,
  remoteCursorsEnabled = false,
  cursorBoardKey = '',
  selfParticipantId = null,
  subscribeCursors,
  getCursorsSnapshot,
  onCursorMove,
}) => {
  const activeTool: ToolType =
    isReadOnly || isLaserMode
      ? 'pan'
      : notesOnlyMode
        ? requestedTool === 'note'
          ? 'note'
          : 'pan'
        : requestedTool;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isComposingRef = useRef<boolean>(false);
  const lastInitializedEditIdRef = useRef<string | null>(null);
  const [editingDraftText, setEditingDraftText] = useState<string>('');

  // Self-measured pane viewport dimensions (works in both single-page & Split-View!)
  const [paneSize, setPaneSize] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });

  // Active stroke drawing & Shift orthogonal axis-lock states
  const activePointerIdRef = useRef<number | null>(null);
  const activeStrokeRef = useRef<StrokeItem | null>(null);
  const shiftKeyDownRef = useRef<boolean>(false);
  const shiftStrokeLockRef = useRef<ShiftStrokeLockState | null>(null);

  // Live creation states for Straight Lines & Stamps
  const [draftLine, setDraftLine] = useState<DraftLineCreation | null>(null);
  const [draftStamp, setDraftStamp] = useState<DraftStampCreation | null>(null);
  const [activeTextPopover, setActiveTextPopover] = useState<{
    itemId: string;
    panel: 'color' | 'line-height';
  } | null>(null);
  const [localTextSelection, setLocalTextSelection] = useState<{
    textId: string;
    start: number;
    end: number;
  } | null>(null);
  const [localTypingColor, setLocalTypingColor] = useState<string | null>(null);
  const [colorApplyScope, setColorApplyScope] = useState<
    'auto' | 'whole' | 'next'
  >('auto');

  const currentTextSelection =
    activeTextSelection !== undefined
      ? activeTextSelection
      : localTextSelection;
  const setCurrentTextSelection = useCallback(
    (next: { textId: string; start: number; end: number } | null) => {
      if (onTextSelectionChange) {
        onTextSelectionChange(next);
      } else {
        setLocalTextSelection(next);
      }
    },
    [onTextSelectionChange]
  );

  const currentTypingColor =
    activeTextTypingColor !== undefined
      ? activeTextTypingColor
      : localTypingColor;
  const setCurrentTypingColor = useCallback(
    (next: string | null) => {
      if (onChangeActiveTextTypingColor) {
        onChangeActiveTextTypingColor(next);
      } else {
        setLocalTypingColor(next);
      }
    },
    [onChangeActiveTextTypingColor]
  );

  // Dragging existing vector objects & panning
  const dragTextRef = useRef<DragTextState | null>(null);
  const resizeTextRef = useRef<ResizeTextState | null>(null);
  const textBoxElemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [resizingTextWidth, setResizingTextWidth] = useState<{
    id: string;
    width: number;
  } | null>(null);
  const dragLineRef = useRef<DragLineState | null>(null);
  const dragStampRef = useRef<DragStampState | null>(null);
  const dragPinRef = useRef<DragPinState | null>(null);
  const panStateRef = useRef<PanState | null>(null);
  const pendingZoomAnchorRef = useRef<ZoomAnchor | null>(null);
  const pinFlashTimerRef = useRef<number | null>(null);
  const pinElemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Pin Note state (for Phương án 1: sticky notes on raster PDF / images)
  const [pinDraft, setPinDraft] = useState<PendingPinDraft | null>(null);
  const [flashingPinId, setFlashingPinId] = useState<string | null>(null);

  // Hover cursor ring for Colour / Highlighter / Eraser tools
  const [cursorPreview, setCursorPreview] = useState<{
    x: number;
    y: number;
    visible: boolean;
  }>({ x: 0, y: 0, visible: false });

  const { naturalWidth, naturalHeight } = page;
  const { strokes, lines, stamps, texts } = snapshot;
  const pinNotes = snapshot.pinNotes ?? [];

  const clearPinFlashGlow = useCallback(() => {
    if (pinFlashTimerRef.current !== null) {
      window.clearTimeout(pinFlashTimerRef.current);
      pinFlashTimerRef.current = null;
    }
    setFlashingPinId(null);
  }, []);

  const prevPageIdRef = useRef<string>(page.id);
  useLayoutEffect(() => {
    if (prevPageIdRef.current === page.id) return;
    prevPageIdRef.current = page.id;

    activePointerIdRef.current = null;
    activeStrokeRef.current = null;
    shiftStrokeLockRef.current = null;
    dragTextRef.current = null;
    resizeTextRef.current = null;
    dragLineRef.current = null;
    dragStampRef.current = null;
    dragPinRef.current = null;
    panStateRef.current = null;
    pendingZoomAnchorRef.current = null;
    lastInitializedEditIdRef.current = null;
    isComposingRef.current = false;

    setDraftLine(null);
    setDraftStamp(null);
    setResizingTextWidth(null);
    setPinDraft(null);
    setCursorPreview((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    clearPinFlashGlow();

    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
      viewportRef.current.scrollLeft = 0;
    }
  }, [page.id, clearPinFlashGlow]);

  const triggerPinFlashGlow = useCallback((pinId: string) => {
    if (pinFlashTimerRef.current !== null) {
      window.clearTimeout(pinFlashTimerRef.current);
      pinFlashTimerRef.current = null;
    }
    setFlashingPinId(pinId);
    pinFlashTimerRef.current = window.setTimeout(() => {
      setFlashingPinId((prev) => (prev === pinId ? null : prev));
      pinFlashTimerRef.current = null;
    }, 2400);

    window.requestAnimationFrame(() => {
      const pinEl = pinElemRefs.current[pinId];
      if (pinEl) {
        pinEl.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'center',
        });
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pinFlashTimerRef.current !== null) {
        window.clearTimeout(pinFlashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isReadOnly && pinDraft && !pinDraft.id) {
      setPinDraft(null);
    }
  }, [isReadOnly, pinDraft]);

  useEffect(() => {
    if (activeTool !== 'note' && pinDraft && !pinDraft.id) {
      setPinDraft(null);
    }
  }, [activeTool, pinDraft]);

  useEffect(() => {
    if (pinDraft?.id && !pinNotes.some((p) => p.id === pinDraft.id)) {
      setPinDraft(null);
    }
  }, [pinDraft, pinNotes]);

  // Subtract 44px (36px viewport padding + 8px subpixel/DPI safety margin) and floor
  // display dimensions so 100% Fit never overflows by a few pixels and triggers a scrollbar <-> ResizeObserver loop.
  const fitScale = Math.min(
    Math.max(120, paneSize.width - 44) / naturalWidth,
    Math.max(120, paneSize.height - 44) / naturalHeight
  );
  const scale = Math.max(0.05, fitScale * zoomFactor);

  const displayWidth = Math.max(1, Math.floor(naturalWidth * scale));
  const displayHeight = Math.max(1, Math.floor(naturalHeight * scale));

  const naturalBrushWidth = toNaturalSize(
    activeTool === 'highlighter' ? logicalBrushSize * 1.2 : logicalBrushSize,
    naturalWidth,
    naturalHeight
  );
  const naturalLineStroke = toNaturalSize(
    logicalLineWidth,
    naturalWidth,
    naturalHeight
  );
  const naturalStampRadius = toNaturalSize(
    logicalStampSize,
    naturalWidth,
    naturalHeight
  );
  const naturalTextFontSize = toNaturalSize(
    logicalTextSize,
    naturalWidth,
    naturalHeight
  );

  // Observe this pane's own viewport size synchronously before first paint
  // so initial render never flashes the fallback 800x600 size.
  useLayoutEffect(() => {
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;

    const measure = () => {
      // Measure offsetWidth/offsetHeight (includes any scrollbar gutter, no border on .stage-viewport)
      // so scrollbar appearance/disappearance cannot trigger ResizeObserver layout oscillation.
      const w = viewportEl.offsetWidth || viewportEl.clientWidth;
      const h = viewportEl.offsetHeight || viewportEl.clientHeight;
      if (w > 0 && h > 0) {
        setPaneSize((prev) =>
          Math.abs(prev.width - w) < 2 && Math.abs(prev.height - h) < 2
            ? prev
            : { width: w, height: h }
        );
      }
    };
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(viewportEl);
    return () => observer.disconnect();
  }, []);

  // Non-passive wheel listener for Ctrl + Scroll Up/Down Zoom
  useEffect(() => {
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;

    const handleWheel = (e: WheelEvent) => {
      if (!ctrlWheelZoom) return;
      if (!e.ctrlKey && !e.metaKey) return;

      e.preventDefault();
      e.stopPropagation();

      if (e.deltaY === 0) return;
      onFocusPane?.();

      const frameEl = frameRef.current;
      if (frameEl) {
        const frameRect = frameEl.getBoundingClientRect();
        if (frameRect.width > 0 && frameRect.height > 0) {
          pendingZoomAnchorRef.current = {
            fracX: Math.max(
              0,
              Math.min(1, (e.clientX - frameRect.left) / frameRect.width)
            ),
            fracY: Math.max(
              0,
              Math.min(1, (e.clientY - frameRect.top) / frameRect.height)
            ),
            clientX: e.clientX,
            clientY: e.clientY,
          };
        }
      }

      if (e.deltaY < 0) {
        onWheelZoomStep(1);
      } else {
        onWheelZoomStep(-1);
      }
    };

    viewportEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewportEl.removeEventListener('wheel', handleWheel);
  }, [ctrlWheelZoom, onWheelZoomStep, onFocusPane]);

  // Keep point under cursor anchored after Ctrl + Wheel zoom
  useLayoutEffect(() => {
    const anchor = pendingZoomAnchorRef.current;
    if (!anchor) return;
    pendingZoomAnchorRef.current = null;

    const viewportEl = viewportRef.current;
    const frameEl = frameRef.current;
    if (!viewportEl || !frameEl) return;

    const newRect = frameEl.getBoundingClientRect();
    const newPointClientX = newRect.left + anchor.fracX * newRect.width;
    const newPointClientY = newRect.top + anchor.fracY * newRect.height;

    viewportEl.scrollLeft += newPointClientX - anchor.clientX;
    viewportEl.scrollTop += newPointClientY - anchor.clientY;
  }, [displayWidth, displayHeight]);

  // Cleanly finalize gestures if tool changes dynamically (e.g. Spacebar pan)
  useEffect(() => {
    if (!isStrokeTool(activeTool)) {
      setCursorPreview((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      shiftStrokeLockRef.current = null;
      if (activeStrokeRef.current && activeStrokeRef.current.points.length > 0) {
        const finished = activeStrokeRef.current;
        activeStrokeRef.current = null;
        activePointerIdRef.current = null;
        onAddStroke(finished);
      } else {
        activeStrokeRef.current = null;
        activePointerIdRef.current = null;
      }
    }
    if (activeTool !== 'line') {
      setDraftLine(null);
      dragLineRef.current = null;
    }
    if (!isStampTool(activeTool)) {
      setDraftStamp(null);
      dragStampRef.current = null;
    }
    if (activeTool !== 'pan') {
      panStateRef.current = null;
    }
  }, [activeTool, onAddStroke]);

  // Close per-text-box popover & reset selection/typing state when switching page, selection, or edit mode
  useEffect(() => {
    setActiveTextPopover(null);
    setColorApplyScope('auto');
  }, [page.id, editingTextId, selectedEntity?.kind, selectedEntity?.id]);

  useEffect(() => {
    if (!editingTextId) {
      setCurrentTextSelection(null);
      setCurrentTypingColor(null);
    }
  }, [editingTextId, setCurrentTextSelection, setCurrentTypingColor]);

  // Track Shift key press/release for live axis-locking on Line, Highlight, and Colour
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Shift') return;
      shiftKeyDownRef.current = true;
      if (!shiftAxisLock) return;

      // Engage mid-stroke axis lock from current stroke tip if drawing Colour or Highlight
      if (
        (activeTool === 'colour' || activeTool === 'highlighter') &&
        activeStrokeRef.current &&
        activeStrokeRef.current.points.length > 0 &&
        !shiftStrokeLockRef.current
      ) {
        const pts = activeStrokeRef.current.points;
        shiftStrokeLockRef.current = {
          anchor: pts[pts.length - 1],
          lockedAxis: null,
        };
      }

      // Immediately snap live draftLine preview if dragging a Line
      setDraftLine((prev) => {
        if (!prev) return null;
        const { point } = constrainPointToAxis(
          { x: prev.line.x1, y: prev.line.y1 },
          prev.rawTarget,
          null
        );
        return {
          ...prev,
          line: {
            ...prev.line,
            x2: Math.round(point.x * 10) / 10,
            y2: Math.round(point.y * 10) / 10,
          },
        };
      });
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== 'Shift') return;
      shiftKeyDownRef.current = false;
      shiftStrokeLockRef.current = null;

      // Unsnap live draftLine preview back to raw cursor position if Shift is released
      setDraftLine((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          line: {
            ...prev.line,
            x2: Math.round(prev.rawTarget.x * 10) / 10,
            y2: Math.round(prev.rawTarget.y * 10) / 10,
          },
        };
      });
    };

    const onBlur = () => {
      shiftKeyDownRef.current = false;
      shiftStrokeLockRef.current = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [shiftAxisLock, activeTool]);

  // Initialize local IME-safe text buffer & focus textarea cleanly when entering edit mode
  useLayoutEffect(() => {
    if (!isFocusedPane || !editingTextId) {
      lastInitializedEditIdRef.current = null;
      isComposingRef.current = false;
      return;
    }
    if (lastInitializedEditIdRef.current !== editingTextId) {
      lastInitializedEditIdRef.current = editingTextId;
      isComposingRef.current = false;
      const activeItem = texts.find((t) => t.id === editingTextId);
      setEditingDraftText(activeItem?.text ?? '');
    }
  }, [isFocusedPane, editingTextId, texts]);

  useEffect(() => {
    if (isFocusedPane && editingTextId && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [isFocusedPane, editingTextId]);

  const paintDisplayCanvas = useCallback(() => {
    const displayCanvas = displayCanvasRef.current;
    const committedCanvas = committedCanvasRef.current;
    if (!displayCanvas || !committedCanvas) return;

    const ctx = displayCanvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, naturalWidth, naturalHeight);
    ctx.drawImage(committedCanvas, 0, 0);

    if (activeStrokeRef.current) {
      drawSingleStroke(ctx, activeStrokeRef.current);
    }
  }, [naturalWidth, naturalHeight]);

  useEffect(() => {
    if (!committedCanvasRef.current) {
      committedCanvasRef.current = document.createElement('canvas');
    }
    const offscreen = committedCanvasRef.current;
    if (offscreen.width !== naturalWidth || offscreen.height !== naturalHeight) {
      offscreen.width = naturalWidth;
      offscreen.height = naturalHeight;
    }
    const offCtx = offscreen.getContext('2d');
    if (offCtx) {
      renderStrokesLayer(offCtx, naturalWidth, naturalHeight, strokes);
    }
    paintDisplayCanvas();
  }, [strokes, naturalWidth, naturalHeight, paintDisplayCanvas]);

  const getNatPoint = (clientX: number, clientY: number): Point => {
    const frameEl = frameRef.current;
    if (!frameEl) return { x: 0, y: 0 };
    return clientToNaturalPoint(
      clientX,
      clientY,
      frameEl.getBoundingClientRect(),
      naturalWidth,
      naturalHeight
    );
  };

  // --- Layer 2: Canvas Pointer Handlers (Colour, Highlighter, Eraser) ---
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    onFocusPane?.();
    if (!isStrokeTool(activeTool)) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerIdRef.current !== null) return;

    const frameEl = frameRef.current;
    if (!frameEl) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    const rect = frameEl.getBoundingClientRect();
    const startPt = clientToNaturalPoint(
      e.clientX,
      e.clientY,
      rect,
      naturalWidth,
      naturalHeight
    );

    const isHighlight = activeTool === 'highlighter';
    const isShiftActive =
      shiftAxisLock &&
      (activeTool === 'colour' || activeTool === 'highlighter') &&
      (e.shiftKey || shiftKeyDownRef.current);

    shiftStrokeLockRef.current = isShiftActive
      ? { anchor: startPt, lockedAxis: null }
      : null;

    activeStrokeRef.current = {
      id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      tool: activeTool,
      color: isHighlight ? selectedColour.swatchHex : selectedColour.strokeHex,
      opacity: isHighlight ? HIGHLIGHTER_OPACITY : selectedColour.opacity,
      lineWidth: naturalBrushWidth,
      points: [startPt],
    };

    setCursorPreview({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible: true,
    });
    paintDisplayCanvas();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const frameEl = frameRef.current;
    if (!frameEl) return;
    const rect = frameEl.getBoundingClientRect();

    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) {
      if (isStrokeTool(activeTool)) {
        setCursorPreview({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          visible: e.pointerType === 'mouse',
        });
      }
      return;
    }

    e.preventDefault();
    const rawPt = clientToNaturalPoint(
      e.clientX,
      e.clientY,
      rect,
      naturalWidth,
      naturalHeight
    );

    const canLockStroke =
      shiftAxisLock &&
      (activeTool === 'colour' || activeTool === 'highlighter') &&
      (e.shiftKey || shiftKeyDownRef.current);

    const pts = activeStrokeRef.current.points;

    if (canLockStroke && !shiftStrokeLockRef.current) {
      shiftStrokeLockRef.current = {
        anchor: pts[pts.length - 1],
        lockedAxis: null,
      };
    } else if (!canLockStroke && shiftStrokeLockRef.current) {
      shiftStrokeLockRef.current = null;
    }

    let pt = rawPt;
    if (shiftStrokeLockRef.current) {
      const lock = shiftStrokeLockRef.current;
      if (lock.lockedAxis === null) {
        const distCssPx =
          Math.hypot(rawPt.x - lock.anchor.x, rawPt.y - lock.anchor.y) * scale;
        if (distCssPx < 4) {
          setCursorPreview({
            x: lock.anchor.x * scale,
            y: lock.anchor.y * scale,
            visible: true,
          });
          return;
        }
        const snapped = constrainPointToAxis(lock.anchor, rawPt, null);
        lock.lockedAxis = snapped.axis;
        pt = snapped.point;
      } else {
        pt = constrainPointToAxis(lock.anchor, rawPt, lock.lockedAxis).point;
      }
      setCursorPreview({
        x: pt.x * scale,
        y: pt.y * scale,
        visible: true,
      });
    } else {
      setCursorPreview({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        visible: true,
      });
    }

    const prev = pts[pts.length - 1];
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    if (dx * dx + dy * dy >= 0.35) {
      pts.push(pt);
      paintDisplayCanvas();
    }
  };

  const finishActiveStroke = (
    e: React.PointerEvent<HTMLCanvasElement>,
    commit: boolean
  ) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const finishedStroke = activeStrokeRef.current;
    activePointerIdRef.current = null;
    activeStrokeRef.current = null;
    shiftStrokeLockRef.current = null;

    if (e.pointerType !== 'mouse') {
      setCursorPreview((prev) => ({ ...prev, visible: false }));
    }

    if (commit && finishedStroke && finishedStroke.points.length > 0) {
      onAddStroke(finishedStroke);
    } else {
      paintDisplayCanvas();
    }
  };

  // --- Viewport Pan Handlers ---
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onFocusPane?.();
    if (isLaserMode) return;
    const isMiddleClick = e.pointerType === 'mouse' && e.button === 1;
    if (activeTool !== 'pan' && !isMiddleClick) return;
    if (!viewportRef.current) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    panStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialScrollLeft: viewportRef.current.scrollLeft,
      initialScrollTop: viewportRef.current.scrollTop,
    };
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId || !viewportRef.current) return;
    e.preventDefault();
    const dx = e.clientX - pan.startClientX;
    const dy = e.clientY - pan.startClientY;
    viewportRef.current.scrollLeft = pan.initialScrollLeft - dx;
    viewportRef.current.scrollTop = pan.initialScrollTop - dy;
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    panStateRef.current = null;
  };

  // --- Layer 3: Vector SVG Handlers (Draw Straight Lines & Tick/Cross/Circle Stamps) ---
  const handleVectorBgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    onFocusPane?.();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target !== e.currentTarget) return;

    const pt = getNatPoint(e.clientX, e.clientY);

    if (activeTool === 'line') {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onSelectEntity(null);
      const roundedPt = {
        x: Math.round(pt.x * 10) / 10,
        y: Math.round(pt.y * 10) / 10,
      };
      setDraftLine({
        pointerId: e.pointerId,
        rawTarget: roundedPt,
        line: {
          id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          x1: roundedPt.x,
          y1: roundedPt.y,
          x2: roundedPt.x,
          y2: roundedPt.y,
          color: selectedColour.textHex,
          strokeWidth: naturalLineStroke,
        },
      });
      return;
    }

    if (isStampTool(activeTool)) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onSelectEntity(null);

      // Default stamp colours: Green for Tick, Red for Cross, or user's chosen colour
      const defaultRx =
        activeTool === 'circle' ? naturalStampRadius * 1.25 : naturalStampRadius;
      const defaultRy =
        activeTool === 'circle' ? naturalStampRadius * 0.95 : naturalStampRadius;

      const stampStroke = toNaturalSize(3.6, naturalWidth, naturalHeight);

      setDraftStamp({
        pointerId: e.pointerId,
        startNat: pt,
        stamp: {
          id: `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: activeTool,
          cx: Math.round(pt.x * 10) / 10,
          cy: Math.round(pt.y * 10) / 10,
          rx: Math.round(defaultRx * 10) / 10,
          ry: Math.round(defaultRy * 10) / 10,
          color: selectedColour.textHex,
          strokeWidth: stampStroke,
        },
      });
    }
  };

  const handleVectorBgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draftLine && draftLine.pointerId === e.pointerId) {
      e.preventDefault();
      const rawPt = getNatPoint(e.clientX, e.clientY);
      const lockLine = shiftAxisLock && (e.shiftKey || shiftKeyDownRef.current);

      setDraftLine((prev) => {
        if (!prev) return null;
        const targetPt = lockLine
          ? constrainPointToAxis(
              { x: prev.line.x1, y: prev.line.y1 },
              rawPt,
              null
            ).point
          : rawPt;
        return {
          ...prev,
          rawTarget: rawPt,
          line: {
            ...prev.line,
            x2: Math.round(targetPt.x * 10) / 10,
            y2: Math.round(targetPt.y * 10) / 10,
          },
        };
      });
      return;
    }

    if (draftStamp && draftStamp.pointerId === e.pointerId) {
      e.preventDefault();
      const pt = getNatPoint(e.clientX, e.clientY);
      const dx = pt.x - draftStamp.startNat.x;
      const dy = pt.y - draftStamp.startNat.y;

      if (
        draftStamp.stamp.kind === 'circle' &&
        Math.hypot(dx, dy) > toNaturalSize(12, naturalWidth, naturalHeight)
      ) {
        // Dragging stretches an oval around a word or letter
        const minR = toNaturalSize(8, naturalWidth, naturalHeight);
        setDraftStamp((prev) =>
          prev
            ? {
                ...prev,
                stamp: {
                  ...prev.stamp,
                  cx: Math.round(((prev.startNat.x + pt.x) / 2) * 10) / 10,
                  cy: Math.round(((prev.startNat.y + pt.y) / 2) * 10) / 10,
                  rx: Math.round(Math.max(minR, Math.abs(dx) / 2) * 10) / 10,
                  ry: Math.round(Math.max(minR, Math.abs(dy) / 2) * 10) / 10,
                },
              }
            : null
        );
      } else {
        // For Tick / Cross (or tiny Circle adjustment), dragging slides the stamp center smoothly
        setDraftStamp((prev) =>
          prev
            ? {
                ...prev,
                stamp: {
                  ...prev.stamp,
                  cx: Math.round(pt.x * 10) / 10,
                  cy: Math.round(pt.y * 10) / 10,
                },
              }
            : null
        );
      }
    }
  };

  const handleVectorBgPointerUp = (
    e: React.PointerEvent<SVGSVGElement>,
    commit: boolean
  ) => {
    if (draftLine && draftLine.pointerId === e.pointerId) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const line = draftLine.line;
      setDraftLine(null);
      const minLen = toNaturalSize(8, naturalWidth, naturalHeight);
      if (commit && Math.hypot(line.x2 - line.x1, line.y2 - line.y1) >= minLen) {
        onAddLine(line);
        onSelectEntity({ kind: 'line', id: line.id });
      }
      return;
    }

    if (draftStamp && draftStamp.pointerId === e.pointerId) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const stamp = draftStamp.stamp;
      setDraftStamp(null);
      if (commit) {
        onAddStamp(stamp);
        onSelectEntity({ kind: 'stamp', id: stamp.id });
      }
    }
  };

  // Dragging / editing an existing LineItem
  const startLineDrag = (
    e: React.PointerEvent<SVGElement>,
    line: LineItem,
    mode: 'move' | 'p1' | 'p2'
  ) => {
    if (activeTool !== 'line') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    onFocusPane?.();
    e.stopPropagation();
    e.preventDefault();

    onSelectEntity({ kind: 'line', id: line.id });
    onBeginGesture();
    e.currentTarget.setPointerCapture(e.pointerId);

    dragLineRef.current = {
      id: line.id,
      mode,
      pointerId: e.pointerId,
      startNat: getNatPoint(e.clientX, e.clientY),
      initialLine: { ...line },
      hasMoved: false,
    };
  };

  const moveLineDrag = (e: React.PointerEvent<SVGElement>) => {
    const drag = dragLineRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const pt = getNatPoint(e.clientX, e.clientY);
    const rawDx = pt.x - drag.startNat.x;
    const rawDy = pt.y - drag.startNat.y;

    if (!drag.hasMoved && Math.hypot(rawDx, rawDy) < 2) return;
    drag.hasMoved = true;

    const lockLine = shiftAxisLock && (e.shiftKey || shiftKeyDownRef.current);

    onUpdateLineLive(drag.id, (prev) => {
      if (drag.mode === 'p1') {
        const candidateP1 = clampPointToWorksheet(
          { x: drag.initialLine.x1 + rawDx, y: drag.initialLine.y1 + rawDy },
          naturalWidth,
          naturalHeight
        );
        const p1 = lockLine
          ? constrainPointToAxis(
              { x: drag.initialLine.x2, y: drag.initialLine.y2 },
              candidateP1,
              null
            ).point
          : candidateP1;
        return {
          ...prev,
          x1: Math.round(p1.x * 10) / 10,
          y1: Math.round(p1.y * 10) / 10,
        };
      }
      if (drag.mode === 'p2') {
        const candidateP2 = clampPointToWorksheet(
          { x: drag.initialLine.x2 + rawDx, y: drag.initialLine.y2 + rawDy },
          naturalWidth,
          naturalHeight
        );
        const p2 = lockLine
          ? constrainPointToAxis(
              { x: drag.initialLine.x1, y: drag.initialLine.y1 },
              candidateP2,
              null
            ).point
          : candidateP2;
        return {
          ...prev,
          x2: Math.round(p2.x * 10) / 10,
          y2: Math.round(p2.y * 10) / 10,
        };
      }
      const dx =
        lockLine && Math.abs(rawDx) < Math.abs(rawDy) ? 0 : rawDx;
      const dy =
        lockLine && Math.abs(rawDx) >= Math.abs(rawDy) ? 0 : rawDy;
      const p1 = clampPointToWorksheet(
        { x: drag.initialLine.x1 + dx, y: drag.initialLine.y1 + dy },
        naturalWidth,
        naturalHeight
      );
      const p2 = clampPointToWorksheet(
        { x: drag.initialLine.x2 + dx, y: drag.initialLine.y2 + dy },
        naturalWidth,
        naturalHeight
      );
      return {
        ...prev,
        x1: Math.round(p1.x * 10) / 10,
        y1: Math.round(p1.y * 10) / 10,
        x2: Math.round(p2.x * 10) / 10,
        y2: Math.round(p2.y * 10) / 10,
      };
    });
  };

  const endLineDrag = (e: React.PointerEvent<SVGElement>) => {
    const drag = dragLineRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragLineRef.current = null;
    if (drag.hasMoved) {
      onFlushPendingGesture();
    }
  };

  // Dragging an existing StampItem
  const startStampDrag = (
    e: React.PointerEvent<SVGElement>,
    stamp: StampItem
  ) => {
    if (!isStampTool(activeTool)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    onFocusPane?.();
    e.stopPropagation();
    e.preventDefault();

    onSelectEntity({ kind: 'stamp', id: stamp.id });
    onBeginGesture();
    e.currentTarget.setPointerCapture(e.pointerId);

    dragStampRef.current = {
      id: stamp.id,
      pointerId: e.pointerId,
      startNat: getNatPoint(e.clientX, e.clientY),
      initialCx: stamp.cx,
      initialCy: stamp.cy,
      hasMoved: false,
    };
  };

  const moveStampDrag = (e: React.PointerEvent<SVGElement>) => {
    const drag = dragStampRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const pt = getNatPoint(e.clientX, e.clientY);
    const dx = pt.x - drag.startNat.x;
    const dy = pt.y - drag.startNat.y;

    if (!drag.hasMoved && Math.hypot(dx, dy) < 2) return;
    drag.hasMoved = true;

    const clamped = clampPointToWorksheet(
      { x: drag.initialCx + dx, y: drag.initialCy + dy },
      naturalWidth,
      naturalHeight
    );
    onUpdateStampLive(drag.id, (prev) => ({
      ...prev,
      cx: Math.round(clamped.x * 10) / 10,
      cy: Math.round(clamped.y * 10) / 10,
    }));
  };

  const endStampDrag = (e: React.PointerEvent<SVGElement>) => {
    const drag = dragStampRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStampRef.current = null;
    if (drag.hasMoved) {
      onFlushPendingGesture();
    }
  };

  const scaleSelectedStamp = (stamp: StampItem, factor: number) => {
    const minR = toNaturalSize(7, naturalWidth, naturalHeight);
    const maxR = toNaturalSize(140, naturalWidth, naturalHeight);
    onCommitStampChange(stamp.id, (prev) => ({
      ...prev,
      rx: Math.round(Math.max(minR, Math.min(maxR, prev.rx * factor)) * 10) / 10,
      ry: Math.round(Math.max(minR, Math.min(maxR, prev.ry * factor)) * 10) / 10,
    }));
  };

  // --- Layer 4: Text & Letter Box Handlers ---
  const handleTextLayerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onFocusPane?.();
    if (!isTextTool(activeTool)) return;
    if (e.target !== e.currentTarget) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    const clickPt = getNatPoint(e.clientX, e.clientY);
    const creatingLetterBox = activeTool === 'letter';

    if (editingTextId) {
      const currentEditing = texts.find((t) => t.id === editingTextId);
      const currentLiveVal =
        textareaRef.current?.value ?? currentEditing?.text ?? '';
      if (currentEditing && currentLiveVal.trim().length === 0) {
        const targetY = Math.max(0, clickPt.y - currentEditing.fontSize * 0.6);
        onUpdateTextLive(currentEditing.id, (item) => ({
          ...item,
          x: creatingLetterBox
            ? clickPt.x
            : Math.min(naturalWidth - 20, clickPt.x),
          y: Math.min(naturalHeight - item.fontSize, targetY),
          isLetterBox: creatingLetterBox,
        }));
        requestAnimationFrame(() => textareaRef.current?.focus());
        return;
      }
      if (currentEditing && textareaRef.current && textareaRef.current.value !== currentEditing.text) {
        const val = textareaRef.current.value;
        onUpdateTextLive(currentEditing.id, (prev) => ({ ...prev, text: val }));
      }
      isComposingRef.current = false;
      onEditTextId(null);
      onSelectEntity(null);
      onFlushPendingGesture();
      if (!creatingLetterBox) {
        return;
      }
    }

    if (selectedEntity) {
      onSelectEntity(null);
    }

    const newId = `text-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const boxFontSize = creatingLetterBox
      ? Math.round(naturalTextFontSize * 1.1 * 10) / 10
      : naturalTextFontSize;
    const anchorY = Math.max(
      0,
      Math.min(naturalHeight - boxFontSize, clickPt.y - boxFontSize * 0.62)
    );
    const anchorX = creatingLetterBox
      ? Math.max(8, Math.min(naturalWidth - 8, clickPt.x))
      : Math.max(0, Math.min(naturalWidth - 24, clickPt.x));

    const newItem: TextItem = {
      id: newId,
      x: Math.round(anchorX * 10) / 10,
      y: Math.round(anchorY * 10) / 10,
      text: '',
      fontSize: boxFontSize,
      color: selectedColour.textHex,
      lineHeight: creatingLetterBox
        ? undefined
        : normalizeTextLineHeight(textLineHeight),
      isLetterBox: creatingLetterBox,
    };

    onCreateTextDraft(newItem);
    onSelectEntity({ kind: 'text', id: newId });
    onEditTextId(newId);
  };

  const handleTextBoxPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    item: TextItem
  ) => {
    if (!isTextTool(activeTool)) return;
    if (editingTextId === item.id) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    onFocusPane?.();
    e.stopPropagation();
    e.preventDefault();

    if (editingTextId && editingTextId !== item.id) {
      if (textareaRef.current) {
        const currentEditing = texts.find((t) => t.id === editingTextId);
        if (currentEditing && textareaRef.current.value !== currentEditing.text) {
          const val = textareaRef.current.value;
          onUpdateTextLive(editingTextId, (prev) => ({ ...prev, text: val }));
        }
      }
      isComposingRef.current = false;
      onEditTextId(null);
      onFlushPendingGesture();
    }

    const wasAlreadySelected =
      selectedEntity?.kind === 'text' && selectedEntity.id === item.id;
    onSelectEntity({ kind: 'text', id: item.id });
    onBeginGesture();

    e.currentTarget.setPointerCapture(e.pointerId);
    dragTextRef.current = {
      id: item.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialX: item.x,
      initialY: item.y,
      boxWidth: item.boxWidth,
      hasMoved: false,
      wasAlreadySelected,
    };
  };

  const handleTextBoxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragTextRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dxClient = e.clientX - drag.startClientX;
    const dyClient = e.clientY - drag.startClientY;

    if (!drag.hasMoved && Math.hypot(dxClient, dyClient) < 4) {
      return;
    }

    drag.hasMoved = true;
    const dxNat = dxClient / scale;
    const dyNat = dyClient / scale;

    const maxXBound =
      drag.boxWidth != null
        ? Math.max(24, naturalWidth - drag.boxWidth - 8)
        : naturalWidth - 8;

    const clamped = clampPointToWorksheet(
      {
        x: drag.initialX + dxNat,
        y: drag.initialY + dyNat,
      },
      maxXBound,
      naturalHeight - 12
    );

    onUpdateTextLive(drag.id, (prev) => ({
      ...prev,
      x: Math.round(clamped.x * 10) / 10,
      y: Math.round(clamped.y * 10) / 10,
    }));
  };

  const handleTextBoxPointerUp = (
    e: React.PointerEvent<HTMLDivElement>,
    item: TextItem
  ) => {
    const drag = dragTextRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragTextRef.current = null;

    if (drag.hasMoved) {
      onFlushPendingGesture();
    } else if (drag.wasAlreadySelected) {
      onEditTextId(item.id);
    }
  };

  const minTextBoxWidthNat = Math.max(
    MIN_TEXT_BOX_WIDTH,
    Math.round(toNaturalSize(72, naturalWidth, naturalHeight))
  );

  const changeTextItemSize = (item: TextItem, deltaLogical: number) => {
    const deltaNat =
      toNaturalSize(Math.abs(deltaLogical), naturalWidth, naturalHeight) *
      Math.sign(deltaLogical);
    const minNat = toNaturalSize(12, naturalWidth, naturalHeight);
    const maxNat = toNaturalSize(84, naturalWidth, naturalHeight);
    const updater = (prev: TextItem): TextItem => ({
      ...prev,
      fontSize: Math.max(
        minNat,
        Math.min(maxNat, Math.round((prev.fontSize + deltaNat) * 10) / 10)
      ),
    });
    if (editingTextId === item.id) {
      onUpdateTextLive(item.id, updater);
    } else {
      onCommitTextChange(item.id, updater);
    }
  };

  const resolveMeasuredBoxWidth = (item: TextItem): number => {
    if (item.boxWidth != null) return item.boxWidth;
    const elWidth = textBoxElemRefs.current[item.id]?.offsetWidth ?? 0;
    const defaultMin = Math.max(
      minTextBoxWidthNat,
      Math.round(toNaturalSize(220, naturalWidth, naturalHeight))
    );
    return clampTextBoxWidth(
      Math.max(defaultMin, Math.round(elWidth + 16)),
      item.x,
      naturalWidth,
      minTextBoxWidthNat
    );
  };

  const mutateTextFormatting = (
    item: TextItem,
    isEditing: boolean,
    updater: (prev: TextItem) => TextItem
  ) => {
    if (isEditing) {
      onUpdateTextLive(item.id, updater);
    } else {
      onCommitTextChange(item.id, updater);
    }
  };

  const handleToggleTextItalic = (item: TextItem, isEditing: boolean) => {
    mutateTextFormatting(item, isEditing, (prev) => ({
      ...prev,
      italic: !prev.italic,
    }));
  };

  const handleToggleTextUnderline = (item: TextItem, isEditing: boolean) => {
    mutateTextFormatting(item, isEditing, (prev) => ({
      ...prev,
      underline: !prev.underline,
    }));
  };

  const handleChangeTextAlign = (
    item: TextItem,
    isEditing: boolean,
    nextAlign: TextAlign
  ) => {
    const resolvedWidth =
      nextAlign !== 'left' && item.boxWidth == null
        ? resolveMeasuredBoxWidth(item)
        : item.boxWidth;
    mutateTextFormatting(item, isEditing, (prev) => ({
      ...prev,
      align: nextAlign,
      boxWidth:
        nextAlign !== 'left' && prev.boxWidth == null
          ? resolvedWidth
          : prev.boxWidth,
    }));
  };

  const handleToggleTextWrap = (item: TextItem, isEditing: boolean) => {
    if (item.boxWidth != null) {
      mutateTextFormatting(item, isEditing, (prev) => ({
        ...prev,
        boxWidth: undefined,
        align: 'left',
      }));
    } else {
      const targetWidth = resolveMeasuredBoxWidth(item);
      mutateTextFormatting(item, isEditing, (prev) => ({
        ...prev,
        boxWidth: targetWidth,
      }));
    }
  };

  const handleChangeTextLineHeight = (
    item: TextItem,
    isEditing: boolean,
    nextRaw: number
  ) => {
    const nextLineHeight = normalizeTextLineHeight(nextRaw);
    mutateTextFormatting(item, isEditing, (prev) => ({
      ...prev,
      lineHeight: nextLineHeight,
    }));
    onChangeDefaultTextLineHeight?.(nextLineHeight);
  };

  const syncTextareaSelection = useCallback(
    (itemId: string, el?: HTMLTextAreaElement | null) => {
      const target = el ?? textareaRef.current;
      if (!target) return;
      const start = target.selectionStart ?? 0;
      const end = target.selectionEnd ?? start;
      if (
        currentTextSelection &&
        currentTextSelection.textId === itemId &&
        currentTextSelection.start === start &&
        currentTextSelection.end === end
      ) {
        return;
      }
      setCurrentTextSelection({ textId: itemId, start, end });
    },
    [currentTextSelection, setCurrentTextSelection]
  );

  const handleChangeTextColor = (
    item: TextItem,
    isEditing: boolean,
    nextHex: string,
    opts?: { preserveNativePickerFocus?: boolean }
  ) => {
    const cleanHex = normalizeHex(nextHex) ?? nextHex;

    if (isEditing && !item.isLetterBox) {
      const el = textareaRef.current;
      const liveStart = el && document.activeElement === el ? (el.selectionStart ?? 0) : null;
      const liveEnd = el && document.activeElement === el ? (el.selectionEnd ?? 0) : null;
      const savedSel =
        currentTextSelection?.textId === item.id ? currentTextSelection : null;
      const selStart = liveStart ?? savedSel?.start ?? 0;
      const selEnd = liveEnd ?? savedSel?.end ?? selStart;

      const currentText = editingDraftText;
      const hasMultiColor = Boolean(item.colorSpans && item.colorSpans.length > 0);
      const resolvedScope =
        selEnd > selStart
          ? 'selection'
          : currentText.length === 0
            ? 'whole'
            : colorApplyScope === 'auto'
              ? hasMultiColor || currentTypingColor
                ? 'next'
                : 'whole'
              : colorApplyScope;

      if (resolvedScope === 'selection') {
        onUpdateTextLive(item.id, (prev) => {
          const baseSpans =
            prev.text === currentText
              ? prev.colorSpans
              : shiftTextColorSpansOnEdit(
                  prev.text,
                  currentText,
                  prev.colorSpans,
                  prev.color,
                  currentTypingColor
                );
          return {
            ...prev,
            text: currentText,
            colorSpans: applyColorToTextRange(
              currentText,
              baseSpans,
              prev.color,
              selStart,
              selEnd,
              cleanHex
            ),
          };
        });
        setCurrentTextSelection({ textId: item.id, start: selStart, end: selEnd });
        if (!opts?.preserveNativePickerFocus) {
          window.requestAnimationFrame(() => {
            const inputEl = textareaRef.current;
            if (!inputEl) return;
            inputEl.focus({ preventScroll: true });
            inputEl.setSelectionRange(selStart, selEnd);
          });
        }
        return;
      }

      if (resolvedScope === 'next') {
        setCurrentTypingColor(cleanHex);
        if (!opts?.preserveNativePickerFocus) {
          window.requestAnimationFrame(() => {
            const inputEl = textareaRef.current;
            if (!inputEl) return;
            inputEl.focus({ preventScroll: true });
            inputEl.setSelectionRange(selStart, selEnd);
          });
        }
        return;
      }

      onUpdateTextLive(item.id, (prev) => ({
        ...prev,
        text: currentText,
        color: cleanHex,
        colorSpans: undefined,
      }));
      setCurrentTypingColor(null);
      return;
    }

    mutateTextFormatting(item, isEditing, (prev) => ({
      ...prev,
      color: cleanHex,
      colorSpans: undefined,
    }));
  };

  const handleTextResizePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    item: TextItem,
    isEditing: boolean
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onFocusPane?.();

    const elWidth = textBoxElemRefs.current[item.id]?.offsetWidth ?? 160;
    const initialWidth =
      item.boxWidth ??
      clampTextBoxWidth(
        Math.max(minTextBoxWidthNat, Math.round(elWidth)),
        item.x,
        naturalWidth,
        minTextBoxWidthNat
      );

    if (!isEditing) {
      onBeginGesture();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeTextRef.current = {
      id: item.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      initialWidth,
      x: item.x,
    };
    setResizingTextWidth({ id: item.id, width: initialWidth });
  };

  const handleTextResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const resize = resizeTextRef.current;
    if (!resize || resize.pointerId !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();
    const dxNat = (e.clientX - resize.startClientX) / scale;
    const nextWidth = clampTextBoxWidth(
      resize.initialWidth + dxNat,
      resize.x,
      naturalWidth,
      minTextBoxWidthNat
    );
    setResizingTextWidth({ id: resize.id, width: nextWidth });
    onUpdateTextLive(resize.id, (prev) => ({
      ...prev,
      boxWidth: nextWidth,
    }));
  };

  const handleTextResizePointerUp = (
    e: React.PointerEvent<HTMLDivElement>,
    isEditing: boolean
  ) => {
    const resize = resizeTextRef.current;
    if (!resize || resize.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    resizeTextRef.current = null;
    setResizingTextWidth(null);
    if (!isEditing) {
      onFlushPendingGesture();
    }
  };

  const cursorDiameterCss = Math.max(6, naturalBrushWidth * scale);
  const vectorLayerInteractive = activeTool === 'line' || isStampTool(activeTool);

  const selectedLine =
    isFocusedPane && selectedEntity?.kind === 'line'
      ? lines.find((l) => l.id === selectedEntity.id) ?? null
      : null;

  const selectedStamp =
    isFocusedPane && selectedEntity?.kind === 'stamp'
      ? stamps.find((s) => s.id === selectedEntity.id) ?? null
      : null;

  const renderSvgStampGeometry = (stamp: StampItem) => {
    if (stamp.kind === 'tick') {
      const [p1, p2, p3] = getTickPoints(stamp);
      return (
        <polyline
          points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`}
          fill="none"
          stroke={stamp.color}
          strokeWidth={stamp.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    }
    if (stamp.kind === 'cross') {
      const dx = stamp.rx * 0.65;
      const dy = stamp.ry * 0.65;
      return (
        <g
          stroke={stamp.color}
          strokeWidth={stamp.strokeWidth}
          strokeLinecap="round"
        >
          <line
            x1={stamp.cx - dx}
            y1={stamp.cy - dy}
            x2={stamp.cx + dx}
            y2={stamp.cy + dy}
          />
          <line
            x1={stamp.cx + dx}
            y1={stamp.cy - dy}
            x2={stamp.cx - dx}
            y2={stamp.cy + dy}
          />
        </g>
      );
    }
    return (
      <ellipse
        cx={stamp.cx}
        cy={stamp.cy}
        rx={Math.max(2, stamp.rx)}
        ry={Math.max(2, stamp.ry)}
        fill="none"
        stroke={stamp.color}
        strokeWidth={stamp.strokeWidth}
      />
    );
  };

  const allDisplayLines = draftLine ? [...lines, draftLine.line] : lines;
  const allDisplayStamps = draftStamp ? [...stamps, draftStamp.stamp] : stamps;

  const openExistingPinEditor = (pin: PinNoteItem, shouldFlash: boolean) => {
    onFocusPane?.();
    setPinDraft({
      id: pin.id,
      x: pin.x,
      y: pin.y,
      term: pin.term ?? '',
      note: pin.note,
      evidenceLabel: pin.evidenceLabel ?? '',
      color: pin.color,
    });
    if (shouldFlash) {
      triggerPinFlashGlow(pin.id);
    }
  };

  const handlePinOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'note' || isReadOnly || isLaserMode) return;
    if (e.target !== e.currentTarget) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    onFocusPane?.();
    clearPinFlashGlow();

    const pt = clampPointToWorksheet(
      getNatPoint(e.clientX, e.clientY),
      naturalWidth,
      naturalHeight
    );

    setPinDraft({
      x: Math.round(pt.x * 10) / 10,
      y: Math.round(pt.y * 10) / 10,
      term: '',
      note: '',
      evidenceLabel: '',
      color: '#7c3aed',
    });
  };

  const handlePinButtonPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    pin: PinNoteItem
  ) => {
    e.stopPropagation();
    onFocusPane?.();

    if (activeTool === 'eraser' && !isReadOnly) {
      e.preventDefault();
      if (pinDraft?.id === pin.id) setPinDraft(null);
      clearPinFlashGlow();
      onDeletePinNote(pin.id);
      return;
    }

    if (isReadOnly || (activeTool !== 'note' && activeTool !== 'pan')) {
      if (isReadOnly) {
        openExistingPinEditor(pin, false);
      }
      return;
    }

    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragPinRef.current = {
      id: pin.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialX: pin.x,
      initialY: pin.y,
      hasMoved: false,
    };
  };

  const handlePinButtonPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragPinRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dxClient = e.clientX - drag.startClientX;
    const dyClient = e.clientY - drag.startClientY;
    if (!drag.hasMoved && Math.hypot(dxClient, dyClient) < 5) {
      return;
    }
    drag.hasMoved = true;

    const clamped = clampPointToWorksheet(
      {
        x: drag.initialX + dxClient / scale,
        y: drag.initialY + dyClient / scale,
      },
      naturalWidth,
      naturalHeight
    );
    const nx = Math.round(clamped.x * 10) / 10;
    const ny = Math.round(clamped.y * 10) / 10;

    onUpdatePinNoteLive(drag.id, (prev) => ({ ...prev, x: nx, y: ny }));
    setPinDraft((prev) =>
      prev && prev.id === drag.id ? { ...prev, x: nx, y: ny } : prev
    );
  };

  const handlePinButtonPointerUp = (
    e: React.PointerEvent<HTMLButtonElement>,
    pin: PinNoteItem
  ) => {
    const drag = dragPinRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragPinRef.current = null;

    if (drag.hasMoved) {
      onFlushPendingGesture();
    } else {
      clearPinFlashGlow();
      if (pinDraft?.id === pin.id) {
        setPinDraft(null);
      } else {
        openExistingPinEditor(pin, false);
      }
    }
  };

  const pinsInteractive =
    activeTool === 'note' ||
    activeTool === 'pan' ||
    activeTool === 'eraser' ||
    isReadOnly;

  return (
    <div className="stage-pane-shell">
      <div
        ref={viewportRef}
        className={`stage-viewport tool-${activeTool} ${
          isLaserMode ? 'is-laser-mode' : ''
        } ${isFocusedPane ? 'is-focused-pane' : 'is-secondary-pane'}`}
        data-testid="stage-viewport"
      onPointerEnter={() => onCanvasHoverChange?.(true)}
      onPointerLeave={() => {
        onCanvasHoverChange?.(false);
        if (isLaserMode && onLaserMove) {
          onLaserMove({ active: false, pageId: page.id, x: 0, y: 0 });
        }
        if (remoteCursorsEnabled && onCursorMove) {
          onCursorMove({ active: false, pageId: page.id, x: 0, y: 0 });
        }
      }}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={(e) => {
        if ((isLaserMode && onLaserMove) || (remoteCursorsEnabled && onCursorMove)) {
          if (frameRef.current) {
            const pt = clientToNaturalPoint(
              e.clientX,
              e.clientY,
              frameRef.current.getBoundingClientRect(),
              naturalWidth,
              naturalHeight
            );
            if (isLaserMode && onLaserMove) {
              onLaserMove({ active: true, pageId: page.id, x: pt.x, y: pt.y });
            } else if (remoteCursorsEnabled && onCursorMove) {
              onCursorMove({ active: true, pageId: page.id, x: pt.x, y: pt.y });
            }
          }
        }
        handleViewportPointerMove(e);
      }}
      onPointerUp={(e) => {
        if (
          e.pointerType === 'touch' &&
          remoteCursorsEnabled &&
          onCursorMove
        ) {
          onCursorMove({ active: false, pageId: page.id, x: 0, y: 0 });
        }
        handleViewportPointerUp(e);
      }}
      onPointerCancel={(e) => {
        if (
          e.pointerType === 'touch' &&
          remoteCursorsEnabled &&
          onCursorMove
        ) {
          onCursorMove({ active: false, pageId: page.id, x: 0, y: 0 });
        }
        handleViewportPointerUp(e);
      }}
    >
      {paneLabel && (
        <div className="pane-floating-badge" onPointerDown={() => onFocusPane?.()}>
          {paneLabel}
        </div>
      )}

      <div
        ref={frameRef}
        className="stage-frame"
        data-testid="stage-frame"
        style={{
          width: `${displayWidth}px`,
          height: `${displayHeight}px`,
        }}
      >
        {/* Layer 1: Original Worksheet Page Image (Read-only) */}
        <img
          src={page.url}
          alt={page.name}
          crossOrigin={page.url.startsWith('blob:') ? undefined : 'anonymous'}
          className="worksheet-base-image"
          draggable={false}
        />

        {/* Layer 2: Student Colour, Highlighter & Eraser Canvas */}
        <canvas
          ref={displayCanvasRef}
          width={naturalWidth}
          height={naturalHeight}
          className="worksheet-stroke-canvas"
          data-testid="stroke-canvas"
          style={{
            pointerEvents: isStrokeTool(activeTool) ? 'auto' : 'none',
            touchAction: isStrokeTool(activeTool) ? 'none' : 'auto',
          }}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={(e) => finishActiveStroke(e, true)}
          onPointerCancel={(e) => finishActiveStroke(e, false)}
          onPointerLeave={() =>
            setCursorPreview((prev) => ({ ...prev, visible: false }))
          }
        />

        {/* Brush / Highlighter / Eraser Size Ring Preview */}
        {isStrokeTool(activeTool) && cursorPreview.visible && (
          <div
            className={`brush-cursor-ring ${
              activeTool === 'eraser' ? 'is-eraser' : ''
            } ${activeTool === 'highlighter' ? 'is-highlighter' : ''}`}
            style={{
              width: `${cursorDiameterCss}px`,
              height: `${cursorDiameterCss}px`,
              left: `${cursorPreview.x}px`,
              top: `${cursorPreview.y}px`,
              borderColor:
                activeTool === 'eraser' ? '#334155' : selectedColour.swatchHex,
              backgroundColor:
                activeTool === 'eraser'
                  ? 'rgba(255, 255, 255, 0.55)'
                  : `${selectedColour.swatchHex}33`,
            }}
          />
        )}

        {/* Layer 3: Vector SVG Layer (Straight Matching Lines & Tick/Cross/Circle Stamps) */}
        <svg
          viewBox={`0 0 ${naturalWidth} ${naturalHeight}`}
          className={`worksheet-vector-svg ${
            vectorLayerInteractive ? 'is-interactive' : ''
          }`}
          data-testid="vector-svg-layer"
          style={{
            pointerEvents: vectorLayerInteractive ? 'auto' : 'none',
            touchAction: vectorLayerInteractive ? 'none' : 'auto',
          }}
          onPointerDown={handleVectorBgPointerDown}
          onPointerMove={handleVectorBgPointerMove}
          onPointerUp={(e) => handleVectorBgPointerUp(e, true)}
          onPointerCancel={(e) => handleVectorBgPointerUp(e, false)}
        >
          {/* Straight Matching Lines */}
          {allDisplayLines.map((line) => {
            const isSel = selectedLine?.id === line.id;
            const hitWidth = Math.max(
              line.strokeWidth * 4,
              toNaturalSize(22, naturalWidth, naturalHeight)
            );
            const handleR = Math.max(
              line.strokeWidth * 1.5,
              toNaturalSize(8, naturalWidth, naturalHeight)
            );

            return (
              <g key={line.id} data-testid={`line-item-${line.id}`}>
                {isSel && (
                  <line
                    x1={line.x1}
                    y1={line.y1}
                    x2={line.x2}
                    y2={line.y2}
                    stroke="#60a5fa"
                    strokeOpacity={0.45}
                    strokeWidth={line.strokeWidth + toNaturalSize(8, naturalWidth, naturalHeight)}
                    strokeLinecap="round"
                  />
                )}
                <line
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  stroke={line.color}
                  strokeWidth={line.strokeWidth}
                  strokeLinecap="round"
                />
                <circle
                  cx={line.x1}
                  cy={line.y1}
                  r={line.strokeWidth * 0.85}
                  fill={line.color}
                />
                <circle
                  cx={line.x2}
                  cy={line.y2}
                  r={line.strokeWidth * 0.85}
                  fill={line.color}
                />
                {activeTool === 'line' && draftLine?.line.id !== line.id && (
                  <line
                    x1={line.x1}
                    y1={line.y1}
                    x2={line.x2}
                    y2={line.y2}
                    stroke="transparent"
                    strokeWidth={hitWidth}
                    strokeLinecap="round"
                    style={{ cursor: 'move' }}
                    onPointerDown={(e) => startLineDrag(e, line, 'move')}
                    onPointerMove={moveLineDrag}
                    onPointerUp={endLineDrag}
                    onPointerCancel={endLineDrag}
                  />
                )}
                {isSel && activeTool === 'line' && (
                  <>
                    <circle
                      cx={line.x1}
                      cy={line.y1}
                      r={handleR}
                      fill="#ffffff"
                      stroke="#2563eb"
                      strokeWidth={Math.max(2, handleR * 0.3)}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => startLineDrag(e, line, 'p1')}
                      onPointerMove={moveLineDrag}
                      onPointerUp={endLineDrag}
                      onPointerCancel={endLineDrag}
                    />
                    <circle
                      cx={line.x2}
                      cy={line.y2}
                      r={handleR}
                      fill="#ffffff"
                      stroke="#2563eb"
                      strokeWidth={Math.max(2, handleR * 0.3)}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => startLineDrag(e, line, 'p2')}
                      onPointerMove={moveLineDrag}
                      onPointerUp={endLineDrag}
                      onPointerCancel={endLineDrag}
                    />
                  </>
                )}
              </g>
            );
          })}

          {/* Tick / Cross / Circle Stamps */}
          {allDisplayStamps.map((stamp) => {
            const isSel = selectedStamp?.id === stamp.id;
            const pad = toNaturalSize(7, naturalWidth, naturalHeight);
            return (
              <g key={stamp.id} data-testid={`stamp-item-${stamp.id}`}>
                {isSel && (
                  <rect
                    x={stamp.cx - stamp.rx - pad}
                    y={stamp.cy - stamp.ry - pad}
                    width={(stamp.rx + pad) * 2}
                    height={(stamp.ry + pad) * 2}
                    rx={6}
                    fill="rgba(239, 246, 255, 0.35)"
                    stroke="#2563eb"
                    strokeWidth={Math.max(1.5, 2 / scale)}
                    strokeDasharray={`${5 / scale} ${4 / scale}`}
                  />
                )}
                {renderSvgStampGeometry(stamp)}
                {isStampTool(activeTool) && draftStamp?.stamp.id !== stamp.id && (
                  <rect
                    x={stamp.cx - stamp.rx - pad}
                    y={stamp.cy - stamp.ry - pad}
                    width={(stamp.rx + pad) * 2}
                    height={(stamp.ry + pad) * 2}
                    fill="transparent"
                    style={{ cursor: 'move' }}
                    onPointerDown={(e) => startStampDrag(e, stamp)}
                    onPointerMove={moveStampDrag}
                    onPointerUp={endStampDrag}
                    onPointerCancel={endStampDrag}
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Floating Action Pill for Selected Line or Stamp (UI only, never exported) */}
        {selectedLine && activeTool === 'line' && (
          <div
            className="vector-floating-toolbar"
            style={{
              left: `${((selectedLine.x1 + selectedLine.x2) / 2) * scale}px`,
              top: `${Math.max(36, Math.min(selectedLine.y1, selectedLine.y2) * scale - 10)}px`,
              transform: 'translate(-50%, -100%)',
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="text-mini-btn danger"
              data-testid="btn-delete-line"
              onClick={() => {
                onDeleteLine(selectedLine.id);
                onSelectEntity(null);
              }}
            >
              <Trash2 size={13} />
              <span>Delete line</span>
            </button>
          </div>
        )}

        {selectedStamp && isStampTool(activeTool) && (
          <div
            className="vector-floating-toolbar"
            style={{
              left: `${selectedStamp.cx * scale}px`,
              top: `${Math.max(36, (selectedStamp.cy - selectedStamp.ry) * scale - 10)}px`,
              transform: 'translate(-50%, -100%)',
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="text-mini-btn"
              title="Smaller mark"
              onClick={() => scaleSelectedStamp(selectedStamp, 0.84)}
            >
              -
            </button>
            <button
              type="button"
              className="text-mini-btn"
              title="Larger mark"
              onClick={() => scaleSelectedStamp(selectedStamp, 1.18)}
            >
              +
            </button>
            <button
              type="button"
              className="text-mini-btn danger"
              data-testid="btn-delete-stamp"
              onClick={() => {
                onDeleteStamp(selectedStamp.id);
                onSelectEntity(null);
              }}
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
          </div>
        )}

        {/* Layer 4: Student Text & Letter Box Overlay */}
        {isTextTool(activeTool) && (
          <div
            className="worksheet-text-hitarea"
            data-testid="text-layer"
            onPointerDown={handleTextLayerPointerDown}
          />
        )}
        <div
          className="worksheet-text-layer"
          style={{
            width: `${naturalWidth}px`,
            height: `${naturalHeight}px`,
            transform: `scale(${scale})`,
            transformOrigin: '0 0',
            pointerEvents: 'none',
          }}
        >
          {texts.map((item) => {
            const isEditing = isFocusedPane && editingTextId === item.id;
            const isSelected =
              isFocusedPane &&
              selectedEntity?.kind === 'text' &&
              selectedEntity.id === item.id;
            const showToolbar = isTextTool(activeTool) && (isSelected || isEditing);
            const placeToolbarBelow = item.y * scale < (item.isLetterBox ? 52 : 96);
            const effectiveLineHeight = item.isLetterBox
              ? WORKSHEET_LINE_HEIGHT
              : normalizeTextLineHeight(item.lineHeight);
            const lineHeightPx = item.fontSize * effectiveLineHeight;
            const formattedLineHeight = Number.isInteger(effectiveLineHeight)
              ? `${effectiveLineHeight.toFixed(1)}x`
              : `${effectiveLineHeight}x`;
            const isColorPopoverOpen =
              activeTextPopover?.itemId === item.id &&
              activeTextPopover.panel === 'color';
            const isLineHeightPopoverOpen =
              activeTextPopover?.itemId === item.id &&
              activeTextPopover.panel === 'line-height';

            const activeDraftText = isEditing ? editingDraftText : item.text;
            const activeDisplaySpans =
              isEditing && editingDraftText !== item.text
                ? shiftTextColorSpansOnEdit(
                    item.text,
                    editingDraftText,
                    item.colorSpans,
                    item.color,
                    currentTypingColor
                  )
                : item.colorSpans;
            const textColorSegments = getTextColorSegments(
              activeDraftText,
              item.color,
              activeDisplaySpans
            );
            const activeSelectionForItem =
              isEditing &&
              !item.isLetterBox &&
              currentTextSelection?.textId === item.id
                ? currentTextSelection
                : null;
            const selectionLength = activeSelectionForItem
              ? Math.max(0, activeSelectionForItem.end - activeSelectionForItem.start)
              : 0;
            const hasSelectionInItem = selectionLength > 0;
            const effectiveEditColorScope: 'whole' | 'next' =
              colorApplyScope === 'auto'
                ? (activeDisplaySpans && activeDisplaySpans.length > 0) ||
                  currentTypingColor
                  ? 'next'
                  : 'whole'
                : colorApplyScope;
            const activeIndicatorColor =
              isEditing && !item.isLetterBox
                ? currentTypingColor ??
                  getColorAtTextOffset(
                    activeDraftText.length,
                    item.color,
                    activeDisplaySpans,
                    activeSelectionForItem?.end ?? activeDraftText.length
                  )
                : item.color;
            const normalizedItemColor =
              normalizeHex(activeIndicatorColor) ??
              activeIndicatorColor.toLowerCase();
            const autoMaxWidth = computeAutoMaxTextBoxWidth(item.x, naturalWidth);
            const hasFixedWidth = !item.isLetterBox && item.boxWidth != null;
            const textAlign: TextAlign = hasFixedWidth
              ? (item.align ?? 'left')
              : 'left';
            const fontStyleCss = !item.isLetterBox && item.italic ? 'italic' : 'normal';
            const textDecorationCss =
              !item.isLetterBox && item.underline ? 'underline' : 'none';
            const textBoxStyle: React.CSSProperties = item.isLetterBox
              ? {}
              : hasFixedWidth
                ? {
                    width: `${item.boxWidth}px`,
                    maxWidth: `${item.boxWidth}px`,
                  }
                : {
                    width: 'max-content',
                    maxWidth: `${autoMaxWidth}px`,
                  };

            const commitAndCloseEditor = () => {
              const finalRaw = textareaRef.current
                ? textareaRef.current.value
                : editingDraftText;
              isComposingRef.current = false;
              const finalVal = item.isLetterBox
                ? finalRaw.replace(/[^a-zA-Z0-9]/g, '').slice(-1).toUpperCase()
                : finalRaw;
              if (finalVal !== item.text) {
                onUpdateTextLive(item.id, (prev) => ({
                  ...prev,
                  text: finalVal,
                  colorSpans: item.isLetterBox
                    ? undefined
                    : shiftTextColorSpansOnEdit(
                        prev.text,
                        finalVal,
                        prev.colorSpans,
                        prev.color,
                        currentTypingColor
                      ),
                }));
              }
              setCurrentTextSelection(null);
              setCurrentTypingColor(null);
              onEditTextId(null);
              onSelectEntity(null);
              onFlushPendingGesture();
            };

            return (
              <div
                key={item.id}
                className={`worksheet-text-item ${
                  item.isLetterBox ? 'is-letter-box' : ''
                } ${hasFixedWidth ? 'has-fixed-width' : ''} ${
                  isSelected ? 'is-selected' : ''
                } ${isEditing ? 'is-editing' : ''} ${
                  isTextTool(activeTool) ? 'in-text-mode' : ''
                }`}
                data-testid={`text-item-${item.id}`}
                style={{
                  left: `${item.x}px`,
                  top: `${item.y}px`,
                  pointerEvents: isTextTool(activeTool) ? 'auto' : 'none',
                }}
                onPointerDown={(e) => handleTextBoxPointerDown(e, item)}
                onPointerMove={handleTextBoxPointerMove}
                onPointerUp={(e) => handleTextBoxPointerUp(e, item)}
                onPointerCancel={(e) => handleTextBoxPointerUp(e, item)}
                onDoubleClick={(e) => {
                  if (!isTextTool(activeTool)) return;
                  e.stopPropagation();
                  onFocusPane?.();
                  onSelectEntity({ kind: 'text', id: item.id });
                  onEditTextId(item.id);
                }}
              >
                {showToolbar && (
                  <div
                    className={`text-item-toolbar ${
                      !item.isLetterBox || activeTextPopover?.itemId === item.id
                        ? 'is-multiline-toolbar'
                        : ''
                    } ${placeToolbarBelow ? 'place-below' : 'place-above'}`}
                    style={{
                      transform: `scale(${1 / scale})`,
                      transformOrigin: placeToolbarBelow
                        ? 'top left'
                        : 'bottom left',
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    {!item.isLetterBox && (
                      <div className="text-toolbar-row">
                        <button
                          type="button"
                          className={`text-mini-btn is-icon ${
                            item.italic ? 'is-active' : ''
                          }`}
                          data-testid="btn-text-italic"
                          title="In nghiêng (Ctrl+I)"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleToggleTextItalic(item, isEditing)}
                        >
                          <Italic size={13} />
                        </button>
                        <button
                          type="button"
                          className={`text-mini-btn is-icon ${
                            item.underline ? 'is-active' : ''
                          }`}
                          data-testid="btn-text-underline"
                          title="Gạch chân (Ctrl+U)"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleToggleTextUnderline(item, isEditing)}
                        >
                          <Underline size={13} />
                        </button>
                        <span className="text-toolbar-sep" aria-hidden="true" />
                        <button
                          type="button"
                          className={`text-mini-btn is-icon ${
                            textAlign === 'left' ? 'is-active' : ''
                          }`}
                          data-testid="btn-text-align-left"
                          title="Căn trái"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            handleChangeTextAlign(item, isEditing, 'left')
                          }
                        >
                          <AlignLeft size={13} />
                        </button>
                        <button
                          type="button"
                          className={`text-mini-btn is-icon ${
                            textAlign === 'center' ? 'is-active' : ''
                          }`}
                          data-testid="btn-text-align-center"
                          title="Căn giữa"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            handleChangeTextAlign(item, isEditing, 'center')
                          }
                        >
                          <AlignCenter size={13} />
                        </button>
                        <button
                          type="button"
                          className={`text-mini-btn is-icon ${
                            textAlign === 'right' ? 'is-active' : ''
                          }`}
                          data-testid="btn-text-align-right"
                          title="Căn phải"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            handleChangeTextAlign(item, isEditing, 'right')
                          }
                        >
                          <AlignRight size={13} />
                        </button>
                        <span className="text-toolbar-sep" aria-hidden="true" />
                        <button
                          type="button"
                          className={`text-mini-btn ${
                            hasFixedWidth ? 'is-active' : ''
                          }`}
                          data-testid="btn-text-wrap-toggle"
                          title={
                            hasFixedWidth
                              ? 'Đang cố định khung wrap — bấm để chuyển về tự do'
                              : 'Cố định khung & xuống dòng theo bề rộng'
                          }
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleToggleTextWrap(item, isEditing)}
                        >
                          <WrapText size={13} />
                          <span>
                            {hasFixedWidth
                              ? `${Math.round(item.boxWidth ?? 0)}px`
                              : 'Wrap'}
                          </span>
                        </button>
                        <span className="text-toolbar-sep" aria-hidden="true" />
                        <button
                          type="button"
                          className={`text-mini-btn text-line-height-btn ${
                            isLineHeightPopoverOpen ? 'is-active' : ''
                          }`}
                          data-testid="btn-text-line-height"
                          title="Chỉnh khoảng cách dòng (Line height)"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            setActiveTextPopover((prev) =>
                              prev?.itemId === item.id &&
                              prev.panel === 'line-height'
                                ? null
                                : { itemId: item.id, panel: 'line-height' }
                            )
                          }
                        >
                          <span>LH {formattedLineHeight}</span>
                        </button>
                      </div>
                    )}

                    <div className="text-toolbar-row">
                      {isEditing ? (
                        <button
                          type="button"
                          className="text-mini-btn primary"
                          data-testid="btn-text-done"
                          title="Finish writing"
                          onClick={commitAndCloseEditor}
                        >
                          <Check size={14} />
                          <span>Done</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="text-mini-btn"
                            data-testid="btn-text-edit"
                            title="Edit text"
                            onClick={() => onEditTextId(item.id)}
                          >
                            <Pencil size={13} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            className="text-mini-btn"
                            title="Smaller text"
                            onClick={() => changeTextItemSize(item, -4)}
                          >
                            A-
                          </button>
                          <button
                            type="button"
                            className="text-mini-btn"
                            title="Larger text"
                            onClick={() => changeTextItemSize(item, 4)}
                          >
                            A+
                          </button>
                        </>
                      )}
                      {isEditing && !item.isLetterBox && (
                        <>
                          <button
                            type="button"
                            className="text-mini-btn"
                            title="Smaller text"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => changeTextItemSize(item, -4)}
                          >
                            A-
                          </button>
                          <button
                            type="button"
                            className="text-mini-btn"
                            title="Larger text"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => changeTextItemSize(item, 4)}
                          >
                            A+
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className={`text-mini-btn text-color-btn ${
                          isColorPopoverOpen ? 'is-active' : ''
                        }`}
                        data-testid="btn-text-item-color"
                        title="Đổi màu riêng cho khung chữ này"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          setActiveTextPopover((prev) =>
                            prev?.itemId === item.id && prev.panel === 'color'
                              ? null
                              : { itemId: item.id, panel: 'color' }
                          )
                        }
                      >
                        <span
                          className="text-color-swatch-bar"
                          style={{ backgroundColor: activeIndicatorColor }}
                          aria-hidden="true"
                        />
                        <span>Màu</span>
                      </button>
                      <button
                        type="button"
                        className="text-mini-btn danger"
                        title="Delete text"
                        onClick={() => {
                          onEditTextId(null);
                          onSelectEntity(null);
                          onDeleteText(item.id);
                        }}
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>

                    {isLineHeightPopoverOpen && !item.isLetterBox && (
                      <div
                        className="text-toolbar-popover"
                        data-testid="text-line-height-popover"
                      >
                        <div className="text-popover-stepper">
                          <span className="text-popover-label">Giãn dòng</span>
                          <div className="text-popover-stepper-controls">
                            <button
                              type="button"
                              className="text-mini-btn is-icon"
                              data-testid="btn-text-line-height-dec"
                              title="Giảm khoảng cách dòng (-0.05)"
                              disabled={effectiveLineHeight <= MIN_TEXT_LINE_HEIGHT}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() =>
                                handleChangeTextLineHeight(
                                  item,
                                  isEditing,
                                  effectiveLineHeight - 0.05
                                )
                              }
                            >
                              <Minus size={12} />
                            </button>
                            <span
                              className="text-popover-value"
                              data-testid="text-line-height-value"
                            >
                              {effectiveLineHeight.toFixed(2)}x
                            </span>
                            <button
                              type="button"
                              className="text-mini-btn is-icon"
                              data-testid="btn-text-line-height-inc"
                              title="Tăng khoảng cách dòng (+0.05)"
                              disabled={effectiveLineHeight >= MAX_TEXT_LINE_HEIGHT}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() =>
                                handleChangeTextLineHeight(
                                  item,
                                  isEditing,
                                  effectiveLineHeight + 0.05
                                )
                              }
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                        <div className="text-popover-presets">
                          {TEXT_LINE_HEIGHT_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              className={`text-mini-btn text-popover-preset-btn ${
                                Math.abs(effectiveLineHeight - preset) < 0.001
                                  ? 'is-active'
                                  : ''
                              }`}
                              data-testid={`btn-line-height-${preset}`}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() =>
                                handleChangeTextLineHeight(
                                  item,
                                  isEditing,
                                  preset
                                )
                              }
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {isColorPopoverOpen && (
                      <div
                        className="text-toolbar-popover"
                        data-testid="text-color-popover"
                      >
                        {isEditing && !item.isLetterBox && (
                          hasSelectionInItem ? (
                            <div
                              className="text-popover-hint"
                              data-testid="text-color-selection-hint"
                            >
                              Đang bôi đen <strong>{selectionLength}</strong> ký tự
                            </div>
                          ) : activeDraftText.length > 0 ? (
                            <div className="text-popover-target-row">
                              <button
                                type="button"
                                className={`text-mini-btn text-popover-target-btn ${
                                  effectiveEditColorScope === 'whole'
                                    ? 'is-active'
                                    : ''
                                }`}
                                title="Đổi màu toàn bộ khung chữ"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setColorApplyScope('whole')}
                              >
                                Toàn khung
                              </button>
                              <button
                                type="button"
                                className={`text-mini-btn text-popover-target-btn ${
                                  effectiveEditColorScope === 'next'
                                    ? 'is-active'
                                    : ''
                                }`}
                                title="Đặt màu cho các chữ gõ tiếp theo (hoặc bôi đen để tô riêng)"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setColorApplyScope('next')}
                              >
                                Chữ gõ tiếp
                              </button>
                            </div>
                          ) : null
                        )}
                        <div className="text-popover-swatches">
                          {COLOUR_PALETTE.map((colour) => {
                            const swatchHex =
                              normalizeHex(colour.textHex) ??
                              colour.textHex.toLowerCase();
                            const isCurrent = normalizedItemColor === swatchHex;
                            return (
                              <button
                                key={colour.id}
                                type="button"
                                className={`text-popover-swatch ${
                                  isCurrent ? 'is-active' : ''
                                }`}
                                data-testid={`btn-text-color-${colour.id}`}
                                title={colour.label}
                                style={{ backgroundColor: colour.textHex }}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  handleChangeTextColor(
                                    item,
                                    isEditing,
                                    colour.textHex
                                  );
                                  setActiveTextPopover(null);
                                }}
                              />
                            );
                          })}
                          {recentCustomColours.map((colour) => {
                            const swatchHex =
                              normalizeHex(colour.textHex) ??
                              colour.textHex.toLowerCase();
                            const isCurrent = normalizedItemColor === swatchHex;
                            return (
                              <button
                                key={colour.id}
                                type="button"
                                className={`text-popover-swatch ${
                                  isCurrent ? 'is-active' : ''
                                }`}
                                title={`Màu đã chọn (${colour.label})`}
                                style={{ backgroundColor: colour.textHex }}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  handleChangeTextColor(
                                    item,
                                    isEditing,
                                    colour.textHex
                                  );
                                  setActiveTextPopover(null);
                                }}
                              />
                            );
                          })}
                          <label
                            className="text-popover-custom-color"
                            title="Chọn màu tùy ý cho chữ"
                          >
                            <input
                              type="color"
                              data-testid="input-text-item-custom-color"
                              value={
                                normalizeHex(activeIndicatorColor) ?? '#1d4ed8'
                              }
                              onChange={(e) =>
                                handleChangeTextColor(
                                  item,
                                  isEditing,
                                  e.target.value,
                                  { preserveNativePickerFocus: true }
                                )
                              }
                              onBlur={(e) => {
                                const hex = normalizeHex(e.currentTarget.value);
                                if (hex) {
                                  onCommitCustomColour?.(
                                    buildCustomColourOption(hex)
                                  );
                                }
                              }}
                            />
                            <span aria-hidden="true">+</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {!item.isLetterBox && showToolbar && (
                  <div
                    className={`text-resize-handle ${
                      resizingTextWidth?.id === item.id ? 'is-dragging' : ''
                    }`}
                    data-testid={`text-resize-handle-${item.id}`}
                    title="Kéo trái/phải để chỉnh bề rộng khung chữ (tự xuống dòng)"
                    style={{
                      width: `${Math.max(8, Math.round(10 / scale))}px`,
                      right: `-${Math.max(5, Math.round(6 / scale))}px`,
                    }}
                    onPointerDown={(e) =>
                      handleTextResizePointerDown(e, item, isEditing)
                    }
                    onPointerMove={handleTextResizePointerMove}
                    onPointerUp={(e) => handleTextResizePointerUp(e, isEditing)}
                    onPointerCancel={(e) =>
                      handleTextResizePointerUp(e, isEditing)
                    }
                  >
                    <span
                      className="text-resize-pill"
                      style={{
                        transform: `scale(${1 / scale})`,
                      }}
                    />
                    {resizingTextWidth?.id === item.id && (
                      <span
                        className="text-resize-width-badge"
                        style={{
                          transform: `scale(${1 / scale})`,
                        }}
                      >
                        {resizingTextWidth.width}px
                      </span>
                    )}
                  </div>
                )}

                {isEditing ? (
                  <div
                    ref={(el) => {
                      textBoxElemRefs.current[item.id] = el;
                    }}
                    className={`text-autogrow-wrap ${
                      item.isLetterBox
                        ? 'is-letter-box-wrap'
                        : 'is-wrap-enabled is-rich-editing'
                    }`}
                    style={textBoxStyle}
                  >
                    <span
                      className={`text-autogrow-mirror ${
                        !item.isLetterBox ? 'is-wrap-enabled' : ''
                      }`}
                      aria-hidden="true"
                      style={{
                        fontFamily: WORKSHEET_FONT_FAMILY,
                        fontWeight: WORKSHEET_FONT_WEIGHT,
                        fontStyle: fontStyleCss,
                        textDecoration: 'none',
                        textAlign,
                        fontSize: `${item.fontSize}px`,
                        lineHeight: `${lineHeightPx}px`,
                      }}
                    >
                      {item.isLetterBox ? (
                        editingDraftText || 'A'
                      ) : editingDraftText.length > 0 ? (
                        textColorSegments.map((seg, segIdx) => (
                          <span
                            key={segIdx}
                            style={{
                              color: seg.color,
                              textDecoration: textDecorationCss,
                            }}
                          >
                            {seg.text}
                          </span>
                        ))
                      ) : (
                        <span style={{ opacity: 0 }}>Type here</span>
                      )}
                      {'\u200b'}
                    </span>
                    <textarea
                      ref={textareaRef}
                      value={editingDraftText}
                      placeholder={item.isLetterBox ? 'A' : 'Type here'}
                      rows={1}
                      className={`worksheet-text-input ${
                        item.isLetterBox ? 'is-letter-input' : 'is-wrap-enabled'
                      }`}
                      data-testid="active-text-input"
                      style={{
                        fontFamily: WORKSHEET_FONT_FAMILY,
                        fontWeight: WORKSHEET_FONT_WEIGHT,
                        fontStyle: fontStyleCss,
                        textDecoration: item.isLetterBox
                          ? textDecorationCss
                          : 'none',
                        textAlign,
                        fontSize: `${item.fontSize}px`,
                        lineHeight: `${lineHeightPx}px`,
                        color: item.isLetterBox ? item.color : 'transparent',
                        caretColor: item.isLetterBox
                          ? item.color
                          : activeIndicatorColor,
                      }}
                      onSelect={(e) => {
                        if (!item.isLetterBox) {
                          syncTextareaSelection(item.id, e.currentTarget);
                        }
                      }}
                      onMouseUp={(e) => {
                        if (!item.isLetterBox) {
                          syncTextareaSelection(item.id, e.currentTarget);
                        }
                      }}
                      onCompositionStart={() => {
                        isComposingRef.current = true;
                      }}
                      onCompositionUpdate={(e) => {
                        setEditingDraftText(e.currentTarget.value);
                      }}
                      onCompositionEnd={(e) => {
                        isComposingRef.current = false;
                        const rawVal = e.currentTarget.value;
                        if (item.isLetterBox) {
                          const cleaned = rawVal
                            .replace(/[^a-zA-Z0-9]/g, '')
                            .slice(-1)
                            .toUpperCase();
                          setEditingDraftText(cleaned);
                          onUpdateTextLive(item.id, (prev) => ({
                            ...prev,
                            text: cleaned,
                          }));
                        } else {
                          const selStart = e.currentTarget.selectionStart ?? rawVal.length;
                          const selEnd = e.currentTarget.selectionEnd ?? selStart;
                          setEditingDraftText(rawVal);
                          onUpdateTextLive(item.id, (prev) => ({
                            ...prev,
                            text: rawVal,
                            colorSpans: shiftTextColorSpansOnEdit(
                              prev.text,
                              rawVal,
                              prev.colorSpans,
                              prev.color,
                              currentTypingColor
                            ),
                          }));
                          setCurrentTextSelection({
                            textId: item.id,
                            start: selStart,
                            end: selEnd,
                          });
                        }
                      }}
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        if (item.isLetterBox) {
                          const cleaned = rawVal
                            .replace(/[^a-zA-Z0-9]/g, '')
                            .slice(-1)
                            .toUpperCase();
                          setEditingDraftText(cleaned);
                          if (!isComposingRef.current) {
                            onUpdateTextLive(item.id, (prev) => ({
                              ...prev,
                              text: cleaned,
                            }));
                          }
                        } else {
                          const selStart = e.currentTarget.selectionStart ?? rawVal.length;
                          const selEnd = e.currentTarget.selectionEnd ?? selStart;
                          setEditingDraftText(rawVal);
                          if (!isComposingRef.current) {
                            onUpdateTextLive(item.id, (prev) => ({
                              ...prev,
                              text: rawVal,
                              colorSpans: shiftTextColorSpansOnEdit(
                                prev.text,
                                rawVal,
                                prev.colorSpans,
                                prev.color,
                                currentTypingColor
                              ),
                            }));
                          }
                          setCurrentTextSelection({
                            textId: item.id,
                            start: selStart,
                            end: selEnd,
                          });
                        }
                      }}
                      onKeyUp={(e) => {
                        if (!item.isLetterBox) {
                          syncTextareaSelection(item.id, e.currentTarget);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.nativeEvent.isComposing ||
                          e.keyCode === 229 ||
                          isComposingRef.current
                        ) {
                          return;
                        }
                        if (
                          !item.isLetterBox &&
                          (e.ctrlKey || e.metaKey) &&
                          !e.altKey
                        ) {
                          const lower = e.key.toLowerCase();
                          if (lower === 'i') {
                            e.preventDefault();
                            handleToggleTextItalic(item, true);
                            return;
                          }
                          if (lower === 'u') {
                            e.preventDefault();
                            handleToggleTextUnderline(item, true);
                            return;
                          }
                        }
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          commitAndCloseEditor();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          commitAndCloseEditor();
                        }
                      }}
                    />
                  </div>
                ) : (
                  <div
                    ref={(el) => {
                      textBoxElemRefs.current[item.id] = el;
                    }}
                    className={`worksheet-text-display ${
                      !item.isLetterBox ? 'is-wrap-enabled' : ''
                    }`}
                    style={{
                      fontFamily: WORKSHEET_FONT_FAMILY,
                      fontWeight: WORKSHEET_FONT_WEIGHT,
                      fontStyle: fontStyleCss,
                      textDecoration: 'none',
                      textAlign,
                      fontSize: `${item.fontSize}px`,
                      lineHeight: `${lineHeightPx}px`,
                      color: item.color,
                      ...textBoxStyle,
                    }}
                  >
                    {textColorSegments.length > 0
                      ? textColorSegments.map((seg, segIdx) => (
                          <span
                            key={segIdx}
                            style={{
                              color: seg.color,
                              textDecoration: textDecorationCss,
                            }}
                          >
                            {seg.text}
                          </span>
                        ))
                      : item.text}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Layer 5: Pin Notes Overlay (Sticky notes on PDF / Image) */}
        <div
          className={`pdf-pin-overlay ${
            activeTool === 'note' && !isReadOnly ? 'is-place-mode' : ''
          }`}
          data-testid="pdf-pin-overlay"
          style={{
            pointerEvents:
              activeTool === 'note' && !isReadOnly ? 'auto' : 'none',
          }}
          onPointerDown={handlePinOverlayPointerDown}
        >
          {pinNotes.map((pin, idx) => {
            const isFlashing = flashingPinId === pin.id;
            const isOpen = pinDraft?.id === pin.id;
            const badgeText = pin.evidenceLabel?.trim() || String(idx + 1);
            return (
              <button
                key={pin.id}
                ref={(el) => {
                  pinElemRefs.current[pin.id] = el;
                }}
                type="button"
                className={`pdf-pin-marker ${isOpen ? 'is-selected' : ''} ${
                  isFlashing ? 'is-flashing-glow' : ''
                }`}
                data-testid={`pdf-pin-marker-${pin.id}`}
                data-pin-index={idx + 1}
                data-flashing={isFlashing ? 'true' : undefined}
                style={{
                  left: `${(pin.x / naturalWidth) * 100}%`,
                  top: `${(pin.y / naturalHeight) * 100}%`,
                  backgroundColor: pin.color,
                  pointerEvents: pinsInteractive ? 'auto' : 'none',
                }}
                title={`${pin.evidenceLabel ? `[${pin.evidenceLabel}] ` : ''}${
                  pin.term ? `${pin.term}: ` : ''
                }${pin.note}`}
                onPointerDown={(e) => handlePinButtonPointerDown(e, pin)}
                onPointerMove={handlePinButtonPointerMove}
                onPointerUp={(e) => handlePinButtonPointerUp(e, pin)}
                onPointerCancel={(e) => handlePinButtonPointerUp(e, pin)}
              >
                <Pin size={11} className="pin-marker-icon" />
                <span>{badgeText}</span>
              </button>
            );
          })}

          {/* Floating Pin Note Editor / Reader Card */}
          {pinDraft && (
            <div
              className={`pin-note-popover ${
                (pinDraft.y / naturalHeight) * displayHeight < 210
                  ? 'place-below'
                  : 'place-above'
              }`}
              data-testid="pin-note-popover"
              style={{
                left: `${Math.max(
                  150,
                  Math.min(
                    displayWidth - 150,
                    (pinDraft.x / naturalWidth) * displayWidth
                  )
                )}px`,
                top: `${(pinDraft.y / naturalHeight) * displayHeight}px`,
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {isReadOnly ? (
                <div className="pin-popover-readonly">
                  <div className="pin-popover-header">
                    <span
                      className="pin-popover-badge"
                      style={{ backgroundColor: pinDraft.color }}
                    >
                      {pinDraft.evidenceLabel || 'Ghi chú'}
                    </span>
                    <strong className="pin-readonly-term">
                      {pinDraft.term || 'Ghi chú đính kèm'}
                    </strong>
                    <button
                      type="button"
                      className="popover-close-btn"
                      onClick={() => setPinDraft(null)}
                      aria-label="Đóng ghi chú"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <p className="pin-readonly-body">{pinDraft.note}</p>
                </div>
              ) : (
                <form
                  className="pin-popover-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!pinDraft.note.trim()) return;
                    const noteId =
                      pinDraft.id ||
                      `pin-${Date.now()}-${Math.random()
                        .toString(36)
                        .slice(2, 7)}`;
                    onUpsertPinNote({
                      id: noteId,
                      x: pinDraft.x,
                      y: pinDraft.y,
                      note: pinDraft.note.trim(),
                      term: pinDraft.term.trim() || undefined,
                      evidenceLabel: pinDraft.evidenceLabel.trim() || undefined,
                      color: pinDraft.color,
                    });
                    clearPinFlashGlow();
                    setPinDraft(null);
                  }}
                >
                  <div className="pin-popover-header">
                    <div className="pin-swatches-row">
                      {PIN_NOTE_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          className={`inspector-swatch-btn ${
                            pinDraft.color.toLowerCase() === hex.toLowerCase()
                              ? 'is-selected'
                              : ''
                          }`}
                          style={{ backgroundColor: hex }}
                          title="Chọn màu ghim"
                          onClick={() =>
                            setPinDraft((prev) =>
                              prev ? { ...prev, color: hex } : prev
                            )
                          }
                        />
                      ))}
                    </div>

                    <select
                      className="pin-tag-select"
                      data-testid="select-pin-evidence-tag"
                      value={pinDraft.evidenceLabel}
                      onChange={(e) =>
                        setPinDraft((prev) =>
                          prev
                            ? { ...prev, evidenceLabel: e.target.value }
                            : prev
                        )
                      }
                      aria-label="Nhãn câu hỏi cho ghim"
                    >
                      <option value="">Từ vựng / Note</option>
                      {PIN_EVIDENCE_TAGS.map((tag) => (
                        <option key={tag} value={tag}>
                          Dẫn chứng {tag}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="popover-close-btn"
                      data-testid="btn-cancel-pin-note"
                      onClick={() => {
                        clearPinFlashGlow();
                        setPinDraft(null);
                      }}
                      aria-label="Đóng ghi chú"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <input
                    type="text"
                    className="pin-term-input"
                    data-testid="input-pin-term"
                    value={pinDraft.term}
                    onChange={(e) =>
                      setPinDraft((prev) =>
                        prev ? { ...prev, term: e.target.value } : prev
                      )
                    }
                    placeholder="Từ khóa / cụm cần chú ý (tùy chọn)..."
                  />

                  <textarea
                    className="pin-body-textarea"
                    data-testid="input-pin-note"
                    rows={2}
                    value={pinDraft.note}
                    onChange={(e) =>
                      setPinDraft((prev) =>
                        prev ? { ...prev, note: e.target.value } : prev
                      )
                    }
                    placeholder="Nhập nghĩa từ mới, giải thích đáp án hoặc ghi chú..."
                    autoFocus
                  />

                  <div className="pin-popover-footer">
                    {pinDraft.id && (
                      <button
                        type="button"
                        className="popover-action-btn is-danger"
                        data-testid="btn-delete-pin-note"
                        onClick={() => {
                          if (pinDraft.id) {
                            onDeletePinNote(pinDraft.id);
                          }
                          clearPinFlashGlow();
                          setPinDraft(null);
                        }}
                      >
                        <Trash2 size={13} />
                        <span>Xóa ghim</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      className="popover-action-btn is-primary"
                      data-testid="btn-save-pin-note"
                      disabled={!pinDraft.note.trim()}
                    >
                      <Check size={13} />
                      <span>{pinDraft.id ? 'Lưu sửa' : 'Lưu ghim'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Layer 6: Teacher Live Laser Pointer */}
        {laserPointer &&
          laserPointer.active &&
          laserPointer.pageId === page.id && (
            <div
              className="live-laser-dot"
              data-testid="live-laser-dot"
              style={{
                left: `${(laserPointer.x / naturalWidth) * 100}%`,
                top: `${(laserPointer.y / naturalHeight) * 100}%`,
              }}
            />
          )}

        {/* Layer 7: Isolated Live Remote Cursors Overlay */}
        <RemoteCursorsOverlay
          enabled={remoteCursorsEnabled}
          boardKey={cursorBoardKey}
          pageId={page.id}
          naturalWidth={naturalWidth}
          naturalHeight={naturalHeight}
          selfParticipantId={selfParticipantId}
          subscribeCursors={subscribeCursors}
          getCursorsSnapshot={getCursorsSnapshot}
        />
      </div>
    </div>

    {/* Compact Sticky Notes Tray below PDF/Image viewport */}
    {pinNotes.length > 0 && (
      <div
        className="pdf-notes-tray"
        data-testid="pdf-notes-tray"
        onPointerDown={() => onFocusPane?.()}
      >
        <div className="pdf-notes-tray-header">
          <StickyNote size={13} />
          <span>
            Ghi chú trên trang ({pinNotes.length}) — bấm để xem, phát sáng &amp;
            sửa
          </span>
        </div>
        <div className="pdf-notes-chips">
          {pinNotes.map((pin, idx) => {
            const isSelected = pinDraft?.id === pin.id;
            return (
              <div
                key={pin.id}
                role="button"
                tabIndex={0}
                className={`pdf-note-chip is-clickable ${
                  isSelected ? 'is-selected' : ''
                }`}
                data-testid="pdf-note-chip"
                onClick={() => openExistingPinEditor(pin, true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openExistingPinEditor(pin, true);
                  }
                }}
                title="Bấm để cuộn & phát sáng ghim này trên trang PDF"
              >
                <span
                  className="pdf-note-chip-badge"
                  style={{ backgroundColor: pin.color }}
                >
                  {pin.evidenceLabel?.trim() || `#${idx + 1}`}
                </span>
                {pin.term && <strong>{pin.term}:</strong>}
                <span className="pdf-note-chip-text">{pin.note}</span>
                {!isReadOnly && (
                  <Pencil size={11} className="chip-edit-icon" />
                )}
                {!isReadOnly && (
                  <button
                    type="button"
                    className="chip-remove-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (pinDraft?.id === pin.id) setPinDraft(null);
                      clearPinFlashGlow();
                      onDeletePinNote(pin.id);
                    }}
                    aria-label="Xóa ghim ghi chú"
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
  </div>
  );
};
