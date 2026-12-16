import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Maximize,
  Settings2,
  SlidersHorizontal,
} from 'lucide-react';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { ConfirmModal } from './components/ConfirmModal';
import { PageNavigationBar } from './components/PageNavigationBar';
import { SettingsModal } from './components/SettingsModal';
import { StudentToolbar } from './components/StudentToolbar';
import { TeacherPanel } from './components/TeacherPanel';
import { VerticalToolSidebar } from './components/VerticalToolSidebar';
import { WorksheetStage, type SelectedEntity } from './components/WorksheetStage';
import {
  COLOUR_PALETTE,
  DEFAULT_APP_SETTINGS,
  ENGINE_PRESETS,
  LEGACY_SETTINGS_STORAGE_KEY,
  MAX_ZOOM,
  MIN_ZOOM,
  SETTINGS_STORAGE_KEY,
  ZOOM_STEP,
  toNaturalSize,
} from './constants';
import { useWorkHistory } from './hooks/useWorkHistory';
import type {
  AppSettings,
  AudioAsset,
  ColourOption,
  EnginePresetId,
  ToolType,
  WorksheetPage,
} from './types';
import {
  exportAllPagesToPdfBlob,
  exportWorksheetToPngBlob,
} from './utils/canvasRender';
import { loadAudioFile, loadWorksheetFiles } from './utils/fileLoaders';
import './App.css';

function loadSavedSettings(): AppSettings {
  try {
    const raw =
      window.localStorage.getItem(SETTINGS_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APP_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      verticalPalette:
        typeof parsed.verticalPalette === 'boolean'
          ? parsed.verticalPalette
          : DEFAULT_APP_SETTINGS.verticalPalette,
      singleLineRibbon:
        typeof parsed.singleLineRibbon === 'boolean'
          ? parsed.singleLineRibbon
          : DEFAULT_APP_SETTINGS.singleLineRibbon,
      ctrlWheelZoom:
        typeof parsed.ctrlWheelZoom === 'boolean'
          ? parsed.ctrlWheelZoom
          : DEFAULT_APP_SETTINGS.ctrlWheelZoom,
      spacebarPan:
        typeof parsed.spacebarPan === 'boolean'
          ? parsed.spacebarPan
          : DEFAULT_APP_SETTINGS.spacebarPan,
      shiftAxisLock:
        typeof parsed.shiftAxisLock === 'boolean'
          ? parsed.shiftAxisLock
          : DEFAULT_APP_SETTINGS.shiftAxisLock,
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export const App: React.FC = () => {
  const [pages, setPages] = useState<WorksheetPage[]>([]);
  const [leftPageIndex, setLeftPageIndex] = useState<number>(0);
  const [rightPageIndex, setRightPageIndex] = useState<number>(1);
  const [isSplitView, setIsSplitView] = useState<boolean>(false);
  const [focusedSlot, setFocusedSlot] = useState<'left' | 'right'>('left');

  const [audio, setAudio] = useState<AudioAsset | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isTeacherDrawerOpen, setIsTeacherDrawerOpen] = useState<boolean>(true);
  const [isStudentFullscreen, setIsStudentFullscreen] = useState<boolean>(false);
  const usedNativeFullscreenRef = useRef<boolean>(false);

  // App UI & shortcut settings
  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);

  // Student tool & engine states
  const [activeTool, setActiveTool] = useState<ToolType>('colour');
  const [showAllToolsOverride, setShowAllToolsOverride] = useState<boolean>(false);
  const [isSpaceHeld, setIsSpaceHeld] = useState<boolean>(false);
  const isCanvasHoveredRef = useRef<boolean>(false);

  const [selectedColour, setSelectedColour] = useState<ColourOption>(
    COLOUR_PALETTE[1]
  ); // Blue default
  const [logicalBrushSize, setLogicalBrushSize] = useState<number>(22);
  const [logicalLineWidth, setLogicalLineWidth] = useState<number>(5);
  const [logicalStampSize, setLogicalStampSize] = useState<number>(20);
  const [logicalTextSize, setLogicalTextSize] = useState<number>(24);

  // Vector entity selection & active text input
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  // Zoom factor (1.0 = Fit to pane)
  const [zoomFactor, setZoomFactor] = useState<number>(1);

  // Modals & export state
  const [showClearModal, setShowClearModal] = useState<boolean>(false);
  const [pendingUploadRequest, setPendingUploadRequest] = useState<{
    files: File[];
    append: boolean;
  } | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Track object URLs for cleanup on unmount
  const pageUrlsRef = useRef<string[]>([]);
  const audioUrlRef = useRef<string | null>(null);

  const {
    getPageSnapshot,
    canUndoPage,
    canRedoPage,
    pageHasWork,
    anyPageHasWork,
    beginGesture,
    flushPendingGesture,
    addStroke,
    addLine,
    updateLineLive,
    commitLineChange,
    deleteLine,
    addStamp,
    updateStampLive,
    commitStampChange,
    deleteStamp,
    createTextDraft,
    updateTextLive,
    commitTextChange,
    deleteText,
    undoPage,
    redoPage,
    clearPage,
    resetAllPages,
  } = useWorkHistory();

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    if (!settings.spacebarPan) {
      setIsSpaceHeld(false);
    }
  }, [settings.spacebarPan]);

  // Sync with browser native Fullscreen API (e.g. exiting via Esc in OS fullscreen)
  useEffect(() => {
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        usedNativeFullscreenRef.current = true;
      } else if (usedNativeFullscreenRef.current) {
        usedNativeFullscreenRef.current = false;
        setIsStudentFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    return () => {
      for (const u of pageUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  const safeLeftIndex = Math.max(0, Math.min(pages.length - 1, leftPageIndex));
  const safeRightIndex = Math.max(0, Math.min(pages.length - 1, rightPageIndex));

  const focusedPageIndex =
    isSplitView && pages.length > 1 && focusedSlot === 'right'
      ? safeRightIndex
      : safeLeftIndex;
  const focusedPage = pages[focusedPageIndex] ?? null;

  const handleEnterStudentFullscreen = useCallback(() => {
    if (focusedPage && editingTextId) {
      setEditingTextId(null);
      flushPendingGesture(focusedPage.id);
    }
    setSelectedEntity(null);
    setIsTeacherDrawerOpen(false);
    setShowAllToolsOverride(false);
    setIsStudentFullscreen(true);

    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement
        .requestFullscreen()
        .then(() => {
          usedNativeFullscreenRef.current = true;
        })
        .catch(() => {
          // Fallback cleanly to in-window edge-to-edge Student Mode if blocked
        });
    }
  }, [focusedPage, editingTextId, flushPendingGesture]);

  const handleExitStudentFullscreen = useCallback(() => {
    setIsStudentFullscreen(false);
    if (document.fullscreenElement && document.exitFullscreen) {
      usedNativeFullscreenRef.current = false;
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Ensure activeTool matches focused page's Engine Preset unless All Tools override is on
  useEffect(() => {
    if (!focusedPage) return;
    const preset = ENGINE_PRESETS[focusedPage.enginePreset] ?? ENGINE_PRESETS.all;
    if (
      focusedPage.enginePreset !== 'all' &&
      !showAllToolsOverride &&
      !preset.tools.includes(activeTool)
    ) {
      setActiveTool(preset.defaultTool);
    }
  }, [focusedPage, showAllToolsOverride, activeTool]);

  const clearSelectionAndFlush = useCallback(() => {
    if (focusedPage && editingTextId) {
      setEditingTextId(null);
      flushPendingGesture(focusedPage.id);
    }
    setSelectedEntity(null);
  }, [focusedPage, editingTextId, flushPendingGesture]);

  const applyWorksheetUpload = useCallback(
    async (files: File[], append: boolean) => {
      setUploadError(null);
      setLoadingStatus('Đang đọc file đề bài...');
      try {
        const newPages = await loadWorksheetFiles(files, (status) =>
          setLoadingStatus(status)
        );

        if (append && pages.length > 0) {
          pageUrlsRef.current.push(...newPages.map((p) => p.url));
          setPages((prev) => [...prev, ...newPages]);
        } else {
          for (const u of pageUrlsRef.current) {
            URL.revokeObjectURL(u);
          }
          pageUrlsRef.current = newPages.map((p) => p.url);
          setPages(newPages);
          resetAllPages();
          setLeftPageIndex(0);
          setRightPageIndex(newPages.length > 1 ? 1 : 0);
          setFocusedSlot('left');
          if (newPages.length <= 1) {
            setIsSplitView(false);
          }
          setSelectedEntity(null);
          setEditingTextId(null);
          setZoomFactor(1);
        }
      } catch (err) {
        setUploadError(
          err instanceof Error
            ? err.message
            : 'Không thể tải file đề bài. Vui lòng thử lại.'
        );
      } finally {
        setLoadingStatus(null);
      }
    },
    [pages.length, resetAllPages]
  );

  const handleRequestUploadWorksheets = useCallback(
    (files: File[], append: boolean) => {
      if (!append && pages.length > 0 && anyPageHasWork) {
        setPendingUploadRequest({ files, append: false });
        return;
      }
      void applyWorksheetUpload(files, append);
    },
    [pages.length, anyPageHasWork, applyWorksheetUpload]
  );

  const handleUploadAudio = useCallback(async (file: File) => {
    setUploadError(null);
    try {
      const loaded = await loadAudioFile(file);
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      audioUrlRef.current = loaded.url;
      setAudio(loaded);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Không thể tải file audio. Vui lòng thử lại.'
      );
    }
  }, []);

  const handleRemoveAudio = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setAudio(null);
  }, []);

  const handleSelectActivePage = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(pages.length - 1, nextIndex));
      clearSelectionAndFlush();
      setShowAllToolsOverride(false);
      setLeftPageIndex(clamped);
      setFocusedSlot('left');
      if (isSplitView && pages.length > 1) {
        const nextRight =
          clamped + 1 < pages.length ? clamped + 1 : Math.max(0, clamped - 1);
        setRightPageIndex(nextRight);
      }
    },
    [pages.length, isSplitView, clearSelectionAndFlush]
  );

  const handleSelectCompanionPage = useCallback(
    (nextRightIndex: number) => {
      const clamped = Math.max(0, Math.min(pages.length - 1, nextRightIndex));
      clearSelectionAndFlush();
      setRightPageIndex(clamped);
    },
    [pages.length, clearSelectionAndFlush]
  );

  const handleToggleSplitView = useCallback(() => {
    if (pages.length <= 1) return;
    clearSelectionAndFlush();
    setIsSplitView((prev) => {
      const next = !prev;
      if (next) {
        const paired =
          safeLeftIndex + 1 < pages.length
            ? safeLeftIndex + 1
            : Math.max(0, safeLeftIndex - 1);
        setRightPageIndex(paired);
        setFocusedSlot('left');
      } else {
        // Keep whichever page the student was focused on
        setLeftPageIndex(focusedPageIndex);
        setFocusedSlot('left');
      }
      return next;
    });
  }, [pages.length, safeLeftIndex, focusedPageIndex, clearSelectionAndFlush]);

  const handleChangePageEngine = useCallback(
    (pageId: string, preset: EnginePresetId) => {
      setPages((prev) =>
        prev.map((p) => (p.id === pageId ? { ...p, enginePreset: preset } : p))
      );
      setShowAllToolsOverride(false);
      if (preset !== 'all') {
        setActiveTool(ENGINE_PRESETS[preset].defaultTool);
      }
    },
    []
  );

  const handleApplyEngineToAllPages = useCallback((preset: EnginePresetId) => {
    setPages((prev) => prev.map((p) => ({ ...p, enginePreset: preset })));
    setShowAllToolsOverride(false);
    if (preset !== 'all') {
      setActiveTool(ENGINE_PRESETS[preset].defaultTool);
    }
  }, []);

  const handleRemovePage = useCallback(
    (pageId: string) => {
      if (pages.length <= 1) return;
      clearSelectionAndFlush();
      setPages((prev) => {
        const removed = prev.find((p) => p.id === pageId);
        if (removed) {
          URL.revokeObjectURL(removed.url);
          pageUrlsRef.current = pageUrlsRef.current.filter(
            (u) => u !== removed.url
          );
        }
        const remaining = prev.filter((p) => p.id !== pageId);
        if (remaining.length <= 1) {
          setIsSplitView(false);
          setLeftPageIndex(0);
          setRightPageIndex(0);
          setFocusedSlot('left');
        } else {
          setLeftPageIndex((idx) => Math.min(idx, remaining.length - 1));
          setRightPageIndex((idx) => Math.min(idx, remaining.length - 1));
        }
        return remaining;
      });
    },
    [pages.length, clearSelectionAndFlush]
  );

  const handleSelectTool = useCallback(
    (nextTool: ToolType) => {
      if (focusedPage && editingTextId) {
        setEditingTextId(null);
        flushPendingGesture(focusedPage.id);
      }
      setSelectedEntity(null);
      setIsSpaceHeld(false);
      // Switch to bright Yellow automatically if choosing Highlighter while Black/Grey is selected
      if (
        nextTool === 'highlighter' &&
        (selectedColour.id === 'black' || selectedColour.id === 'grey')
      ) {
        setSelectedColour(COLOUR_PALETTE[3]); // Yellow
      }
      setActiveTool(nextTool);
    },
    [focusedPage, editingTextId, flushPendingGesture, selectedColour.id]
  );

  const effectiveTool: ToolType =
    isSpaceHeld && settings.spacebarPan ? 'pan' : activeTool;

  const handleSelectColour = useCallback(
    (colour: ColourOption) => {
      setSelectedColour(colour);
      if (!focusedPage || !selectedEntity) return;

      const pid = focusedPage.id;
      if (
        selectedEntity.kind === 'text' &&
        (effectiveTool === 'text' || effectiveTool === 'letter')
      ) {
        if (editingTextId === selectedEntity.id) {
          updateTextLive(pid, selectedEntity.id, (prev) => ({
            ...prev,
            color: colour.textHex,
          }));
        } else {
          commitTextChange(pid, selectedEntity.id, (prev) => ({
            ...prev,
            color: colour.textHex,
          }));
        }
      } else if (selectedEntity.kind === 'line' && effectiveTool === 'line') {
        commitLineChange(pid, selectedEntity.id, (prev) => ({
          ...prev,
          color: colour.textHex,
        }));
      } else if (
        selectedEntity.kind === 'stamp' &&
        (effectiveTool === 'tick' ||
          effectiveTool === 'cross' ||
          effectiveTool === 'circle')
      ) {
        commitStampChange(pid, selectedEntity.id, (prev) => ({
          ...prev,
          color: colour.textHex,
        }));
      }
    },
    [
      focusedPage,
      selectedEntity,
      effectiveTool,
      editingTextId,
      updateTextLive,
      commitTextChange,
      commitLineChange,
      commitStampChange,
    ]
  );

  const handleChangeTextSize = useCallback(
    (nextLogicalSize: number) => {
      setLogicalTextSize(nextLogicalSize);
      if (
        focusedPage &&
        (effectiveTool === 'text' || effectiveTool === 'letter') &&
        selectedEntity?.kind === 'text'
      ) {
        const nextNaturalSize = toNaturalSize(
          nextLogicalSize,
          focusedPage.naturalWidth,
          focusedPage.naturalHeight
        );
        if (editingTextId === selectedEntity.id) {
          updateTextLive(focusedPage.id, selectedEntity.id, (prev) => ({
            ...prev,
            fontSize: nextNaturalSize,
          }));
        } else {
          commitTextChange(focusedPage.id, selectedEntity.id, (prev) => ({
            ...prev,
            fontSize: nextNaturalSize,
          }));
        }
      }
    },
    [
      focusedPage,
      effectiveTool,
      selectedEntity,
      editingTextId,
      updateTextLive,
      commitTextChange,
    ]
  );

  const handleUndo = useCallback(() => {
    if (!focusedPage) return;
    setEditingTextId(null);
    setSelectedEntity(null);
    undoPage(focusedPage.id);
  }, [focusedPage, undoPage]);

  const handleRedo = useCallback(() => {
    if (!focusedPage) return;
    setEditingTextId(null);
    setSelectedEntity(null);
    redoPage(focusedPage.id);
  }, [focusedPage, redoPage]);

  // Keyboard shortcuts: Undo, Redo, Delete selected entity, and Spacebar temporary Move
  useEffect(() => {
    const isModalOpen =
      showClearModal || showSettingsModal || pendingUploadRequest !== null;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen || !focusedPage) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        editingTextId !== null ||
        (target !== null &&
          (target.tagName === 'TEXTAREA' ||
            target.tagName === 'INPUT' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable));
      if (isTyping) return;

      if (
        e.code === 'Space' &&
        settings.spacebarPan &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        const isAudioControlFocused =
          !isCanvasHoveredRef.current &&
          target !== null &&
          target.closest('.audio-player-bar') !== null;

        if (!isAudioControlFocused) {
          e.preventDefault();
          if (
            document.activeElement instanceof HTMLElement &&
            document.activeElement.tagName === 'BUTTON'
          ) {
            document.activeElement.blur();
          }
          if (!e.repeat) {
            setIsSpaceHeld(true);
          }
          return;
        }
      }

      const isMod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape' && isStudentFullscreen && !selectedEntity) {
        e.preventDefault();
        handleExitStudentFullscreen();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (isMod && e.key.toLowerCase() === 'y') ||
        (isMod && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedEntity &&
        !editingTextId
      ) {
        e.preventDefault();
        if (selectedEntity.kind === 'text') {
          deleteText(focusedPage.id, selectedEntity.id);
        } else if (selectedEntity.kind === 'line') {
          deleteLine(focusedPage.id, selectedEntity.id);
        } else if (selectedEntity.kind === 'stamp') {
          deleteStamp(focusedPage.id, selectedEntity.id);
        }
        setSelectedEntity(null);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpaceHeld(false);
      }
    };

    const onWindowBlur = () => {
      setIsSpaceHeld(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    showClearModal,
    showSettingsModal,
    pendingUploadRequest,
    focusedPage,
    editingTextId,
    settings.spacebarPan,
    handleUndo,
    handleRedo,
    selectedEntity,
    deleteText,
    deleteLine,
    deleteStamp,
    isStudentFullscreen,
    handleExitStudentFullscreen,
  ]);

  const zoomPercent = Math.round(zoomFactor * 100);

  const handleZoomIn = useCallback(() => {
    setZoomFactor((prev) =>
      Math.min(MAX_ZOOM, Math.round((prev + ZOOM_STEP) * 100) / 100)
    );
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomFactor((prev) =>
      Math.max(MIN_ZOOM, Math.round((prev - ZOOM_STEP) * 100) / 100)
    );
  }, []);

  const handleWheelZoomStep = useCallback((direction: 1 | -1) => {
    setZoomFactor((prev) => {
      const next = Math.round((prev + direction * ZOOM_STEP) * 100) / 100;
      return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    });
  }, []);

  const handleFitScreen = () => {
    setZoomFactor(1);
  };

  const handleCanvasHoverChange = useCallback((hovered: boolean) => {
    isCanvasHoveredRef.current = hovered;
  }, []);

  const triggerDownloadBlob = (blob: Blob, filename: string) => {
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 2500);
  };

  const handleDownloadCurrentPng = async () => {
    if (!focusedPage || isExporting) return;

    if (editingTextId) {
      setEditingTextId(null);
    }
    setSelectedEntity(null);
    flushPendingGesture(focusedPage.id);

    setIsExporting(true);
    try {
      const snapshot = getPageSnapshot(focusedPage.id);
      const blob = await exportWorksheetToPngBlob(
        focusedPage.imageElement,
        focusedPage.naturalWidth,
        focusedPage.naturalHeight,
        snapshot
      );
      const baseName =
        focusedPage.name.replace(/\.[^.]+$/, '').replace(/\s+/g, '-') ||
        'worksheet';
      triggerDownloadBlob(blob, `klaswell-${baseName}.png`);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Không thể xuất file PNG. Vui lòng thử lại.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadAllPdf = async () => {
    if (pages.length === 0 || isExporting) return;

    if (focusedPage && editingTextId) {
      setEditingTextId(null);
      flushPendingGesture(focusedPage.id);
    }
    setSelectedEntity(null);

    setIsExporting(true);
    try {
      const pdfBlob = await exportAllPagesToPdfBlob(pages, (pid) =>
        getPageSnapshot(pid)
      );
      const baseName =
        pages[0].name
          .replace(/\s*-\s*Trang\s*\d+$/i, '')
          .replace(/\.[^.]+$/, '')
          .replace(/\s+/g, '-') || 'completed-worksheets';
      triggerDownloadBlob(pdfBlob, `klaswell-${baseName}.pdf`);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Không thể xuất file PDF. Vui lòng thử lại.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const renderStagePane = (
    page: WorksheetPage,
    slot: 'left' | 'right',
    paneLabel?: string
  ) => {
    const pid = page.id;
    const isFocused = !isSplitView || focusedSlot === slot;

    const focusThisPane = () => {
      if (isSplitView && focusedSlot !== slot) {
        if (focusedPage && editingTextId) {
          setEditingTextId(null);
          flushPendingGesture(focusedPage.id);
        }
        setSelectedEntity(null);
        setFocusedSlot(slot);
      }
    };

    return (
      <WorksheetStage
        key={`${slot}-${pid}`}
        page={page}
        paneLabel={paneLabel}
        isFocusedPane={isFocused}
        onFocusPane={focusThisPane}
        activeTool={effectiveTool}
        selectedColour={selectedColour}
        logicalBrushSize={logicalBrushSize}
        logicalLineWidth={logicalLineWidth}
        logicalStampSize={logicalStampSize}
        logicalTextSize={logicalTextSize}
        zoomFactor={zoomFactor}
        snapshot={getPageSnapshot(pid)}
        selectedEntity={isFocused ? selectedEntity : null}
        editingTextId={isFocused ? editingTextId : null}
        onSelectEntity={setSelectedEntity}
        onEditTextId={setEditingTextId}
        onBeginGesture={() => beginGesture(pid)}
        onFlushPendingGesture={() => flushPendingGesture(pid)}
        onAddStroke={(s) => addStroke(pid, s)}
        onAddLine={(l) => addLine(pid, l)}
        onUpdateLineLive={(id, fn) => updateLineLive(pid, id, fn)}
        onDeleteLine={(id) => deleteLine(pid, id)}
        onAddStamp={(st) => addStamp(pid, st)}
        onUpdateStampLive={(id, fn) => updateStampLive(pid, id, fn)}
        onCommitStampChange={(id, fn) => commitStampChange(pid, id, fn)}
        onDeleteStamp={(id) => deleteStamp(pid, id)}
        onCreateTextDraft={(item) => createTextDraft(pid, item)}
        onUpdateTextLive={(id, fn) => updateTextLive(pid, id, fn)}
        onCommitTextChange={(id, fn) => commitTextChange(pid, id, fn)}
        onDeleteText={(id) => deleteText(pid, id)}
        ctrlWheelZoom={settings.ctrlWheelZoom}
        shiftAxisLock={settings.shiftAxisLock}
        onWheelZoomStep={handleWheelZoomStep}
        onCanvasHoverChange={handleCanvasHoverChange}
      />
    );
  };

  const leftPage = pages[safeLeftIndex] ?? null;
  const rightPage = pages[safeRightIndex] ?? null;

  return (
    <div
      className={`app-shell ${
        isStudentFullscreen ? 'is-student-fullscreen' : ''
      }`}
      data-testid="app-shell"
    >
      {/* Top Bar: Hidden in Student Fullscreen (except slim student audio bar if audio was uploaded) */}
      {!isStudentFullscreen ? (
        <header className="app-header" data-testid="app-header">
          <div className="brand-block">
            <div className="brand-logo" aria-hidden="true">
              <BookOpen size={22} />
            </div>
            <div>
              <h1 className="brand-title">Klaswell</h1>
            </div>
          </div>

          <div className="header-audio-slot">
            <AudioPlayerBar audio={audio} />
          </div>

          <div className="header-actions">
            {pages.length > 0 && (
              <>
                <button
                  type="button"
                  className="student-fs-trigger-btn"
                  data-testid="btn-student-fullscreen"
                  onClick={handleEnterStudentFullscreen}
                  title="Mở chế độ Full màn hình chỉ có công cụ của học sinh"
                >
                  <Maximize size={16} />
                  <span>Full màn hình</span>
                </button>

                <button
                  type="button"
                  className={`teacher-toggle-btn ${
                    isTeacherDrawerOpen ? 'is-open' : ''
                  }`}
                  data-testid="teacher-drawer-toggle"
                  onClick={() => setIsTeacherDrawerOpen((prev) => !prev)}
                >
                  <Settings2 size={17} />
                  <span>Thiết lập đề &amp; Audio</span>
                  {isTeacherDrawerOpen ? (
                    <ChevronUp size={16} />
                  ) : (
                    <ChevronDown size={16} />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              className="teacher-toggle-btn settings-trigger-btn"
              data-testid="btn-settings"
              onClick={() => setShowSettingsModal(true)}
              title="Cài đặt hiển thị & phím tắt"
            >
              <SlidersHorizontal size={17} />
              <span>Settings</span>
            </button>
          </div>
        </header>
      ) : (
        audio && (
          <div
            className="student-fullscreen-audio-strip"
            data-testid="student-fullscreen-audio"
          >
            <div className="header-audio-slot">
              <AudioPlayerBar audio={audio} />
            </div>
          </div>
        )
      )}

      {/* Main Content */}
      {pages.length === 0 || !focusedPage ? (
        <main className="onboarding-main">
          <TeacherPanel
            pages={pages}
            activePage={null}
            audio={audio}
            loadingStatus={loadingStatus}
            errorMessage={uploadError}
            onUploadWorksheets={handleRequestUploadWorksheets}
            onUploadAudio={handleUploadAudio}
            onRemoveAudio={handleRemoveAudio}
            variant="onboarding"
          />
        </main>
      ) : (
        <main className="workspace-main">
          {isTeacherDrawerOpen && !isStudentFullscreen && (
            <div className="teacher-drawer-container">
              <TeacherPanel
                pages={pages}
                activePage={focusedPage}
                audio={audio}
                loadingStatus={loadingStatus}
                errorMessage={uploadError}
                onUploadWorksheets={handleRequestUploadWorksheets}
                onUploadAudio={handleUploadAudio}
                onRemoveAudio={handleRemoveAudio}
                onEnterStudentFullscreen={handleEnterStudentFullscreen}
                onClosePanel={() => setIsTeacherDrawerOpen(false)}
                variant="drawer"
              />
            </div>
          )}

          <PageNavigationBar
            pages={pages}
            activePageIndex={focusedPageIndex}
            companionPageIndex={safeRightIndex}
            isSplitView={isSplitView}
            isTeacherModeOpen={isTeacherDrawerOpen}
            isStudentFullscreen={isStudentFullscreen}
            pageHasWork={pageHasWork}
            onSelectActivePage={handleSelectActivePage}
            onSelectCompanionPage={handleSelectCompanionPage}
            onToggleSplitView={handleToggleSplitView}
            onChangePageEngine={handleChangePageEngine}
            onApplyEngineToAllPages={handleApplyEngineToAllPages}
            onRemovePage={handleRemovePage}
          />

          <StudentToolbar
            activeTool={effectiveTool}
            onSelectTool={handleSelectTool}
            enginePreset={focusedPage.enginePreset}
            showAllToolsOverride={showAllToolsOverride}
            onToggleAllToolsOverride={() =>
              setShowAllToolsOverride((prev) => !prev)
            }
            selectedColour={selectedColour}
            onSelectColour={handleSelectColour}
            logicalBrushSize={logicalBrushSize}
            onChangeBrushSize={setLogicalBrushSize}
            logicalLineWidth={logicalLineWidth}
            onChangeLineWidth={setLogicalLineWidth}
            logicalStampSize={logicalStampSize}
            onChangeStampSize={setLogicalStampSize}
            logicalTextSize={logicalTextSize}
            onChangeTextSize={handleChangeTextSize}
            canUndo={canUndoPage(focusedPage.id)}
            canRedo={canRedoPage(focusedPage.id)}
            hasWork={pageHasWork(focusedPage.id)}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onRequestClearAll={() => setShowClearModal(true)}
            zoomPercent={zoomPercent}
            canZoomIn={zoomFactor < MAX_ZOOM}
            canZoomOut={zoomFactor > MIN_ZOOM}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onFitScreen={handleFitScreen}
            totalPages={pages.length}
            onDownloadPng={handleDownloadCurrentPng}
            onDownloadPdf={handleDownloadAllPdf}
            isExporting={isExporting}
            singleLineRibbon={settings.singleLineRibbon}
            verticalPalette={settings.verticalPalette}
            isStudentFullscreen={isStudentFullscreen}
            onExitStudentFullscreen={handleExitStudentFullscreen}
          />

          <div className="workspace-body-row">
            {settings.verticalPalette && (
              <VerticalToolSidebar
                activeTool={effectiveTool}
                selectedColour={selectedColour}
                onSelectColour={handleSelectColour}
                logicalBrushSize={logicalBrushSize}
                onChangeBrushSize={setLogicalBrushSize}
                logicalLineWidth={logicalLineWidth}
                onChangeLineWidth={setLogicalLineWidth}
                logicalStampSize={logicalStampSize}
                onChangeStampSize={setLogicalStampSize}
                logicalTextSize={logicalTextSize}
                onChangeTextSize={handleChangeTextSize}
              />
            )}

            <div
              className={`stages-split-container ${
                isSplitView && pages.length > 1 ? 'is-split' : 'is-single'
              }`}
              data-testid="stages-container"
            >
              {leftPage &&
                renderStagePane(
                  leftPage,
                  'left',
                  isSplitView && pages.length > 1
                    ? `Page ${safeLeftIndex + 1}`
                    : undefined
                )}
              {isSplitView &&
                pages.length > 1 &&
                rightPage &&
                renderStagePane(
                  rightPage,
                  'right',
                  `Page ${safeRightIndex + 1}`
                )}
            </div>
          </div>
        </main>
      )}

      {/* App Settings Modal */}
      <SettingsModal
        isOpen={showSettingsModal}
        settings={settings}
        onUpdateSettings={setSettings}
        onClose={() => setShowSettingsModal(false)}
      />

      {/* Clear Current Page Confirmation Modal */}
      <ConfirmModal
        isOpen={showClearModal}
        title={
          pages.length > 1
            ? `Clear Page ${focusedPageIndex + 1}?`
            : 'Clear all your work?'
        }
        description="This will erase all lines, marks, colouring, and words on this page."
        confirmLabel="Yes, Clear"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (focusedPage) {
            setEditingTextId(null);
            setSelectedEntity(null);
            clearPage(focusedPage.id);
          }
          setShowClearModal(false);
        }}
        onCancel={() => setShowClearModal(false)}
      />

      {/* Replace Worksheet Booklet Confirmation Modal */}
      <ConfirmModal
        isOpen={pendingUploadRequest !== null}
        title="Đổi sang bộ đề bài mới?"
        description="Các bài làm hiện tại sẽ bị xóa khi tải bộ đề mới. Bạn có muốn tiếp tục?"
        confirmLabel="Đổi đề mới"
        cancelLabel="Hủy"
        onConfirm={() => {
          const req = pendingUploadRequest;
          setPendingUploadRequest(null);
          if (req) {
            void applyWorksheetUpload(req.files, req.append);
          }
        }}
        onCancel={() => setPendingUploadRequest(null)}
      />
    </div>
  );
};

export default App;
