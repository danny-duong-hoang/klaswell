import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  LayoutDashboard,
  Lock,
  Maximize,
  Minimize2,
  Radio,
  Settings2,
  SlidersHorizontal,
  Timer,
  UserCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AdminPortal } from './components/AdminPortal';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { ClassroomDashboard } from './components/ClassroomDashboard';
import { ClassOverviewModal } from './components/ClassOverviewModal';
import { ClassroomTimerWidget } from './components/ClassroomTimerWidget';
import { ConfirmModal } from './components/ConfirmModal';
import {
  ClassPodiumModal,
  Dice3DModal,
  LuckyWheelModal,
} from './components/GamificationModals';
import { LessonLibraryModal } from './components/LessonLibraryModal';
import { StudentMascotWidget } from './components/StudentMascotWidget';
import { TrophyCelebrationOverlay } from './components/TrophyCelebrationOverlay';
import { LiveClassroomBar } from './components/LiveClassroomBar';
import { LiveClassroomModal } from './components/LiveClassroomModal';
import { PageNavigationBar } from './components/PageNavigationBar';
import { PageScopeModal } from './components/PageScopeModal';
import { PeerGradingModal } from './components/PeerGradingModal';
import { PeerViewModal } from './components/PeerViewModal';
import { ReadingPageModal } from './components/ReadingPageModal';
import { ReadingTextStage } from './components/ReadingTextStage';
import { SettingsModal } from './components/SettingsModal';
import { StudentManagerModal } from './components/StudentManagerModal';
import { StudentToolbar } from './components/StudentToolbar';
import { TeacherAuthModal } from './components/TeacherAuthModal';
import { TeacherPanel } from './components/TeacherPanel';
import { ToastViewport } from './components/ToastViewport';
import { ToolScopeModal } from './components/ToolScopeModal';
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
  WORKSHEET_LINE_HEIGHT,
  ZOOM_STEP,
  toNaturalSize,
} from './constants';
import { useClassroom } from './hooks/useClassroom';
import {
  normalizeWorkSnapshot,
  snapshotHasWork,
  useWorkHistory,
} from './hooks/useWorkHistory';
import {
  filterVisiblePagesForRole,
  getControlsPatchForPageNavMode,
  mapGlobalPageIndexToVisibleIndex,
  resolveGlobalPageIndex,
  resolveStudentNavigationLocks,
  resolveStudentPageNavMode,
} from './utils/pageScopeLogic';
import {
  getPeerDisplayLabel,
  getStudentPeerAccess,
} from './utils/peerClassroomLogic';
import {
  applyBatchAllowedTools,
  applyBatchDrawingLock,
  pickFallbackTool,
  resolveEffectiveToolScope,
  resolveRestrictedToolbarActions,
} from './utils/toolScopeLogic';
import { DEFAULT_TIMER_STATE, toggleTimerRunning } from './utils/timerLogic';
import {
  isVeryDarkColor,
  loadRecentCustomColours,
  pushRecentCustomColour,
  saveRecentCustomColours,
} from './utils/colorUtils';
import {
  getTargetStudentActivePageInfo,
  getTeacherViewingMyBoardInfo,
  resolveViewersForBoard,
} from './utils/presenceLogic';
import {
  buildUrlForRoute,
  resolveRouteFromLocation,
  type AppRoute,
} from './utils/routeLogic';
import {
  getRaisedHandStudents,
  playTrophyChime,
} from './utils/classroomFeedbackLogic';
import {
  normalizeToastDurationSec,
  pushToast,
  setDefaultToastDurationSec,
} from './utils/toastStore';
import { applyColorToTextRange } from './utils/textLayout';
import type {
  AppSettings,
  AudioAsset,
  AudioBookmark,
  ClassroomTimerState,
  CollaborationMode,
  ColourOption,
  EnginePresetId,
  GamificationEvent,
  LaserPointerState,
  ParticipantInfo,
  ReadingTextDocument,
  RoomSummary,
  TeacherAccount,
  ToolType,
  WorkSnapshot,
  WorksheetPage,
} from './types';
import {
  exportAllPagesToPdfBlob,
  exportPageToPngBlob,
} from './utils/canvasRender';
import { loadAudioFile, loadWorksheetFiles } from './utils/fileLoaders';
import {
  getSavedLessonBlob,
  saveLessonToLibrary,
} from './utils/lessonLibraryDb';
import {
  encodeKlaswellPackageBlob,
  hydrateKlaswellPackageBlob,
  type HydratedKlaswellPackage,
} from './utils/lessonPackage';
import { createTextWorksheetPage } from './utils/readingTextLogic';
import {
  buildRoomAudioUrl,
  createLiveRoom,
  deleteLiveRoom,
  deleteRoomAudio,
  fetchCurrentAccount,
  getSavedStudentIdentity,
  getTeacherTokenForRoom,
  isLiveBackendConfigured,
  joinLiveRoom,
  loadRemoteRoomPages,
  removeTeacherTokenForRoom,
  saveStudentIdentity,
  saveTeacherTokenForRoom,
  uploadRoomAudio,
  uploadRoomPages,
} from './utils/liveClient';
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
      compactPalette:
        typeof parsed.compactPalette === 'boolean'
          ? parsed.compactPalette
          : DEFAULT_APP_SETTINGS.compactPalette,
      collapsiblePalette:
        typeof parsed.collapsiblePalette === 'boolean'
          ? parsed.collapsiblePalette
          : DEFAULT_APP_SETTINGS.collapsiblePalette,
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
      silentStudentInspection:
        typeof parsed.silentStudentInspection === 'boolean'
          ? parsed.silentStudentInspection
          : DEFAULT_APP_SETTINGS.silentStudentInspection,
      showLiveCursors:
        typeof parsed.showLiveCursors === 'boolean'
          ? parsed.showLiveCursors
          : DEFAULT_APP_SETTINGS.showLiveCursors,
      toastDurationSec:
        parsed.toastDurationSec !== undefined
          ? normalizeToastDurationSec(parsed.toastDurationSec)
          : DEFAULT_APP_SETTINGS.toastDurationSec,
      gamificationEffects:
        typeof parsed.gamificationEffects === 'boolean'
          ? parsed.gamificationEffects
          : DEFAULT_APP_SETTINGS.gamificationEffects,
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
  const [selectedTextColour, setSelectedTextColour] = useState<ColourOption>(
    COLOUR_PALETTE[1]
  ); // Independent colour memory for Text / Letter tools
  const [recentCustomColours, setRecentCustomColours] = useState<
    ColourOption[]
  >(() => loadRecentCustomColours());
  const [logicalBrushSize, setLogicalBrushSize] = useState<number>(22);
  const [logicalLineWidth, setLogicalLineWidth] = useState<number>(5);
  const [logicalStampSize, setLogicalStampSize] = useState<number>(20);
  const [logicalTextSize, setLogicalTextSize] = useState<number>(24);
  const [logicalTextLineHeight, setLogicalTextLineHeight] = useState<number>(
    WORKSHEET_LINE_HEIGHT
  );

  // Vector entity selection & active text input
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [activeTextSelection, setActiveTextSelection] = useState<{
    textId: string;
    start: number;
    end: number;
  } | null>(null);
  const [activeTextTypingColor, setActiveTextTypingColor] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!editingTextId) {
      setActiveTextSelection(null);
      setActiveTextTypingColor(null);
    }
  }, [editingTextId]);

  // Independent zoom factor per pane (1.0 = Fit to pane) & customizable split ratio (%)
  const [leftZoomFactor, setLeftZoomFactor] = useState<number>(1);
  const [rightZoomFactor, setRightZoomFactor] = useState<number>(1);
  const [splitRatioPercent, setSplitRatioPercent] = useState<number>(50);
  const stagesContainerRef = useRef<HTMLDivElement | null>(null);

  // Modals & export state
  const [showClearModal, setShowClearModal] = useState<boolean>(false);
  const [pendingUploadRequest, setPendingUploadRequest] = useState<{
    files: File[];
    append: boolean;
  } | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Live Classroom states
  const [appRoute, setAppRoute] = useState<AppRoute>(() => {
    if (typeof window === 'undefined') return 'workspace';
    return resolveRouteFromLocation(
      window.location.pathname,
      window.location.search
    );
  });
  const isDashboardView = appRoute === 'dashboard';
  const isAdminView = appRoute === 'admin';
  const [teacherAccount, setTeacherAccount] = useState<TeacherAccount | null>(
    null
  );
  const [showTeacherAuthModal, setShowTeacherAuthModal] =
    useState<boolean>(false);
  const [teacherAuthInitialMode, setTeacherAuthInitialMode] = useState<
    'login' | 'register'
  >('login');
  const [showLiveModal, setShowLiveModal] = useState<boolean>(false);
  const [showPageScopeModal, setShowPageScopeModal] = useState<boolean>(false);
  const [showToolScopeModal, setShowToolScopeModal] = useState<boolean>(false);
  const [showStudentManagerModal, setShowStudentManagerModal] =
    useState<boolean>(false);
  const [showClassOverviewModal, setShowClassOverviewModal] =
    useState<boolean>(false);
  const [showLessonLibraryModal, setShowLessonLibraryModal] =
    useState<boolean>(false);
  const [toolScopeInitialTargetId, setToolScopeInitialTargetId] =
    useState<string>('class');
  const [showPeerViewModal, setShowPeerViewModal] = useState<boolean>(false);
  const [showPeerGradingModal, setShowPeerGradingModal] = useState<boolean>(false);
  const [studentViewedBoardKey, setStudentViewedBoardKey] = useState<string>('self');
  const [studentCompareWithPeer, setStudentCompareWithPeer] = useState<boolean>(false);
  const [peerBoardsRevision, setPeerBoardsRevision] = useState<number>(0);
  const [showReadingCreatorModal, setShowReadingCreatorModal] =
    useState<boolean>(false);
  const [editingReadingPage, setEditingReadingPage] =
    useState<WorksheetPage | null>(null);
  const [liveModalTab, setLiveModalTab] = useState<'create' | 'join'>('create');
  const [initialJoinCode, setInitialJoinCode] = useState<string>('');
  const [liveBusy, setLiveBusy] = useState<boolean>(false);
  const [liveBusyStatus, setLiveBusyStatus] = useState<string | null>(null);
  const [liveModalError, setLiveModalError] = useState<string | null>(null);
  const [showCloseRoomModal, setShowCloseRoomModal] = useState<boolean>(false);
  const [isClosingLiveRoom, setIsClosingLiveRoom] = useState<boolean>(false);
  const [isSyncingRoomState, setIsSyncingRoomState] = useState<boolean>(false);
  const [studentPendingRemove, setStudentPendingRemove] =
    useState<ParticipantInfo | null>(null);
  const [trophyCelebration, setTrophyCelebration] = useState<{
    teacherName: string;
    studentName: string;
    delta: number;
    totalCount: number;
    comboCount: number;
    key: number;
  } | null>(null);
  const trophyCelebrationTimerRef = useRef<number | null>(null);
  const trophyComboRef = useRef<{ count: number; lastAt: number }>({
    count: 0,
    lastAt: 0,
  });
  const [activeGamificationEvent, setActiveGamificationEvent] =
    useState<GamificationEvent | null>(null);
  const prevRaisedHandIdsRef = useRef<Set<string>>(new Set());
  const hasSeededRaisedHandsRef = useRef<boolean>(false);
  const [teacherViewedBoardKey, setTeacherViewedBoardKey] =
    useState<string>('teacher');
  const [isLaserMode, setIsLaserMode] = useState<boolean>(false);
  const [teacherLocalLaser, setTeacherLocalLaser] = useState<LaserPointerState>({
    active: false,
    pageId: null,
    x: 0,
    y: 0,
  });
  const [hasLocalUnsyncedAssets, setHasLocalUnsyncedAssets] =
    useState<boolean>(false);
  const [isSyncingAssets, setIsSyncingAssets] = useState<boolean>(false);
  const [localTimerState, setLocalTimerState] =
    useState<ClassroomTimerState>(DEFAULT_TIMER_STATE);
  const [localAudioBookmarks, setLocalAudioBookmarks] = useState<
    AudioBookmark[]
  >([]);
  const pendingCreateBookmarksRef = useRef<AudioBookmark[] | null>(null);

  const lastSyncedJsonRef = useRef<Record<string, string>>({});
  const lastLoadedAssetsVersionRef = useRef<number>(0);
  const forceReloadRoomAssetsRef = useRef<boolean>(false);
  const justEnteredRoomFromModalRef = useRef<boolean>(false);
  const lastLaserSentAtRef = useRef<number>(0);
  const lastCursorSentAtRef = useRef<number>(0);
  const boardSyncTimersRef = useRef<Record<string, number>>({});
  const prevActiveBoardKeyRef = useRef<string>('local');
  const prevIsReadOnlyRef = useRef<boolean>(false);
  const connectedRoomCodeRef = useRef<string | null>(null);
  const editingTextIdRef = useRef<string | null>(editingTextId);
  editingTextIdRef.current = editingTextId;
  const historyBoardKeyRef = useRef<string>('local');
  const pendingCreateRoomSnapshotsRef = useRef<Record<string, WorkSnapshot> | null>(
    null
  );
  const teacherSessionRef = useRef<{
    role: 'teacher' | 'student';
    participantId: string;
    teacherToken?: string | null;
  } | null>(null);
  const pagesRef = useRef<WorksheetPage[]>(pages);
  pagesRef.current = pages;
  const liveRoomRef = useRef<RoomSummary | null>(null);
  const assetsSyncRequestIdRef = useRef<number>(0);

  const clearAllBoardSyncTimers = useCallback(() => {
    for (const key of Object.keys(boardSyncTimersRef.current)) {
      window.clearTimeout(boardSyncTimersRef.current[key]);
      delete boardSyncTimersRef.current[key];
    }
  }, []);

  // Track object URLs for cleanup on unmount
  const pageUrlsRef = useRef<string[]>([]);
  const audioUrlRef = useRef<string | null>(null);

  const {
    historyBoardKey,
    historiesByPage,
    getPageSnapshot,
    canUndoPage,
    canRedoPage,
    pageHasWork,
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
    upsertPageTextAnnotation,
    deletePageTextAnnotation,
    upsertPagePinNote,
    updatePagePinNoteLive,
    deletePagePinNote,
    updatePageQuestionAnswerLive,
    undoPage,
    redoPage,
    clearPage,
    resetAllPages,
    replaceAllPageSnapshots,
    applyRemotePageSnapshot,
  } = useWorkHistory();

  const applyRemoteRoomAssets = useCallback(
    async (
      remoteRoom: RoomSummary,
      forceReloadPages: boolean,
      options?: { forceSyncPageList?: boolean }
    ) => {
      const shouldSyncPageList = Boolean(options?.forceSyncPageList);
      if (
        !forceReloadPages &&
        !shouldSyncPageList &&
        remoteRoom.assetsVersion === lastLoadedAssetsVersionRef.current
      ) {
        return;
      }
      lastLoadedAssetsVersionRef.current = remoteRoom.assetsVersion;
      const syncReqId = ++assetsSyncRequestIdRef.current;

      if (remoteRoom.pages.length > 0) {
        try {
          setLoadingStatus('Đang tải tài liệu lớp học...');
          const teacherToken =
            teacherSessionRef.current?.role === 'teacher'
              ? teacherSessionRef.current.teacherToken ??
                getTeacherTokenForRoom(remoteRoom.code)
              : null;
          const loadedPages = await loadRemoteRoomPages(
            remoteRoom.code,
            remoteRoom.pages,
            remoteRoom.assetsVersion,
            {
              teacherToken,
              existingPages: pagesRef.current,
            }
          );
          if (syncReqId !== assetsSyncRequestIdRef.current) return;
          for (const u of pageUrlsRef.current) {
            if (u.startsWith('blob:')) URL.revokeObjectURL(u);
          }
          pageUrlsRef.current = [];
          setPages(loadedPages);
          setLeftPageIndex((prev) =>
            Math.min(prev, Math.max(0, loadedPages.length - 1))
          );
          setRightPageIndex((prev) =>
            loadedPages.length > 1
              ? Math.min(prev, Math.max(0, loadedPages.length - 1))
              : 0
          );
        } catch (err) {
          setUploadError(
            err instanceof Error
              ? err.message
              : 'Không thể tải trang đề từ phòng học.'
          );
        } finally {
          if (syncReqId === assetsSyncRequestIdRef.current) {
            setLoadingStatus(null);
          }
        }
      } else if (forceReloadPages || shouldSyncPageList) {
        for (const u of pageUrlsRef.current) {
          if (u.startsWith('blob:')) URL.revokeObjectURL(u);
        }
        pageUrlsRef.current = [];
        setPages([]);
      }

      if (shouldSyncPageList && !forceReloadPages) {
        return;
      }

      if (remoteRoom.audio) {
        const audioUrl = buildRoomAudioUrl(
          remoteRoom.code,
          remoteRoom.assetsVersion
        );
        setAudio((prev) => {
          if (
            !forceReloadPages &&
            prev?.blob &&
            prev.name === remoteRoom.audio?.name
          ) {
            return prev;
          }
          if (audioUrlRef.current) {
            URL.revokeObjectURL(audioUrlRef.current);
            audioUrlRef.current = null;
          }
          return {
            name: remoteRoom.audio!.name,
            url: audioUrl,
          };
        });
      } else if (
        teacherSessionRef.current?.role === 'student' ||
        forceReloadPages
      ) {
        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current);
          audioUrlRef.current = null;
        }
        setAudio(null);
      }
    },
    []
  );

  const clearStudentRoomWorkspace = useCallback(() => {
    assetsSyncRequestIdRef.current += 1;
    clearAllBoardSyncTimers();
    lastSyncedJsonRef.current = {};
    lastLoadedAssetsVersionRef.current = 0;
    for (const u of pageUrlsRef.current) {
      if (u.startsWith('blob:')) URL.revokeObjectURL(u);
    }
    pageUrlsRef.current = [];
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPages([]);
    setAudio(null);
    resetAllPages('local');
    setSelectedEntity(null);
    setEditingTextId(null);
    setIsStudentFullscreen(false);
    setLeftPageIndex(0);
    setRightPageIndex(0);
    setIsSplitView(false);
    setFocusedSlot('left');
  }, [clearAllBoardSyncTimers, resetAllPages]);

  const activeBoardKeyRef = useRef<string>('local');

  const {
    session: liveSession,
    connectionStatus: liveConnectionStatus,
    room: liveRoom,
    participants: liveParticipants,
    viewers: liveViewers,
    controls: liveControls,
    serverClockOffsetMs,
    laserPointer: remoteLaserPointer,
    liveError,
    connectToRoom,
    disconnect: disconnectLiveRoom,
    sendBoardUpdate,
    sendTeacherControls,
    sendAudioSync,
    sendLaserPointer,
    sendStudentStatus,
    sendViewState,
    sendCursorMove,
    requestSync,
    removeStudent,
    removeStudents,
    awardTrophies,
    lowerStudentHands,
    sendGamificationEvent,
    subscribeCursors,
    getCursorsSnapshot,
    subscribeBoards,
    getCachedBoard,
  } = useClassroom({
    onInitialRoomState: ({
      room: initialRoom,
      selfParticipantId,
      selfRole,
      boardsByKey,
    }) => {
      teacherSessionRef.current = {
        role: selfRole,
        participantId: selfParticipantId,
        teacherToken:
          selfRole === 'teacher'
            ? getTeacherTokenForRoom(initialRoom.code)
            : null,
      };
      const initialBoardKey =
        selfRole === 'teacher'
          ? initialRoom.controls.collaborationMode === 'shared'
            ? 'shared'
            : 'teacher'
          : initialRoom.controls.spotlightBoardKey &&
              initialRoom.controls.spotlightBoardKey !== selfParticipantId
            ? initialRoom.controls.spotlightBoardKey
            : initialRoom.controls.collaborationMode === 'shared'
              ? 'shared'
              : selfParticipantId;

      if (selfRole === 'teacher') {
        setTeacherViewedBoardKey(initialBoardKey);
      }

      clearAllBoardSyncTimers();
      const rawInitialSnapshots = boardsByKey[initialBoardKey] ?? {};
      const pendingPreRoom = pendingCreateRoomSnapshotsRef.current;
      pendingCreateRoomSnapshotsRef.current = null;
      const pendingPreBookmarks = pendingCreateBookmarksRef.current;
      pendingCreateBookmarksRef.current = null;

      const isSameRoomReconnect =
        connectedRoomCodeRef.current === initialRoom.code &&
        historyBoardKeyRef.current === initialBoardKey;
      connectedRoomCodeRef.current = initialRoom.code;

      if (
        selfRole === 'teacher' &&
        pendingPreRoom &&
        Object.keys(rawInitialSnapshots).length === 0
      ) {
        lastSyncedJsonRef.current = {};
        prevActiveBoardKeyRef.current = initialBoardKey;
        replaceAllPageSnapshots(pendingPreRoom, initialBoardKey);
      }
      if (
        selfRole === 'teacher' &&
        pendingPreBookmarks &&
        pendingPreBookmarks.length > 0 &&
        (!initialRoom.controls.audioBookmarks ||
          initialRoom.controls.audioBookmarks.length === 0)
      ) {
        sendTeacherControls({ audioBookmarks: pendingPreBookmarks });
      } else if (isSameRoomReconnect) {
        // Reconnecting to the exact same room & board: merge remote snapshots without losing active typing or dirty local work
        const pageIds = new Set<string>([
          ...Object.keys(rawInitialSnapshots),
          ...pages.map((p) => p.id),
        ]);
        for (const pid of pageIds) {
          const remoteSnap = normalizeWorkSnapshot(rawInitialSnapshots[pid]);
          const syncKey = `${initialBoardKey}:${pid}`;
          const prevSyncedJson = lastSyncedJsonRef.current[syncKey];
          const prevSyncedSnap = prevSyncedJson
            ? (JSON.parse(prevSyncedJson) as WorkSnapshot)
            : null;
          const localSnap = normalizeWorkSnapshot(getPageSnapshot(pid));
          const hasDirtyLocal =
            JSON.stringify(localSnap) !== (prevSyncedJson ?? '') &&
            snapshotHasWork(localSnap);
          lastSyncedJsonRef.current[syncKey] = JSON.stringify(remoteSnap);
          applyRemotePageSnapshot(pid, remoteSnap, {
            activeTextId: editingTextIdRef.current,
            hasPendingLocalSync: hasDirtyLocal,
            lastSyncedSnapshot: prevSyncedSnap,
          });
        }
      } else {
        const nextSyncedMap: Record<string, string> = {};
        for (const [pid, snap] of Object.entries(rawInitialSnapshots)) {
          const normalized = normalizeWorkSnapshot(snap);
          nextSyncedMap[`${initialBoardKey}:${pid}`] =
            JSON.stringify(normalized);
        }
        lastSyncedJsonRef.current = nextSyncedMap;
        prevActiveBoardKeyRef.current = initialBoardKey;
        replaceAllPageSnapshots(rawInitialSnapshots, initialBoardKey);
      }

      const shouldReloadRemoteAssets =
        selfRole === 'student' ||
        forceReloadRoomAssetsRef.current ||
        (selfRole === 'teacher' && pages.length === 0 && initialRoom.pages.length > 0);
      forceReloadRoomAssetsRef.current = false;

      if (shouldReloadRemoteAssets) {
        void applyRemoteRoomAssets(initialRoom, true);
      } else {
        lastLoadedAssetsVersionRef.current = initialRoom.assetsVersion;
      }
    },
    onRoomSynced: ({ room: syncedRoom, boardsByKey }) => {
      setIsSyncingRoomState(false);
      const currKey = activeBoardKeyRef.current;
      if (currKey !== 'local') {
        const boardSnapMap = boardsByKey[currKey] ?? {};
        const pageIds = new Set<string>([
          ...Object.keys(boardSnapMap),
          ...pages.map((p) => p.id),
        ]);
        for (const pid of pageIds) {
          const remoteSnap = normalizeWorkSnapshot(boardSnapMap[pid]);
          const syncKey = `${currKey}:${pid}`;
          const prevSyncedJson = lastSyncedJsonRef.current[syncKey];
          let prevSyncedSnap: WorkSnapshot | null = null;
          if (prevSyncedJson) {
            try {
              prevSyncedSnap = JSON.parse(prevSyncedJson) as WorkSnapshot;
            } catch {
              prevSyncedSnap = null;
            }
          }
          const localSnap = normalizeWorkSnapshot(getPageSnapshot(pid));
          const hasDirtyLocal =
            JSON.stringify(localSnap) !== (prevSyncedJson ?? '') &&
            snapshotHasWork(localSnap);
          lastSyncedJsonRef.current[syncKey] = JSON.stringify(remoteSnap);
          applyRemotePageSnapshot(pid, remoteSnap, {
            activeTextId: editingTextIdRef.current,
            hasPendingLocalSync: hasDirtyLocal,
            lastSyncedSnapshot: prevSyncedSnap,
          });
        }
      }
      if (syncedRoom.assetsVersion !== lastLoadedAssetsVersionRef.current) {
        void applyRemoteRoomAssets(syncedRoom, true);
      }
      setPeerBoardsRevision((v) => v + 1);
      pushToast({
        message: 'Đã đồng bộ dữ liệu lớp học mới nhất.',
        variant: 'success',
      });
    },
    onRemoteBoardUpdate: ({ boardKey, pageId, snapshot }) => {
      if (boardKey !== activeBoardKeyRef.current) {
        if (boardKey === studentViewedBoardKeyRef.current) {
          setPeerBoardsRevision((v) => v + 1);
        }
        return;
      }
      const normalized = normalizeWorkSnapshot(snapshot);
      const syncKey = `${boardKey}:${pageId}`;
      const hasPendingTimer = boardSyncTimersRef.current[syncKey] !== undefined;
      const prevSyncedJson = lastSyncedJsonRef.current[syncKey];
      let prevSyncedSnap: WorkSnapshot | null = null;
      if (prevSyncedJson) {
        try {
          prevSyncedSnap = JSON.parse(prevSyncedJson) as WorkSnapshot;
        } catch {
          prevSyncedSnap = null;
        }
      }

      lastSyncedJsonRef.current[syncKey] = JSON.stringify(normalized);
      if (hasPendingTimer) {
        window.clearTimeout(boardSyncTimersRef.current[syncKey]);
        delete boardSyncTimersRef.current[syncKey];
      }

      applyRemotePageSnapshot(pageId, normalized, {
        activeTextId: editingTextIdRef.current,
        hasPendingLocalSync: hasPendingTimer,
        lastSyncedSnapshot: prevSyncedSnap,
      });
    },
    onSpotlightBoardsLoaded: (boardKey, spotlightPages) => {
      if (activeBoardKeyRef.current !== boardKey) return;
      // Do not clobber a spotlighted student's own live board if they already own it and weren't returning from read-only
      if (
        boardKey === teacherSessionRef.current?.participantId &&
        !prevIsReadOnlyRef.current
      ) {
        return;
      }
      clearAllBoardSyncTimers();
      const nextSyncedMap: Record<string, string> = {};
      for (const [pid, snap] of Object.entries(spotlightPages)) {
        const normalized = normalizeWorkSnapshot(snap);
        nextSyncedMap[`${boardKey}:${pid}`] = JSON.stringify(normalized);
      }
      lastSyncedJsonRef.current = nextSyncedMap;
      replaceAllPageSnapshots(spotlightPages, boardKey);
    },
    onPeerBoardsLoaded: (peerBoards) => {
      setPeerBoardsRevision((v) => v + 1);
      const currKey = activeBoardKeyRef.current;
      if (currKey !== 'local' && peerBoards[currKey]) {
        clearAllBoardSyncTimers();
        const nextSyncedMap: Record<string, string> = {};
        for (const [pid, snap] of Object.entries(peerBoards[currKey])) {
          const normalized = normalizeWorkSnapshot(snap);
          nextSyncedMap[`${currKey}:${pid}`] = JSON.stringify(normalized);
        }
        lastSyncedJsonRef.current = nextSyncedMap;
        replaceAllPageSnapshots(peerBoards[currKey], currKey);
      }
    },
    onAssetsUpdated: (updatedRoom) => {
      if (teacherSessionRef.current?.role === 'student') {
        void applyRemoteRoomAssets(updatedRoom, true);
      }
    },
    onControlsUpdated: (nextControls, nextAllowedPages) => {
      // Student followTeacher & page-scope remapping handled reactively via useEffect
      if (
        teacherSessionRef.current?.role === 'student' &&
        Array.isArray(nextAllowedPages) &&
        connectedRoomCodeRef.current
      ) {
        const baseRoom: RoomSummary = liveRoomRef.current ?? {
          code: connectedRoomCodeRef.current,
          title: '',
          teacherName: '',
          assetsVersion: lastLoadedAssetsVersionRef.current,
          controls: nextControls,
          audioPlayback: { isPlaying: false, currentTime: 0, updatedAt: 0 },
          pages: nextAllowedPages,
          audio: null,
          createdAt: Date.now(),
        };
        void applyRemoteRoomAssets(
          {
            ...baseRoom,
            controls: nextControls,
            pages: nextAllowedPages,
          },
          false,
          { forceSyncPageList: true }
        );
      }
    },
    onAudioSync: () => {
      // Handled reactively via liveRoom?.audioPlayback prop on AudioPlayerBar
    },
    onTrophyAwarded: (event) => {
      const currentSession = teacherSessionRef.current;
      if (!currentSession || event.delta <= 0) return;

      if (currentSession.role === 'student') {
        const selfReward = event.students.find(
          (s) => s.id === currentSession.participantId
        );
        if (!selfReward) return;
        playTrophyChime();
        const now = Date.now();
        const prevCombo = trophyComboRef.current;
        const nextCombo =
          now - prevCombo.lastAt <= 8000 ? prevCombo.count + 1 : 1;
        trophyComboRef.current = { count: nextCombo, lastAt: now };
        if (trophyCelebrationTimerRef.current !== null) {
          window.clearTimeout(trophyCelebrationTimerRef.current);
        }
        setTrophyCelebration({
          teacherName: event.teacherName,
          studentName: selfReward.name,
          delta: event.delta,
          totalCount: selfReward.trophiesCount,
          comboCount: nextCombo,
          key: now,
        });
        trophyCelebrationTimerRef.current = window.setTimeout(() => {
          setTrophyCelebration(null);
          trophyCelebrationTimerRef.current = null;
        }, 3200);
      } else if (event.students.length > 0) {
        const label =
          event.students.length === 1
            ? event.students[0].name
            : `${event.students.length} học sinh`;
        pushToast({
          message: `Đã tặng +${event.delta} cúp khen ngợi cho ${label}.`,
          variant: 'success',
        });
      }
    },
    onGamificationEvent: (event) => {
      if (event.kind === 'close_game') {
        setActiveGamificationEvent(null);
        return;
      }
      setActiveGamificationEvent(event);
    },
    onActionRejected: (reason) => {
      pushToast({ message: reason, variant: 'warning' });
    },
    onRoomClosed: () => {
      const wasStudent = teacherSessionRef.current?.role === 'student';
      connectedRoomCodeRef.current = null;
      setIsLaserMode(false);
      setTeacherLocalLaser({ active: false, pageId: null, x: 0, y: 0 });
      setHasLocalUnsyncedAssets(false);
      teacherSessionRef.current = null;
      if (wasStudent) {
        clearStudentRoomWorkspace();
      }
      const nextUrl = new URL(window.location.href);
      if (nextUrl.searchParams.has('room')) {
        nextUrl.searchParams.delete('room');
        window.history.replaceState({}, '', nextUrl.toString());
      }
    },
    onRemovedFromRoom: () => {
      const wasStudent = teacherSessionRef.current?.role === 'student';
      connectedRoomCodeRef.current = null;
      setIsLaserMode(false);
      setTeacherLocalLaser({ active: false, pageId: null, x: 0, y: 0 });
      setHasLocalUnsyncedAssets(false);
      teacherSessionRef.current = null;
      if (wasStudent) {
        clearStudentRoomWorkspace();
      }
      const nextUrl = new URL(window.location.href);
      if (nextUrl.searchParams.has('room')) {
        nextUrl.searchParams.delete('room');
        window.history.replaceState({}, '', nextUrl.toString());
      }
    },
  });

  liveRoomRef.current = liveRoom;

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
    setDefaultToastDurationSec(settings.toastDurationSec);
  }, [settings]);

  useEffect(() => {
    if (!liveError) return;
    pushToast({ message: liveError, variant: 'error' });
  }, [liveError]);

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
      for (const timer of Object.values(boardSyncTimersRef.current)) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  // Sync browser Back/Forward with /, /dashboard, /admin routes
  useEffect(() => {
    const onPopState = () => {
      setAppRoute(
        resolveRouteFromLocation(
          window.location.pathname,
          window.location.search
        )
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Auto-detect ?room=CODE invite link on startup
  useEffect(() => {
    if (isLiveBackendConfigured()) {
      void fetchCurrentAccount()
        .then((user) => {
          if (user) setTeacherAccount(user);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    const currentRoute = resolveRouteFromLocation(
      window.location.pathname,
      window.location.search
    );
    if (currentRoute !== 'workspace') {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (!roomParam) return;
    const cleanCode = roomParam.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanCode) return;

    const savedTeacherToken = getTeacherTokenForRoom(cleanCode);
    if (savedTeacherToken) {
      connectToRoom({
        code: cleanCode,
        role: 'teacher',
        participantId: 'teacher',
        name: 'Giáo viên',
        teacherToken: savedTeacherToken,
      });
      return;
    }

    const savedStudent = getSavedStudentIdentity(cleanCode);
    if (savedStudent) {
      connectToRoom({
        code: cleanCode,
        role: 'student',
        participantId: savedStudent.participantId,
        name: savedStudent.name,
      });
      return;
    }

    setInitialJoinCode(cleanCode);
    setLiveModalTab('join');
    setShowLiveModal(true);
  }, [connectToRoom]);

  const visiblePages = useMemo(
    () =>
      filterVisiblePagesForRole(
        pages,
        liveSession?.role ?? null,
        liveControls.allowedPageIds
      ),
    [pages, liveSession?.role, liveControls.allowedPageIds]
  );

  const studentAllowedPagesCount = useMemo(
    () =>
      filterVisiblePagesForRole(
        pages,
        'student',
        liveControls.allowedPageIds
      ).length,
    [pages, liveControls.allowedPageIds]
  );

  const safeLeftIndex = Math.max(0, Math.min(visiblePages.length - 1, leftPageIndex));
  const safeRightIndex = Math.max(0, Math.min(visiblePages.length - 1, rightPageIndex));

  const focusedPageIndex =
    isSplitView && visiblePages.length > 1 && focusedSlot === 'right'
      ? safeRightIndex
      : safeLeftIndex;
  const focusedPage = visiblePages[focusedPageIndex] ?? null;

  // Keep student's current page stable when allowedPageIds changes, and sync followTeacher onto visiblePages only
  const prevVisiblePageIdsRef = useRef<string[]>([]);
  useEffect(() => {
    const prevIds = prevVisiblePageIdsRef.current;
    const nextIds = visiblePages.map((p) => p.id);
    prevVisiblePageIdsRef.current = nextIds;

    if (liveSession?.role !== 'student') return;

    const prevLeftId = prevIds[leftPageIndex] ?? null;
    const prevRightId = prevIds[rightPageIndex] ?? null;
    const didVisibleListChange =
      prevIds.length !== nextIds.length ||
      prevIds.some((id, idx) => nextIds[idx] !== id);

    if (didVisibleListChange) {
      if (prevLeftId) {
        const preservedLeft = nextIds.indexOf(prevLeftId);
        if (preservedLeft >= 0 && preservedLeft !== leftPageIndex) {
          setLeftPageIndex(preservedLeft);
        }
      }
      if (prevRightId) {
        const preservedRight = nextIds.indexOf(prevRightId);
        if (preservedRight >= 0 && preservedRight !== rightPageIndex) {
          setRightPageIndex(preservedRight);
        }
      }
      if (visiblePages.length <= 1) {
        setIsSplitView(false);
        setFocusedSlot('left');
      }
    }

    if (!liveControls.followTeacher) return;

    const mappedLeft = mapGlobalPageIndexToVisibleIndex(
      pages,
      visiblePages,
      liveControls.activeLeftIndex
    );
    const mappedRight = mapGlobalPageIndexToVisibleIndex(
      pages,
      visiblePages,
      liveControls.activeRightIndex
    );

    if (mappedLeft >= 0 && leftPageIndex !== mappedLeft) {
      setLeftPageIndex(mappedLeft);
    }
    const desiredSplitView = Boolean(
      liveControls.isSplitView &&
        visiblePages.length > 1 &&
        mappedLeft >= 0 &&
        mappedRight >= 0
    );
    if (desiredSplitView && rightPageIndex !== mappedRight) {
      setRightPageIndex(mappedRight);
    }
    if (isSplitView !== desiredSplitView) {
      setIsSplitView(desiredSplitView);
      if (!desiredSplitView) {
        setFocusedSlot('left');
      }
    }
  }, [
    liveSession?.role,
    pages,
    visiblePages,
    leftPageIndex,
    rightPageIndex,
    isSplitView,
    liveControls.followTeacher,
    liveControls.activeLeftIndex,
    liveControls.activeRightIndex,
    liveControls.isSplitView,
  ]);

  // Keep student peer view / peer grading selection valid as controls change
  const studentViewedBoardKeyRef = useRef<string>('self');
  studentViewedBoardKeyRef.current = studentViewedBoardKey;

  useEffect(() => {
    if (
      !liveSession ||
      liveSession.role !== 'student' ||
      liveControls.collaborationMode === 'shared' ||
      Boolean(liveControls.spotlightBoardKey)
    ) {
      setStudentCompareWithPeer(false);
      setStudentViewedBoardKey('self');
      return;
    }

    if (liveControls.peerGradingEnabled) {
      setStudentCompareWithPeer(false);
      const assignedTarget =
        liveControls.peerGradingAssignments?.[liveSession.participantId] ?? null;
      setStudentViewedBoardKey((prev) =>
        prev === 'self' || prev === assignedTarget ? prev : 'self'
      );
      return;
    }

    if (!liveControls.peerViewEnabled) {
      setStudentCompareWithPeer(false);
      setStudentViewedBoardKey('self');
    }
  }, [
    liveSession,
    liveControls.collaborationMode,
    liveControls.spotlightBoardKey,
    liveControls.peerGradingEnabled,
    liveControls.peerGradingAssignments,
    liveControls.peerViewEnabled,
  ]);

  const ownStudentBoardKey =
    liveSession?.role === 'student'
      ? liveControls.collaborationMode === 'shared'
        ? 'shared'
        : liveSession.participantId
      : 'teacher';

  const isComparePeerActive = Boolean(
    liveSession?.role === 'student' &&
      liveControls.collaborationMode === 'individual' &&
      !liveControls.spotlightBoardKey &&
      liveControls.peerViewEnabled &&
      studentViewedBoardKey !== 'self' &&
      studentCompareWithPeer
  );

  const effectiveStudentBoardKey =
    studentViewedBoardKey === 'self' || isComparePeerActive
      ? ownStudentBoardKey
      : studentViewedBoardKey;

  // Compute active live boardKey & read-only lock status
  const activeBoardKey = !liveSession
    ? 'local'
    : liveSession.role === 'teacher'
      ? teacherViewedBoardKey
      : liveControls.spotlightBoardKey &&
          liveControls.spotlightBoardKey !== liveSession.participantId
        ? liveControls.spotlightBoardKey
        : effectiveStudentBoardKey;

  activeBoardKeyRef.current = activeBoardKey;
  historyBoardKeyRef.current = historyBoardKey;

  const peerAccess = getStudentPeerAccess({
    role: liveSession?.role,
    selfParticipantId: liveSession?.participantId,
    viewedBoardKey: activeBoardKey,
    controls: liveControls,
  });

  const isStageReadOnly = peerAccess.isReadOnly;

  const { isPageLocked: isStudentPageLocked, isSplitViewLocked: isStudentSplitLocked } =
    resolveStudentNavigationLocks(liveSession?.role, liveControls);
  const studentPageNavMode = resolveStudentPageNavMode(liveControls);

  const isIndividuallyDrawingLocked = Boolean(
    liveSession?.role === 'student' &&
      liveControls.drawingLockedByStudent?.[liveSession.participantId]
  );

  const hideStudentToolbars = Boolean(
    liveSession?.role === 'student' &&
      (liveControls.drawingLocked ||
        isIndividuallyDrawingLocked ||
        (liveControls.spotlightBoardKey !== null &&
          liveControls.spotlightBoardKey !== liveSession.participantId))
  );

  const studentParticipantsOnly = useMemo(
    () => liveParticipants.filter((p) => p.role === 'student'),
    [liveParticipants]
  );

  const handleTriggerDiceRoll = useCallback(() => {
    if (!liveSession || liveSession.role !== 'teacher') return;
    const value = Math.floor(Math.random() * 6) + 1;
    sendGamificationEvent({
      kind: 'dice_roll',
      eventId: `dice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      value,
      triggeredBy: liveSession.name,
      createdAt: Date.now(),
    });
  }, [liveSession, sendGamificationEvent]);

  const handleTriggerLuckyWheel = useCallback(() => {
    if (!liveSession || liveSession.role !== 'teacher') return;
    const onlineCandidates = studentParticipantsOnly.filter((s) => s.online);
    const pool =
      onlineCandidates.length > 0 ? onlineCandidates : studentParticipantsOnly;
    if (pool.length === 0) return;
    const winner = pool[Math.floor(Math.random() * pool.length)];
    sendGamificationEvent({
      kind: 'wheel_spin',
      eventId: `wheel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      candidates: pool.map((s) => ({ id: s.id, name: s.name })),
      winnerId: winner.id,
      winnerName: winner.name,
      triggeredBy: liveSession.name,
      createdAt: Date.now(),
    });
  }, [liveSession, studentParticipantsOnly, sendGamificationEvent]);

  const handleTriggerClassPodium = useCallback(() => {
    if (!liveSession || liveSession.role !== 'teacher') return;
    if (studentParticipantsOnly.length === 0) return;
    sendGamificationEvent({
      kind: 'show_podium',
      eventId: `podium-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      triggeredBy: liveSession.name,
      createdAt: Date.now(),
    });
  }, [liveSession, studentParticipantsOnly.length, sendGamificationEvent]);

  const handleCloseGamificationModal = useCallback(() => {
    if (liveSession?.role === 'teacher') {
      sendGamificationEvent({
        kind: 'close_game',
        eventId: `close-${Date.now()}`,
        createdAt: Date.now(),
      });
    } else {
      setActiveGamificationEvent(null);
    }
  }, [liveSession?.role, sendGamificationEvent]);

  // Track newly raised student hands and notify the teacher cleanly
  useEffect(() => {
    if (!liveSession || liveSession.role !== 'teacher' || !liveRoom) {
      hasSeededRaisedHandsRef.current = false;
      prevRaisedHandIdsRef.current = new Set();
      return;
    }
    const raisedNow = getRaisedHandStudents(liveParticipants);
    const nextSet = new Set(raisedNow.map((s) => s.id));
    if (!hasSeededRaisedHandsRef.current) {
      hasSeededRaisedHandsRef.current = true;
      prevRaisedHandIdsRef.current = nextSet;
      return;
    }
    const prevSet = prevRaisedHandIdsRef.current;
    for (const st of raisedNow) {
      if (!prevSet.has(st.id)) {
        pushToast({
          message: `✋ ${st.name} đang giơ tay!`,
          variant: 'info',
        });
      }
    }
    prevRaisedHandIdsRef.current = nextSet;
  }, [liveSession, liveRoom, liveParticipants]);

  // If the teacher is inspecting a student who gets removed from the room, jump back to teacher/shared board
  useEffect(() => {
    if (liveSession?.role !== 'teacher') return;
    if (
      teacherViewedBoardKey !== 'teacher' &&
      teacherViewedBoardKey !== 'shared' &&
      !studentParticipantsOnly.some((s) => s.id === teacherViewedBoardKey)
    ) {
      setTeacherViewedBoardKey(
        liveControls.collaborationMode === 'shared' ? 'shared' : 'teacher'
      );
    }
  }, [
    liveSession?.role,
    teacherViewedBoardKey,
    studentParticipantsOnly,
    liveControls.collaborationMode,
  ]);

  const activePeerBannerLabel =
    liveSession?.role === 'student' && studentViewedBoardKey !== 'self'
      ? getPeerDisplayLabel(
          studentViewedBoardKey,
          studentParticipantsOnly,
          Boolean(
            liveControls.peerGradingEnabled && liveControls.peerGradingAnonymous
          ),
          'student'
        )
      : null;

  const toolScopeResolution = resolveEffectiveToolScope({
    role: liveSession?.role,
    selfParticipantId: liveSession?.participantId,
    controls: liveControls,
    peerAllowedToolsOverride: peerAccess.allowedToolsOverride,
  });

  const toolbarActionScope = resolveRestrictedToolbarActions({
    role: liveSession?.role,
    selfParticipantId: liveSession?.participantId,
    controls: liveControls,
    effectiveTools: toolScopeResolution.effectiveTools,
    peerHideClearAll: peerAccess.hideClearAll,
  });

  useEffect(() => {
    const allowed = toolScopeResolution.effectiveTools;
    if (!allowed || allowed.length === 0) return;
    if (!allowed.includes(activeTool)) {
      setEditingTextId(null);
      setSelectedEntity(null);
      setActiveTool(pickFallbackTool(activeTool, allowed));
    }
  }, [toolScopeResolution.effectiveTools, activeTool]);

  const spotlightStudentName = liveControls.spotlightBoardKey
    ? liveParticipants.find((p) => p.id === liveControls.spotlightBoardKey)?.name ??
      'Học sinh'
    : null;

  useEffect(() => {
    if (!hideStudentToolbars) return;
    setEditingTextId(null);
    setSelectedEntity(null);
  }, [hideStudentToolbars]);

  // Switch displayed board snapshots whenever activeBoardKey changes (e.g. Teacher picks a student, or Spotlight toggles)
  useEffect(() => {
    if (!liveSession) {
      clearAllBoardSyncTimers();
      prevActiveBoardKeyRef.current = 'local';
      prevIsReadOnlyRef.current = false;
      return;
    }

    const oldBoardKey = prevActiveBoardKeyRef.current;
    const wasReadOnly = prevIsReadOnlyRef.current;
    prevIsReadOnlyRef.current = isStageReadOnly;

    if (oldBoardKey === activeBoardKey) return;
    prevActiveBoardKeyRef.current = activeBoardKey;

    // Cancel every pending debounce timer so no stale snapshot from oldBoardKey can leak onto activeBoardKey
    clearAllBoardSyncTimers();

    // Flush any unsynced edits strictly to oldBoardKey before replacing history with the new board
    if (
      liveConnectionStatus === 'connected' &&
      oldBoardKey !== 'local' &&
      historyBoardKey === oldBoardKey &&
      !wasReadOnly
    ) {
      for (const page of pages) {
        const pid = page.id;
        const normalized = normalizeWorkSnapshot(getPageSnapshot(pid));
        const serialized = JSON.stringify(normalized);
        const oldSyncKey = `${oldBoardKey}:${pid}`;
        if (lastSyncedJsonRef.current[oldSyncKey] !== serialized) {
          lastSyncedJsonRef.current[oldSyncKey] = serialized;
          sendBoardUpdate(oldBoardKey, pid, normalized);
        }
      }
    }

    setEditingTextId(null);
    setSelectedEntity(null);
    const boardSnapshots = getCachedBoard(activeBoardKey);
    const nextSyncedMap: Record<string, string> = {};
    for (const [pid, snap] of Object.entries(boardSnapshots)) {
      const normalized = normalizeWorkSnapshot(snap);
      nextSyncedMap[`${activeBoardKey}:${pid}`] = JSON.stringify(normalized);
    }
    lastSyncedJsonRef.current = nextSyncedMap;
    replaceAllPageSnapshots(boardSnapshots, activeBoardKey);
  }, [
    liveSession,
    liveConnectionStatus,
    isStageReadOnly,
    activeBoardKey,
    historyBoardKey,
    pages,
    getPageSnapshot,
    getCachedBoard,
    replaceAllPageSnapshots,
    sendBoardUpdate,
    clearAllBoardSyncTimers,
  ]);

  // Broadcast local edits on the active board to the live room (debounced cleanly per page)
  useEffect(() => {
    if (!liveSession || liveConnectionStatus !== 'connected') return;
    if (isStageReadOnly) return;

    const currentBoardKey = activeBoardKey;
    if (currentBoardKey === 'local') return;
    // Never broadcast until useWorkHistory has atomically switched to currentBoardKey
    if (historyBoardKey !== currentBoardKey) return;

    for (const page of pages) {
      const pid = page.id;
      const normalized = normalizeWorkSnapshot(getPageSnapshot(pid));
      const serialized = JSON.stringify(normalized);
      const syncKey = `${currentBoardKey}:${pid}`;
      if (lastSyncedJsonRef.current[syncKey] === serialized) {
        if (boardSyncTimersRef.current[syncKey] !== undefined) {
          window.clearTimeout(boardSyncTimersRef.current[syncKey]);
          delete boardSyncTimersRef.current[syncKey];
        }
        continue;
      }

      if (boardSyncTimersRef.current[syncKey] !== undefined) {
        window.clearTimeout(boardSyncTimersRef.current[syncKey]);
      }
      boardSyncTimersRef.current[syncKey] = window.setTimeout(() => {
        delete boardSyncTimersRef.current[syncKey];
        if (activeBoardKeyRef.current !== currentBoardKey) return;
        lastSyncedJsonRef.current[syncKey] = serialized;
        sendBoardUpdate(currentBoardKey, pid, normalized);
      }, 150);
    }
  }, [
    liveSession,
    liveConnectionStatus,
    isStageReadOnly,
    activeBoardKey,
    historyBoardKey,
    pages,
    historiesByPage,
    getPageSnapshot,
    sendBoardUpdate,
  ]);

  // Sync teacher page navigation or student currentPageIndex
  useEffect(() => {
    if (!liveSession || liveConnectionStatus !== 'connected') return;
    if (liveSession.role === 'teacher') {
      const isInspectingStudentPrivately =
        settings.silentStudentInspection &&
        teacherViewedBoardKey !== 'teacher' &&
        teacherViewedBoardKey !== 'shared' &&
        liveControls.spotlightBoardKey !== teacherViewedBoardKey;
      if (isInspectingStudentPrivately) {
        return;
      }
      if (
        liveControls.activeLeftIndex !== safeLeftIndex ||
        liveControls.activeRightIndex !== safeRightIndex ||
        liveControls.isSplitView !== isSplitView
      ) {
        sendTeacherControls({
          activeLeftIndex: safeLeftIndex,
          activeRightIndex: safeRightIndex,
          isSplitView,
        });
      }
    } else {
      const globalFocusedIndex = resolveGlobalPageIndex(focusedPage, pages);
      sendStudentStatus({
        currentPageIndex:
          globalFocusedIndex >= 0 ? globalFocusedIndex : focusedPageIndex,
      });
    }
  }, [
    liveSession,
    liveConnectionStatus,
    settings.silentStudentInspection,
    teacherViewedBoardKey,
    liveControls.spotlightBoardKey,
    safeLeftIndex,
    safeRightIndex,
    isSplitView,
    focusedPage,
    focusedPageIndex,
    pages,
    liveControls.activeLeftIndex,
    liveControls.activeRightIndex,
    liveControls.isSplitView,
    sendTeacherControls,
    sendStudentStatus,
  ]);

  // Report ephemeral view state (boardKey + global page indices) for live presence
  useEffect(() => {
    if (!liveSession || liveConnectionStatus !== 'connected') return;
    if (activeBoardKey === 'local') return;

    const leftVisiblePage = visiblePages[safeLeftIndex] ?? null;
    const rightVisiblePage =
      isSplitView && visiblePages.length > 1
        ? (visiblePages[safeRightIndex] ?? null)
        : null;
    const focusedGlobalIdx = focusedPage
      ? resolveGlobalPageIndex(focusedPage, pages)
      : leftVisiblePage
        ? resolveGlobalPageIndex(leftVisiblePage, pages)
        : -1;
    const primaryGlobalIdx = focusedGlobalIdx >= 0 ? focusedGlobalIdx : 0;

    let secondaryGlobalIdx: number | null = null;
    if (isSplitView && visiblePages.length > 1) {
      const secondaryPage =
        focusedSlot === 'right' ? leftVisiblePage : rightVisiblePage;
      if (secondaryPage && secondaryPage.id !== focusedPage?.id) {
        const idx = resolveGlobalPageIndex(secondaryPage, pages);
        if (idx >= 0) secondaryGlobalIdx = idx;
      }
    }

    sendViewState({
      boardKey: activeBoardKey,
      pageIndex: primaryGlobalIdx,
      secondaryPageIndex: secondaryGlobalIdx,
    });
  }, [
    liveSession,
    liveConnectionStatus,
    activeBoardKey,
    pages,
    visiblePages,
    safeLeftIndex,
    safeRightIndex,
    isSplitView,
    focusedSlot,
    focusedPage,
    sendViewState,
  ]);

  const otherBoardViewers = useMemo(() => {
    if (!liveSession) return [];
    return resolveViewersForBoard(
      liveViewers,
      activeBoardKey,
      liveSession.participantId
    );
  }, [liveSession, liveViewers, activeBoardKey]);

  const hasRemoteViewerOnActiveBoard = otherBoardViewers.length > 0;

  const focusedGlobalPageIndex = useMemo(() => {
    if (!focusedPage) return 0;
    const idx = pages.findIndex((p) => p.id === focusedPage.id);
    return idx >= 0 ? idx : focusedPageIndex;
  }, [pages, focusedPage, focusedPageIndex]);

  const secondaryGlobalPageIndex = useMemo(() => {
    if (!isSplitView || visiblePages.length <= 1) return null;
    const otherSlotPage =
      focusedSlot === 'right'
        ? visiblePages[safeLeftIndex]
        : visiblePages[safeRightIndex];
    if (!otherSlotPage || otherSlotPage.id === focusedPage?.id) return null;
    const idx = pages.findIndex((p) => p.id === otherSlotPage.id);
    return idx >= 0 ? idx : null;
  }, [
    isSplitView,
    visiblePages,
    focusedSlot,
    safeLeftIndex,
    safeRightIndex,
    focusedPage?.id,
    pages,
  ]);

  const studentActivePageInfo = useMemo(() => {
    if (!liveSession) return null;
    return getTargetStudentActivePageInfo({
      role: liveSession.role,
      activeBoardKey,
      teacherPageIndex: focusedGlobalPageIndex,
      teacherSecondaryPageIndex: secondaryGlobalPageIndex,
      participants: liveParticipants,
      viewers: liveViewers,
    });
  }, [
    liveSession,
    activeBoardKey,
    focusedGlobalPageIndex,
    secondaryGlobalPageIndex,
    liveParticipants,
    liveViewers,
  ]);

  const teacherViewingMyBoardInfo = useMemo(() => {
    if (!liveSession) return null;
    return getTeacherViewingMyBoardInfo({
      role: liveSession.role,
      selfParticipantId: liveSession.participantId,
      activeBoardKey,
      viewers: liveViewers,
    });
  }, [liveSession, activeBoardKey, liveViewers]);

  // Avoid showing duplicate inline chips for the student/teacher already highlighted by dedicated status pills
  const extraBoardViewers = useMemo(() => {
    return otherBoardViewers.filter((v) => {
      if (studentActivePageInfo && v.participantId === studentActivePageInfo.studentId) {
        return false;
      }
      if (teacherViewingMyBoardInfo && v.role === 'teacher') {
        return false;
      }
      return true;
    });
  }, [otherBoardViewers, studentActivePageInfo, teacherViewingMyBoardInfo]);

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

  // Ensure activeTool matches focused page's Engine Preset unless All Tools override or Live tool scope is active
  useEffect(() => {
    if (!focusedPage) return;
    if (toolScopeResolution.effectiveTools) return;
    const preset = ENGINE_PRESETS[focusedPage.enginePreset] ?? ENGINE_PRESETS.all;
    if (
      focusedPage.enginePreset !== 'all' &&
      !showAllToolsOverride &&
      !preset.tools.includes(activeTool)
    ) {
      setActiveTool(preset.defaultTool);
    }
  }, [
    focusedPage,
    showAllToolsOverride,
    activeTool,
    toolScopeResolution.effectiveTools,
  ]);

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
          const firstAddedIndex = pages.length;
          pageUrlsRef.current.push(...newPages.map((p) => p.url));
          setPages((prev) => [...prev, ...newPages]);
          if (isSplitView) {
            setRightPageIndex(firstAddedIndex);
            setFocusedSlot('right');
          } else {
            setLeftPageIndex(firstAddedIndex);
            setFocusedSlot('left');
          }
          setIsTeacherDrawerOpen(false);
        } else {
          for (const u of pageUrlsRef.current) {
            if (u.startsWith('blob:')) URL.revokeObjectURL(u);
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
          setLeftZoomFactor(1);
          setRightZoomFactor(1);
        }
        if (liveSession?.role === 'teacher') {
          setHasLocalUnsyncedAssets(true);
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
    [pages.length, isSplitView, resetAllPages, liveSession?.role]
  );

  const handleRequestUploadWorksheets = useCallback(
    (files: File[], append: boolean) => {
      if (!append && pages.length > 0) {
        setPendingUploadRequest({ files, append: false });
        return;
      }
      void applyWorksheetUpload(files, append);
    },
    [pages.length, applyWorksheetUpload]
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
      if (liveSession?.role === 'teacher') {
        setHasLocalUnsyncedAssets(true);
      }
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
    if (liveSession?.role === 'teacher') {
      setHasLocalUnsyncedAssets(true);
      sendTeacherControls({ audioBookmarks: [] });
    } else {
      setLocalAudioBookmarks([]);
    }
  }, [liveSession?.role, sendTeacherControls]);

  const handleSelectActivePage = useCallback(
    (nextIndex: number) => {
      if (isStudentPageLocked || visiblePages.length === 0) return;
      const clamped = Math.max(0, Math.min(visiblePages.length - 1, nextIndex));
      clearSelectionAndFlush();
      setShowAllToolsOverride(false);
      setLeftPageIndex(clamped);
      setFocusedSlot('left');
    },
    [isStudentPageLocked, visiblePages.length, clearSelectionAndFlush]
  );

  const handleSelectCompanionPage = useCallback(
    (nextRightIndex: number) => {
      if (isStudentPageLocked || visiblePages.length === 0) return;
      const clamped = Math.max(0, Math.min(visiblePages.length - 1, nextRightIndex));
      clearSelectionAndFlush();
      setRightPageIndex(clamped);
      if (isSplitView) {
        setFocusedSlot('right');
      }
    },
    [isStudentPageLocked, visiblePages.length, isSplitView, clearSelectionAndFlush]
  );

  const handleSwapSplitPages = useCallback(() => {
    if (isStudentSplitLocked || visiblePages.length <= 1 || !isSplitView) return;
    clearSelectionAndFlush();
    const prevLeft = safeLeftIndex;
    const prevRight = safeRightIndex;
    setLeftPageIndex(prevRight);
    setRightPageIndex(prevLeft);
    setLeftZoomFactor(rightZoomFactor);
    setRightZoomFactor(leftZoomFactor);
    setFocusedSlot((prev) => (prev === 'left' ? 'right' : 'left'));
  }, [
    isStudentSplitLocked,
    visiblePages.length,
    isSplitView,
    safeRightIndex,
    safeLeftIndex,
    rightZoomFactor,
    leftZoomFactor,
    clearSelectionAndFlush,
  ]);

  const handleStartSplitResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const containerEl = stagesContainerRef.current;
      if (!containerEl) return;

      const updateFromClientX = (clientX: number) => {
        const rect = containerEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        const pct = ((clientX - rect.left) / rect.width) * 100;
        const clamped = Math.max(25, Math.min(75, Math.round(pct * 10) / 10));
        setSplitRatioPercent(clamped);
      };

      const onPointerMove = (ev: PointerEvent) => {
        updateFromClientX(ev.clientX);
      };
      const onPointerUp = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    },
    []
  );

  const handleToggleSplitView = useCallback(() => {
    if (isStudentSplitLocked || visiblePages.length <= 1) return;
    clearSelectionAndFlush();
    setIsSplitView((prev) => {
      const next = !prev;
      if (next) {
        if (safeRightIndex === safeLeftIndex) {
          const paired =
            safeLeftIndex + 1 < visiblePages.length
              ? safeLeftIndex + 1
              : Math.max(0, safeLeftIndex - 1);
          setRightPageIndex(paired);
        }
        setFocusedSlot('left');
      } else {
        // Keep whichever page and zoom the user was focused on
        if (focusedSlot === 'right') {
          setLeftZoomFactor(rightZoomFactor);
        }
        setLeftPageIndex(focusedPageIndex);
        setFocusedSlot('left');
      }
      return next;
    });
  }, [
    isStudentSplitLocked,
    visiblePages.length,
    safeLeftIndex,
    safeRightIndex,
    focusedSlot,
    rightZoomFactor,
    focusedPageIndex,
    clearSelectionAndFlush,
  ]);

  const handleChangePageEngine = useCallback(
    (pageId: string, preset: EnginePresetId) => {
      setPages((prev) =>
        prev.map((p) => (p.id === pageId ? { ...p, enginePreset: preset } : p))
      );
      setShowAllToolsOverride(false);
      if (preset !== 'all') {
        setActiveTool(ENGINE_PRESETS[preset].defaultTool);
      }
      if (liveSession?.role === 'teacher') {
        setHasLocalUnsyncedAssets(true);
      }
    },
    [liveSession?.role]
  );

  const handleApplyEngineToAllPages = useCallback((preset: EnginePresetId) => {
    setPages((prev) => prev.map((p) => ({ ...p, enginePreset: preset })));
    setShowAllToolsOverride(false);
    if (preset !== 'all') {
      setActiveTool(ENGINE_PRESETS[preset].defaultTool);
    }
    if (liveSession?.role === 'teacher') {
      setHasLocalUnsyncedAssets(true);
    }
  }, [liveSession?.role]);

  const handleRemovePage = useCallback(
    (pageId: string) => {
      if (pages.length <= 1) return;
      clearSelectionAndFlush();
      setPages((prev) => {
        const removed = prev.find((p) => p.id === pageId);
        if (removed && removed.url.startsWith('blob:')) {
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
      if (liveSession?.role === 'teacher') {
        setHasLocalUnsyncedAssets(true);
        if (
          Array.isArray(liveControls.allowedPageIds) &&
          liveControls.allowedPageIds.includes(pageId)
        ) {
          sendTeacherControls({
            allowedPageIds: liveControls.allowedPageIds.filter((id) => id !== pageId),
          });
        }
      }
    },
    [
      pages.length,
      clearSelectionAndFlush,
      liveSession?.role,
      liveControls.allowedPageIds,
      sendTeacherControls,
    ]
  );

  const handleSelectTool = useCallback(
    (nextTool: ToolType) => {
      if (focusedPage && editingTextId) {
        setEditingTextId(null);
        flushPendingGesture(focusedPage.id);
      }
      setSelectedEntity(null);
      setIsSpaceHeld(false);
      // Switch to bright Yellow automatically if choosing Highlighter while Black/Grey/very dark colour is selected
      if (
        nextTool === 'highlighter' &&
        (selectedColour.id === 'grey' ||
          isVeryDarkColor(selectedColour.swatchHex))
      ) {
        setSelectedColour(COLOUR_PALETTE[3]); // Yellow
      }
      setActiveTool(nextTool);
    },
    [
      focusedPage,
      editingTextId,
      flushPendingGesture,
      selectedColour.id,
      selectedColour.swatchHex,
    ]
  );

  const handleCommitCustomColour = useCallback((colour: ColourOption) => {
    setRecentCustomColours((prev) => {
      const next = pushRecentCustomColour(prev, colour);
      saveRecentCustomColours(next);
      return next;
    });
  }, []);

  const effectiveTool: ToolType =
    isSpaceHeld && settings.spacebarPan ? 'pan' : activeTool;

  const isTextToolActive =
    effectiveTool === 'text' || effectiveTool === 'letter';
  const activePaletteColour = isTextToolActive
    ? selectedTextColour
    : selectedColour;

  const handleSelectColour = useCallback(
    (colour: ColourOption) => {
      if (isTextToolActive) {
        setSelectedTextColour(colour);
      } else {
        setSelectedColour(colour);
      }
      if (!focusedPage || !selectedEntity) return;

      const pid = focusedPage.id;
      if (selectedEntity.kind === 'text' && isTextToolActive) {
        if (editingTextId === selectedEntity.id) {
          const sel =
            activeTextSelection?.textId === selectedEntity.id
              ? activeTextSelection
              : null;
          if (sel && sel.end > sel.start) {
            updateTextLive(pid, selectedEntity.id, (prev) => ({
              ...prev,
              colorSpans: applyColorToTextRange(
                prev.text,
                prev.colorSpans,
                prev.color,
                sel.start,
                sel.end,
                colour.textHex
              ),
            }));
            window.requestAnimationFrame(() => {
              const inputEl = document.querySelector<HTMLTextAreaElement>(
                '[data-testid="active-text-input"]'
              );
              if (inputEl) {
                inputEl.focus({ preventScroll: true });
                inputEl.setSelectionRange(sel.start, sel.end);
              }
            });
          } else {
            const targetItem = getPageSnapshot(pid).texts.find(
              (t) => t.id === selectedEntity.id
            );
            if (
              targetItem &&
              !targetItem.isLetterBox &&
              ((targetItem.colorSpans && targetItem.colorSpans.length > 0) ||
                activeTextTypingColor)
            ) {
              setActiveTextTypingColor(colour.textHex);
            } else {
              updateTextLive(pid, selectedEntity.id, (prev) => ({
                ...prev,
                color: colour.textHex,
                colorSpans: undefined,
              }));
              setActiveTextTypingColor(null);
            }
            window.requestAnimationFrame(() => {
              document
                .querySelector<HTMLTextAreaElement>(
                  '[data-testid="active-text-input"]'
                )
                ?.focus({ preventScroll: true });
            });
          }
        } else {
          commitTextChange(pid, selectedEntity.id, (prev) => ({
            ...prev,
            color: colour.textHex,
            colorSpans: undefined,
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
      getPageSnapshot,
      selectedEntity,
      effectiveTool,
      isTextToolActive,
      editingTextId,
      activeTextSelection,
      activeTextTypingColor,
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
          window.requestAnimationFrame(() => {
            document
              .querySelector<HTMLTextAreaElement>('[data-testid="active-text-input"]')
              ?.focus({ preventScroll: true });
          });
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
    if (
      !focusedPage ||
      isStageReadOnly ||
      hideStudentToolbars ||
      toolbarActionScope.hideHistoryActions
    ) {
      return;
    }
    setEditingTextId(null);
    setSelectedEntity(null);
    undoPage(focusedPage.id);
  }, [
    focusedPage,
    isStageReadOnly,
    hideStudentToolbars,
    toolbarActionScope.hideHistoryActions,
    undoPage,
  ]);

  const handleRedo = useCallback(() => {
    if (
      !focusedPage ||
      isStageReadOnly ||
      hideStudentToolbars ||
      toolbarActionScope.hideHistoryActions
    ) {
      return;
    }
    setEditingTextId(null);
    setSelectedEntity(null);
    redoPage(focusedPage.id);
  }, [
    focusedPage,
    isStageReadOnly,
    hideStudentToolbars,
    toolbarActionScope.hideHistoryActions,
    redoPage,
  ]);

  // Keyboard shortcuts: Undo, Redo, Delete selected entity, and Spacebar temporary Move
  useEffect(() => {
    const isModalOpen =
      showClearModal ||
      showSettingsModal ||
      showLiveModal ||
      pendingUploadRequest !== null;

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
        selectedEntity &&
        !editingTextId &&
        !isStageReadOnly &&
        !hideStudentToolbars &&
        (e.key === 'Delete' ||
          (e.key === 'Backspace' && selectedEntity.kind !== 'text'))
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
    showLiveModal,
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
    isStageReadOnly,
    hideStudentToolbars,
    isStudentFullscreen,
    handleExitStudentFullscreen,
  ]);

  const isSplitActive = isComparePeerActive || (isSplitView && visiblePages.length > 1);
  const activeZoomSlot: 'left' | 'right' = isSplitActive
    ? focusedSlot
    : 'left';
  const activeZoomFactor =
    activeZoomSlot === 'right' ? rightZoomFactor : leftZoomFactor;
  const zoomPercent = Math.round(activeZoomFactor * 100);

  const stepSlotZoom = useCallback(
    (slot: 'left' | 'right', direction: 1 | -1) => {
      const setter = slot === 'right' ? setRightZoomFactor : setLeftZoomFactor;
      setter((prev) => {
        const next = Math.round((prev + direction * ZOOM_STEP) * 100) / 100;
        return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
      });
    },
    []
  );

  const resetSlotZoom = useCallback((slot: 'left' | 'right') => {
    if (slot === 'right') {
      setRightZoomFactor(1);
    } else {
      setLeftZoomFactor(1);
    }
  }, []);

  const handleZoomIn = useCallback(() => {
    stepSlotZoom(activeZoomSlot, 1);
  }, [activeZoomSlot, stepSlotZoom]);

  const handleZoomOut = useCallback(() => {
    stepSlotZoom(activeZoomSlot, -1);
  }, [activeZoomSlot, stepSlotZoom]);

  const handleFitScreen = useCallback(() => {
    resetSlotZoom(activeZoomSlot);
  }, [activeZoomSlot, resetSlotZoom]);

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

  const activeAudioBookmarks: AudioBookmark[] = liveSession
    ? (liveControls.audioBookmarks ?? [])
    : localAudioBookmarks;

  const handleUpdateAudioBookmarks = useCallback(
    (nextBookmarks: AudioBookmark[]) => {
      if (liveSession) {
        if (liveSession.role !== 'teacher') return;
        sendTeacherControls({ audioBookmarks: nextBookmarks });
      } else {
        setLocalAudioBookmarks(nextBookmarks);
      }
    },
    [liveSession, sendTeacherControls]
  );

  const buildCurrentLessonPackage = useCallback(
    async (title: string, includeTeacherNotes: boolean): Promise<Blob> => {
      const teacherSnapshots: Record<string, WorkSnapshot> = {};
      if (includeTeacherNotes) {
        const teacherSource =
          !liveSession ||
          activeBoardKey === 'teacher' ||
          activeBoardKey === 'shared'
            ? (pid: string) => normalizeWorkSnapshot(getPageSnapshot(pid))
            : (pid: string) =>
                normalizeWorkSnapshot(
                  getCachedBoard(
                    liveControls.collaborationMode === 'shared'
                      ? 'shared'
                      : 'teacher'
                  )[pid]
                );
        for (const p of pages) {
          const snap = teacherSource(p.id);
          if (snapshotHasWork(snap)) {
            teacherSnapshots[p.id] = snap;
          }
        }
      }
      return encodeKlaswellPackageBlob({
        title,
        pages,
        audio,
        audioBookmarks: activeAudioBookmarks,
        teacherBoardByPageId: teacherSnapshots,
      });
    },
    [
      liveSession,
      activeBoardKey,
      liveControls.collaborationMode,
      pages,
      audio,
      activeAudioBookmarks,
      getPageSnapshot,
      getCachedBoard,
    ]
  );

  const applyHydratedLessonPackage = useCallback(
    (hydrated: HydratedKlaswellPackage) => {
      for (const u of pageUrlsRef.current) {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      }
      pageUrlsRef.current = hydrated.pageObjectUrls;
      if (audioUrlRef.current && audioUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      audioUrlRef.current = hydrated.audio?.url ?? null;

      setPages(hydrated.pages);
      setAudio(hydrated.audio);
      setLeftPageIndex(0);
      setRightPageIndex(hydrated.pages.length > 1 ? 1 : 0);
      setIsSplitView(false);
      setFocusedSlot('left');
      setShowAllToolsOverride(false);
      setEditingTextId(null);
      setSelectedEntity(null);

      const targetBoard =
        liveSession?.role === 'teacher'
          ? liveControls.collaborationMode === 'shared'
            ? 'shared'
            : 'teacher'
          : 'local';
      if (liveSession?.role === 'teacher') {
        setTeacherViewedBoardKey(targetBoard);
        setHasLocalUnsyncedAssets(true);
        sendTeacherControls({ audioBookmarks: hydrated.audioBookmarks });
      } else {
        setLocalAudioBookmarks(hydrated.audioBookmarks);
      }

      if (Object.keys(hydrated.teacherBoardByPageId).length > 0) {
        replaceAllPageSnapshots(hydrated.teacherBoardByPageId, targetBoard);
      } else {
        resetAllPages();
      }
      setIsTeacherDrawerOpen(false);
      pushToast({
        message:
          liveSession?.role === 'teacher'
            ? `Đã mở giáo án "${hydrated.title}" — bấm "Cập nhật đề lên lớp" nếu muốn đồng bộ ngay cho học sinh.`
            : `Đã mở giáo án "${hydrated.title}" (${hydrated.pages.length} trang).`,
        variant: 'success',
      });
    },
    [
      liveSession?.role,
      liveControls.collaborationMode,
      sendTeacherControls,
      replaceAllPageSnapshots,
      resetAllPages,
    ]
  );

  const handleSaveLessonToLibrary = useCallback(
    async (title: string, includeTeacherNotes: boolean) => {
      const packageBlob = await buildCurrentLessonPackage(
        title,
        includeTeacherNotes
      );
      await saveLessonToLibrary({
        title,
        pagesCount: pages.length,
        hasAudio: Boolean(audio),
        bookmarksCount: activeAudioBookmarks.length,
        packageBlob,
      });
      pushToast({
        message: `Đã lưu giáo án "${title.trim() || 'Bài giảng Klaswell'}" vào Thư viện trình duyệt.`,
        variant: 'success',
      });
    },
    [buildCurrentLessonPackage, pages.length, audio, activeAudioBookmarks.length]
  );

  const handleExportLessonFile = useCallback(
    async (title: string, includeTeacherNotes: boolean) => {
      const packageBlob = await buildCurrentLessonPackage(
        title,
        includeTeacherNotes
      );
      const safeName =
        (title.trim() || 'bai-giang-klaswell')
          .replace(/[^\p{L}\p{N}_-]+/gu, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '')
          .toLowerCase() || 'bai-giang-klaswell';
      triggerDownloadBlob(packageBlob, `${safeName}.klaswell`);
      pushToast({
        message: `Đã xuất file ${safeName}.klaswell.`,
        variant: 'success',
      });
    },
    [buildCurrentLessonPackage]
  );

  const handleImportLessonFile = useCallback(
    async (file: File) => {
      const hydrated = await hydrateKlaswellPackageBlob(file);
      applyHydratedLessonPackage(hydrated);
    },
    [applyHydratedLessonPackage]
  );

  const handleLoadSavedLessonFromLibrary = useCallback(
    async (id: string) => {
      const record = await getSavedLessonBlob(id);
      if (!record) {
        throw new Error('Không tìm thấy giáo án này trong thư viện.');
      }
      const hydrated = await hydrateKlaswellPackageBlob(record.packageBlob);
      applyHydratedLessonPackage(hydrated);
    },
    [applyHydratedLessonPackage]
  );

  const handleExportSavedLessonFromLibrary = useCallback(
    async (id: string, title: string) => {
      const record = await getSavedLessonBlob(id);
      if (!record) return;
      const safeName =
        (title.trim() || 'bai-giang-klaswell')
          .replace(/[^\p{L}\p{N}_-]+/gu, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '')
          .toLowerCase() || 'bai-giang-klaswell';
      triggerDownloadBlob(record.packageBlob, `${safeName}.klaswell`);
    },
    []
  );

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
      const blob = await exportPageToPngBlob(focusedPage, snapshot);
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
    if (visiblePages.length === 0 || isExporting) return;

    if (focusedPage && editingTextId) {
      setEditingTextId(null);
      flushPendingGesture(focusedPage.id);
    }
    setSelectedEntity(null);

    setIsExporting(true);
    try {
      const pdfBlob = await exportAllPagesToPdfBlob(visiblePages, (pid) =>
        getPageSnapshot(pid)
      );
      const baseName =
        visiblePages[0].name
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

  const handleCreateLiveRoom = useCallback(
    async (params: {
      title: string;
      teacherName: string;
      collaborationMode: CollaborationMode;
      onCodeReady?: (code: string) => void;
    }): Promise<{ code: string } | null> => {
      setLiveModalError(null);
      setLiveBusy(true);
      setLiveBusyStatus('Đang tạo phòng học...');
      let createdRoom: { code: string; teacherToken: string } | null = null;
      try {
        const created = await createLiveRoom({
          title: params.title,
          teacherName: params.teacherName,
          collaborationMode: params.collaborationMode,
        });
        createdRoom = { code: created.code, teacherToken: created.teacherToken };
        saveTeacherTokenForRoom(created.code, created.teacherToken);
        params.onCodeReady?.(created.code);

        const uploadTasks: Promise<unknown>[] = [];
        if (pages.length > 0) {
          uploadTasks.push(
            uploadRoomPages(
              created.code,
              created.teacherToken,
              pages,
              (msg) => setLiveBusyStatus(msg)
            )
          );
        }
        if (audio) {
          uploadTasks.push(
            uploadRoomAudio(
              created.code,
              created.teacherToken,
              audio,
              (msg) => setLiveBusyStatus(msg)
            )
          );
        }
        if (uploadTasks.length > 0) {
          await Promise.all(uploadTasks);
        }

        const preRoomSnapshots: Record<string, WorkSnapshot> = {};
        for (const [pid, entry] of Object.entries(historiesByPage)) {
          const norm = normalizeWorkSnapshot(entry.present);
          if (snapshotHasWork(norm)) {
            preRoomSnapshots[pid] = norm;
          }
        }
        pendingCreateRoomSnapshotsRef.current =
          Object.keys(preRoomSnapshots).length > 0 ? preRoomSnapshots : null;
        pendingCreateBookmarksRef.current =
          localAudioBookmarks.length > 0 ? localAudioBookmarks : null;

        const initialBoardKey =
          params.collaborationMode === 'shared' ? 'shared' : 'teacher';
        setTeacherViewedBoardKey(initialBoardKey);
        setHasLocalUnsyncedAssets(false);

        const nextUrl = new URL(window.location.href);
        nextUrl.pathname = '/';
        nextUrl.searchParams.delete('view');
        nextUrl.searchParams.set('room', created.code);
        window.history.replaceState({}, '', nextUrl.toString());
        justEnteredRoomFromModalRef.current = true;

        connectToRoom({
          code: created.code,
          role: 'teacher',
          participantId: 'teacher',
          name: params.teacherName,
          teacherToken: created.teacherToken,
        });

        return { code: created.code };
      } catch (err) {
        if (createdRoom) {
          removeTeacherTokenForRoom(createdRoom.code);
          void deleteLiveRoom(createdRoom.code, createdRoom.teacherToken).catch(
            () => {}
          );
        }
        setLiveModalError(
          err instanceof Error
            ? err.message
            : 'Không thể tạo phòng học. Vui lòng thử lại.'
        );
        return null;
      } finally {
        setLiveBusy(false);
        setLiveBusyStatus(null);
      }
    },
    [pages, audio, historiesByPage, localAudioBookmarks, connectToRoom]
  );

  const handleJoinLiveRoom = useCallback(
    async (params: { code: string; studentName: string }): Promise<boolean> => {
      setLiveModalError(null);
      setLiveBusy(true);
      setLiveBusyStatus('Đang kết nối vào lớp học...');
      try {
        const existing = getSavedStudentIdentity(params.code);
        const joined = await joinLiveRoom({
          code: params.code,
          name: params.studentName,
          participantId: existing?.participantId,
        });
        saveStudentIdentity(
          joined.room.code,
          joined.participantId,
          joined.name
        );

        const nextUrl = new URL(window.location.href);
        nextUrl.pathname = '/';
        nextUrl.searchParams.delete('view');
        nextUrl.searchParams.set('room', joined.room.code);
        window.history.replaceState({}, '', nextUrl.toString());
        justEnteredRoomFromModalRef.current = true;

        setIsTeacherDrawerOpen(false);
        setAppRoute('workspace');
        connectToRoom({
          code: joined.room.code,
          role: 'student',
          participantId: joined.participantId,
          name: joined.name,
        });
        return true;
      } catch (err) {
        setLiveModalError(
          err instanceof Error
            ? err.message
            : 'Không thể tham gia lớp học. Vui lòng kiểm tra lại mã lớp.'
        );
        return false;
      } finally {
        setLiveBusy(false);
        setLiveBusyStatus(null);
      }
    },
    [connectToRoom]
  );

  const handlePushAssetsToRoom = useCallback(async () => {
    if (!liveSession || liveSession.role !== 'teacher' || !liveSession.teacherToken) {
      return;
    }
    setIsSyncingAssets(true);
    try {
      const syncTasks: Promise<unknown>[] = [];
      if (pages.length > 0) {
        syncTasks.push(
          uploadRoomPages(liveSession.code, liveSession.teacherToken, pages)
        );
      }
      if (audio?.blob) {
        syncTasks.push(
          uploadRoomAudio(liveSession.code, liveSession.teacherToken, audio)
        );
      } else if (!audio && liveRoom?.audio) {
        syncTasks.push(
          deleteRoomAudio(liveSession.code, liveSession.teacherToken)
        );
      }
      if (syncTasks.length > 0) {
        await Promise.all(syncTasks);
      }
      if (
        Array.isArray(liveControls.allowedPageIds) &&
        !liveControls.allowedPageIds.some((id) => pages.some((p) => p.id === id))
      ) {
        sendTeacherControls({ allowedPageIds: null });
      }
      setHasLocalUnsyncedAssets(false);
      pushToast({
        message: 'Đã cập nhật đề và audio mới lên lớp!',
        variant: 'success',
      });
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Không thể đồng bộ tài liệu lên phòng học.'
      );
    } finally {
      setIsSyncingAssets(false);
    }
  }, [
    liveSession,
    pages,
    audio,
    liveRoom?.audio,
    liveControls.allowedPageIds,
    sendTeacherControls,
  ]);

  const handleLeaveLiveRoom = useCallback(() => {
    const wasStudent =
      liveSession?.role === 'student' ||
      teacherSessionRef.current?.role === 'student';
    connectedRoomCodeRef.current = null;
    setIsLaserMode(false);
    setTeacherLocalLaser({ active: false, pageId: null, x: 0, y: 0 });
    setHasLocalUnsyncedAssets(false);
    teacherSessionRef.current = null;
    disconnectLiveRoom();
    if (wasStudent) {
      clearStudentRoomWorkspace();
    }

    const nextUrl = new URL(window.location.href);
    if (nextUrl.searchParams.has('room')) {
      nextUrl.searchParams.delete('room');
      window.history.replaceState({}, '', nextUrl.toString());
    }
  }, [disconnectLiveRoom, liveSession?.role, clearStudentRoomWorkspace]);

  const handleConfirmDeleteLiveRoom = useCallback(async () => {
    if (isClosingLiveRoom || !liveSession || liveSession.role !== 'teacher') {
      setShowCloseRoomModal(false);
      return;
    }
    const token =
      liveSession.teacherToken || getTeacherTokenForRoom(liveSession.code);
    if (!token) {
      setShowCloseRoomModal(false);
      handleLeaveLiveRoom();
      return;
    }
    setIsClosingLiveRoom(true);
    try {
      await deleteLiveRoom(liveSession.code, token);
      removeTeacherTokenForRoom(liveSession.code);
      setShowCloseRoomModal(false);
      handleLeaveLiveRoom();
      pushToast({
        message: 'Đã đóng và xóa vĩnh viễn lớp học khỏi máy chủ.',
        variant: 'success',
      });
    } catch (err) {
      setShowCloseRoomModal(false);
      pushToast({
        message:
          err instanceof Error ? err.message : 'Không thể đóng lớp học lúc này.',
        variant: 'error',
      });
    } finally {
      setIsClosingLiveRoom(false);
    }
  }, [isClosingLiveRoom, liveSession, handleLeaveLiveRoom]);

  const handleLaserMove = useCallback(
    (state: { active: boolean; pageId: string; x: number; y: number }) => {
      setTeacherLocalLaser(state);
      const now = Date.now();
      if (!state.active || now - lastLaserSentAtRef.current >= 45) {
        lastLaserSentAtRef.current = now;
        sendLaserPointer(state);
      }
    },
    [sendLaserPointer]
  );

  const handleCursorMove = useCallback(
    (state: { active: boolean; pageId: string; x: number; y: number }) => {
      if (!liveSession || liveConnectionStatus !== 'connected') return;
      if (!settings.showLiveCursors || !hasRemoteViewerOnActiveBoard) return;
      const now = Date.now();
      if (!state.active || now - lastCursorSentAtRef.current >= 80) {
        lastCursorSentAtRef.current = now;
        sendCursorMove({
          boardKey: activeBoardKey,
          pageId: state.pageId,
          x: state.x,
          y: state.y,
          active: state.active,
        });
      }
    },
    [
      liveSession,
      liveConnectionStatus,
      settings.showLiveCursors,
      hasRemoteViewerOnActiveBoard,
      activeBoardKey,
      sendCursorMove,
    ]
  );

  const activeTimerState: ClassroomTimerState = liveSession
    ? (liveControls.timer ?? DEFAULT_TIMER_STATE)
    : localTimerState;
  const canControlTimer = !liveSession || liveSession.role === 'teacher';
  const effectiveClockOffsetMs = liveSession ? serverClockOffsetMs : 0;

  const handleUpdateTimer = useCallback(
    (nextTimer: ClassroomTimerState) => {
      if (liveSession) {
        if (liveSession.role !== 'teacher') return;
        sendTeacherControls({ timer: nextTimer });
      } else {
        setLocalTimerState(nextTimer);
      }
    },
    [liveSession, sendTeacherControls]
  );

  const handleToggleTimerWidget = useCallback(() => {
    if (!canControlTimer) return;
    if (activeTimerState.visible) {
      const paused = activeTimerState.running
        ? toggleTimerRunning(
            activeTimerState,
            Date.now() + effectiveClockOffsetMs
          )
        : activeTimerState;
      handleUpdateTimer({ ...paused, visible: false });
    } else {
      handleUpdateTimer({ ...activeTimerState, visible: true });
    }
  }, [
    canControlTimer,
    activeTimerState,
    effectiveClockOffsetMs,
    handleUpdateTimer,
  ]);

  const handleCountdownExpired = useCallback(
    (expiredTimer: ClassroomTimerState) => {
      if (!canControlTimer) return;
      const settledTimer: ClassroomTimerState = {
        ...expiredTimer,
        running: false,
        accumulatedMs: expiredTimer.durationMs,
        startedAt: null,
      };
      if (liveSession && liveSession.role === 'teacher') {
        const shouldAutoLock =
          expiredTimer.autoLockOnExpire && !liveControls.drawingLocked;
        sendTeacherControls({
          timer: settledTimer,
          ...(shouldAutoLock ? { drawingLocked: true } : {}),
        });
        if (shouldAutoLock) {
          pushToast({
            message: 'Hết giờ! Đã tự động khóa vẽ học sinh.',
            variant: 'warning',
          });
        }
      } else {
        setLocalTimerState(settledTimer);
      }
    },
    [
      canControlTimer,
      liveSession,
      liveControls.drawingLocked,
      sendTeacherControls,
    ]
  );

  const renderStagePane = (
    page: WorksheetPage,
    slot: 'left' | 'right',
    paneLabel?: string,
    compareOptions?: {
      boardKey: string;
      snapshot: WorkSnapshot;
    }
  ) => {
    const pid = page.id;
    const isFocused = !isSplitActive || focusedSlot === slot;
    const paneZoomFactor = slot === 'right' ? rightZoomFactor : leftZoomFactor;
    const paneBoardKey = compareOptions ? compareOptions.boardKey : activeBoardKey;
    const paneSnapshot = compareOptions ? compareOptions.snapshot : getPageSnapshot(pid);
    const paneReadOnly = compareOptions ? true : isStageReadOnly;
    const paneNotesOnly = compareOptions ? false : peerAccess.notesOnlyMode;

    const focusThisPane = () => {
      if (isSplitActive && focusedSlot !== slot) {
        if (focusedPage && editingTextId) {
          setEditingTextId(null);
          flushPendingGesture(focusedPage.id);
        }
        setSelectedEntity(null);
        setFocusedSlot(slot);
      }
    };

    const activeLaser =
      liveSession?.role === 'teacher' && isLaserMode
        ? teacherLocalLaser
        : remoteLaserPointer;

    if (page.pageKind === 'text') {
      const canEditDoc = !liveSession || liveSession.role === 'teacher';
      return (
        <ReadingTextStage
          key={`${paneBoardKey}-${slot}-${pid}`}
          page={page}
          paneLabel={paneLabel}
          isFocusedPane={isFocused}
          onFocusPane={focusThisPane}
          selectedColour={selectedColour}
          activeGlobalTool={effectiveTool}
          zoomFactor={paneZoomFactor}
          ctrlWheelZoom={settings.ctrlWheelZoom}
          onWheelZoomStep={(dir) => stepSlotZoom(slot, dir)}
          snapshot={paneSnapshot}
          onUpsertAnnotation={(ann) => upsertPageTextAnnotation(pid, ann)}
          onDeleteAnnotation={(annId) => deletePageTextAnnotation(pid, annId)}
          onUpdateQuestionAnswerLive={(qId, val) =>
            updatePageQuestionAnswerLive(pid, qId, val)
          }
          onFlushPendingGesture={() => flushPendingGesture(pid)}
          isReadOnly={paneReadOnly || paneNotesOnly}
          isLaserMode={liveSession?.role === 'teacher' && isLaserMode}
          laserPointer={liveSession ? activeLaser : null}
          onLaserMove={handleLaserMove}
          remoteCursorsEnabled={Boolean(
            liveSession &&
              liveConnectionStatus === 'connected' &&
              settings.showLiveCursors
          )}
          cursorBoardKey={paneBoardKey}
          selfParticipantId={liveSession?.participantId ?? null}
          subscribeCursors={subscribeCursors}
          getCursorsSnapshot={getCursorsSnapshot}
          onCursorMove={
            !compareOptions &&
            liveSession &&
            liveConnectionStatus === 'connected' &&
            settings.showLiveCursors &&
            hasRemoteViewerOnActiveBoard &&
            !(liveSession.role === 'teacher' && isLaserMode)
              ? handleCursorMove
              : undefined
          }
          onEditPageContent={
            canEditDoc
              ? () => {
                  setEditingReadingPage(page);
                  setShowReadingCreatorModal(true);
                }
              : undefined
          }
        />
      );
    }

    return (
      <WorksheetStage
        key={`${paneBoardKey}-${slot}`}
        page={page}
        paneLabel={paneLabel}
        isFocusedPane={isFocused}
        onFocusPane={focusThisPane}
        activeTool={effectiveTool}
        selectedColour={activePaletteColour}
        logicalBrushSize={logicalBrushSize}
        logicalLineWidth={logicalLineWidth}
        logicalStampSize={logicalStampSize}
        logicalTextSize={logicalTextSize}
        textLineHeight={logicalTextLineHeight}
        onChangeDefaultTextLineHeight={setLogicalTextLineHeight}
        recentCustomColours={recentCustomColours}
        onCommitCustomColour={handleCommitCustomColour}
        activeTextSelection={isFocused && !paneReadOnly ? activeTextSelection : null}
        onTextSelectionChange={
          isFocused && !paneReadOnly ? setActiveTextSelection : undefined
        }
        activeTextTypingColor={
          isFocused && !paneReadOnly ? activeTextTypingColor : null
        }
        onChangeActiveTextTypingColor={
          isFocused && !paneReadOnly ? setActiveTextTypingColor : undefined
        }
        zoomFactor={paneZoomFactor}
        snapshot={paneSnapshot}
        selectedEntity={isFocused && !paneReadOnly ? selectedEntity : null}
        editingTextId={isFocused && !paneReadOnly ? editingTextId : null}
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
        onUpsertPinNote={(pin) => upsertPagePinNote(pid, pin)}
        onUpdatePinNoteLive={(id, fn) => updatePagePinNoteLive(pid, id, fn)}
        onDeletePinNote={(id) => deletePagePinNote(pid, id)}
        ctrlWheelZoom={settings.ctrlWheelZoom}
        shiftAxisLock={settings.shiftAxisLock}
        onWheelZoomStep={(dir) => stepSlotZoom(slot, dir)}
        onCanvasHoverChange={handleCanvasHoverChange}
        isReadOnly={paneReadOnly}
        notesOnlyMode={paneNotesOnly}
        isLaserMode={liveSession?.role === 'teacher' && isLaserMode}
        laserPointer={liveSession ? activeLaser : null}
        onLaserMove={handleLaserMove}
        remoteCursorsEnabled={Boolean(
          liveSession &&
            liveConnectionStatus === 'connected' &&
            settings.showLiveCursors
        )}
        cursorBoardKey={paneBoardKey}
        selfParticipantId={liveSession?.participantId ?? null}
        subscribeCursors={subscribeCursors}
        getCursorsSnapshot={getCursorsSnapshot}
        onCursorMove={
          !compareOptions &&
          liveSession &&
          liveConnectionStatus === 'connected' &&
          settings.showLiveCursors &&
          hasRemoteViewerOnActiveBoard &&
          !(liveSession.role === 'teacher' && isLaserMode)
            ? handleCursorMove
            : undefined
        }
      />
    );
  };

  const navigateToRoute = useCallback(
    (nextRoute: AppRoute, roomCodeOverride?: string | null) => {
      setAppRoute(nextRoute);
      const nextUrl = buildUrlForRoute(
        window.location.href,
        nextRoute,
        roomCodeOverride !== undefined ? roomCodeOverride : liveSession?.code
      );
      window.history.pushState({}, '', nextUrl);
    },
    [liveSession?.code]
  );

  const handleOpenDashboard = useCallback(() => {
    navigateToRoute('dashboard');
  }, [navigateToRoute]);

  const handleOpenAdminPortal = useCallback(() => {
    navigateToRoute('admin');
  }, [navigateToRoute]);

  const handleCloseDashboard = useCallback(() => {
    navigateToRoute('workspace');
  }, [navigateToRoute]);

  const handleEnterRoomFromDashboard = useCallback(
    (params: { code: string; teacherName: string; teacherToken: string }) => {
      setIsLaserMode(false);
      setTeacherLocalLaser({ active: false, pageId: null, x: 0, y: 0 });
      setHasLocalUnsyncedAssets(false);
      forceReloadRoomAssetsRef.current = true;
      navigateToRoute('workspace', params.code);

      connectToRoom({
        code: params.code,
        role: 'teacher',
        participantId: 'teacher',
        name: params.teacherName,
        teacherToken: params.teacherToken,
      });
    },
    [connectToRoom, navigateToRoute]
  );

  const handleSaveReadingPages = useCallback(
    (params: {
      documents: ReadingTextDocument[];
      openInSplitView: boolean;
      editingPageId?: string;
    }) => {
      if (params.editingPageId && params.documents[0]) {
        const updatedDoc = params.documents[0];
        setPages((prev) =>
          prev.map((p) =>
            p.id === params.editingPageId
              ? {
                  ...p,
                  name: updatedDoc.title.trim() || p.name,
                  textDoc: updatedDoc,
                }
              : p
          )
        );
        if (liveSession?.role === 'teacher') {
          setHasLocalUnsyncedAssets(true);
        }
        return;
      }

      const prevCount = pages.length;
      const createdPages = params.documents.map((doc, idx) =>
        createTextWorksheetPage({
          sourcePageNumber: prevCount + idx + 1,
          textDoc: doc,
        })
      );

      setPages((prev) => [...prev, ...createdPages]);

      if (createdPages.length >= 2) {
        setLeftPageIndex(prevCount);
        setRightPageIndex(prevCount + 1);
        setIsSplitView(true);
        setFocusedSlot('left');
      } else if (createdPages.length === 1) {
        if (params.openInSplitView && prevCount >= 1) {
          setLeftPageIndex(focusedPageIndex);
          setRightPageIndex(prevCount);
          setIsSplitView(true);
          setFocusedSlot('left');
        } else {
          setLeftPageIndex(prevCount);
          setFocusedSlot('left');
        }
      }

      setIsTeacherDrawerOpen(false);
      if (liveSession?.role === 'teacher') {
        setHasLocalUnsyncedAssets(true);
      }
    },
    [pages.length, focusedPageIndex, liveSession?.role]
  );

  const leftPage = visiblePages[safeLeftIndex] ?? null;
  const rightPage = visiblePages[safeRightIndex] ?? null;

  if (isAdminView) {
    return (
      <>
        <AdminPortal
          currentRoomCode={liveSession?.code ?? null}
          onNavigateWorkspace={() => navigateToRoute('workspace')}
          onNavigateDashboard={() => navigateToRoute('dashboard')}
          onEnterRoomAsTeacher={handleEnterRoomFromDashboard}
          onCurrentRoomDeleted={() => handleLeaveLiveRoom()}
        />
        {trophyCelebration && (
          <TrophyCelebrationOverlay
            key={trophyCelebration.key}
            studentName={trophyCelebration.studentName}
            teacherName={trophyCelebration.teacherName}
            delta={trophyCelebration.delta}
            totalCount={trophyCelebration.totalCount}
            comboCount={trophyCelebration.comboCount}
            effectsEnabled={settings.gamificationEffects}
            onDismiss={() => setTrophyCelebration(null)}
          />
        )}

      <ToastViewport />
      </>
    );
  }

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

          {audio && (
            <div className="header-audio-slot">
              <AudioPlayerBar
                audio={audio}
                syncEnabled={Boolean(liveSession && liveControls.syncAudio)}
                isTeacherHost={!liveSession || liveSession.role === 'teacher'}
                remotePlayback={liveRoom?.audioPlayback ?? null}
                serverClockOffsetMs={serverClockOffsetMs}
                onBroadcastAudioSync={sendAudioSync}
                onAudioBlockedChange={
                  liveSession?.role === 'student'
                    ? (blocked) => sendStudentStatus({ audioBlocked: blocked })
                    : undefined
                }
                bookmarks={activeAudioBookmarks}
                canEditBookmarks={!liveSession || liveSession.role === 'teacher'}
                onChangeBookmarks={handleUpdateAudioBookmarks}
              />
            </div>
          )}

          <div className="header-actions">
            {(!liveSession || liveSession.role === 'teacher') && (
              <button
                type="button"
                className={`teacher-toggle-btn account-nav-btn ${
                  teacherAccount ? 'is-signed-in' : ''
                }`}
                data-testid="btn-open-teacher-auth"
                onClick={() => {
                  setTeacherAuthInitialMode('login');
                  setShowTeacherAuthModal(true);
                }}
                title={
                  teacherAccount
                    ? `Tài khoản Giáo viên: ${teacherAccount.displayName} (@${teacherAccount.username})`
                    : 'Đăng nhập hoặc đăng ký tài khoản Giáo viên'
                }
              >
                <UserCheck size={16} />
                <span>
                  {teacherAccount ? `@${teacherAccount.username}` : 'Tài khoản GV'}
                </span>
                {teacherAccount && teacherAccount.status !== 'active' && (
                  <span
                    className={`account-nav-dot is-${teacherAccount.status}`}
                  />
                )}
              </button>
            )}

            {(!liveSession || liveSession.role === 'teacher') && (
              <button
                type="button"
                className={`teacher-toggle-btn dashboard-nav-btn ${
                  isDashboardView ? 'is-open' : ''
                }`}
                data-testid="btn-open-dashboard"
                onClick={() => {
                  if (isDashboardView) {
                    handleCloseDashboard();
                  } else {
                    handleOpenDashboard();
                  }
                }}
                title="Mở trang Dashboard quản lý và theo dõi các lớp học Live"
              >
                <LayoutDashboard size={17} />
                <span>Dashboard</span>
              </button>
            )}

            {!liveSession && (
              <button
                type="button"
                className="live-launch-btn"
                data-testid="btn-open-live-modal"
                onClick={() => {
                  justEnteredRoomFromModalRef.current = false;
                  setLiveModalError(null);
                  setLiveModalTab(pages.length > 0 ? 'create' : 'join');
                  setShowLiveModal(true);
                }}
                title="Tạo phòng học Live hoặc nhập mã lớp để học cùng giáo viên"
              >
                <Radio size={16} />
                <span>Lớp học Live</span>
              </button>
            )}

            {!isDashboardView && pages.length > 0 && (
              <>
                <button
                  type="button"
                  className="student-fs-trigger-btn"
                  data-testid="btn-student-fullscreen"
                  onClick={handleEnterStudentFullscreen}
                  title="Mở chế độ Full màn hình chỉ có công cụ của học sinh"
                >
                  <Maximize size={15} />
                  <span>Full</span>
                </button>

                {(!liveSession || liveSession.role === 'teacher') && (
                  <button
                    type="button"
                    className={`teacher-toggle-btn ${
                      isTeacherDrawerOpen ? 'is-open' : ''
                    }`}
                    data-testid="teacher-drawer-toggle"
                    onClick={() => setIsTeacherDrawerOpen((prev) => !prev)}
                    title="Mở/đóng mục tải đề PDF, Ảnh, Bài đọc & File nghe"
                  >
                    <Settings2 size={16} />
                    <span>Đề &amp; Audio</span>
                    {isTeacherDrawerOpen ? (
                      <ChevronUp size={15} />
                    ) : (
                      <ChevronDown size={15} />
                    )}
                  </button>
                )}
              </>
            )}

            {(!liveSession || liveSession.role === 'teacher') && !isDashboardView && (
              <button
                type="button"
                className={`teacher-toggle-btn is-icon-only ${
                  activeTimerState.visible ? 'is-open' : ''
                }`}
                data-testid="btn-toggle-timer"
                onClick={handleToggleTimerWidget}
                title="Đồng hồ đếm ngược / đếm xuôi"
                aria-label="Đồng hồ"
              >
                <Timer size={17} />
              </button>
            )}

            <button
              type="button"
              className="teacher-toggle-btn is-icon-only settings-trigger-btn"
              data-testid="btn-settings"
              onClick={() => setShowSettingsModal(true)}
              title="Cài đặt hiển thị & phím tắt"
              aria-label="Settings"
            >
              <SlidersHorizontal size={17} />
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
              <AudioPlayerBar
                audio={audio}
                syncEnabled={Boolean(liveSession && liveControls.syncAudio)}
                isTeacherHost={!liveSession || liveSession.role === 'teacher'}
                remotePlayback={liveRoom?.audioPlayback ?? null}
                serverClockOffsetMs={serverClockOffsetMs}
                onBroadcastAudioSync={sendAudioSync}
                onAudioBlockedChange={
                  liveSession?.role === 'student'
                    ? (blocked) => sendStudentStatus({ audioBlocked: blocked })
                    : undefined
                }
                bookmarks={activeAudioBookmarks}
                canEditBookmarks={!liveSession || liveSession.role === 'teacher'}
                onChangeBookmarks={handleUpdateAudioBookmarks}
              />
            </div>
          </div>
        )
      )}

      {/* Live Classroom Bar (always visible for Teacher even in Fullscreen, hidden while viewing Dashboard) */}
      {!isDashboardView &&
        liveSession &&
        (!isStudentFullscreen || liveSession.role === 'teacher') && (
        <LiveClassroomBar
          roomCode={liveSession.code}
          roomTitle={liveRoom?.title || 'Lớp học Klaswell'}
          role={liveSession.role}
          selfParticipantId={liveSession.participantId}
          selfName={liveSession.name}
          connectionStatus={liveConnectionStatus}
          participants={liveParticipants}
          controls={liveControls}
          activeBoardKey={activeBoardKey}
          isLaserMode={isLaserMode}
          hasLocalUnsyncedAssets={hasLocalUnsyncedAssets}
          isSyncingAssets={isSyncingAssets}
          hasAudio={Boolean(audio)}
          onSelectBoardKey={(nextKey) => {
            const wasInspectingPrivately =
              teacherViewedBoardKey !== 'teacher' &&
              teacherViewedBoardKey !== 'shared' &&
              liveControls.spotlightBoardKey !== teacherViewedBoardKey;
            const goingToClassBoard =
              nextKey === 'teacher' || nextKey === 'shared';
            if (
              settings.silentStudentInspection &&
              wasInspectingPrivately &&
              goingToClassBoard &&
              pages.length > 0
            ) {
              setLeftPageIndex(
                Math.max(0, Math.min(pages.length - 1, liveControls.activeLeftIndex))
              );
              setRightPageIndex(
                Math.max(0, Math.min(pages.length - 1, liveControls.activeRightIndex))
              );
              setIsSplitView(liveControls.isSplitView && pages.length > 1);
            }
            setTeacherViewedBoardKey(nextKey);
          }}
          onToggleCollaborationMode={() => {
            const nextMode: CollaborationMode =
              liveControls.collaborationMode === 'shared'
                ? 'individual'
                : 'shared';
            setTeacherViewedBoardKey(
              nextMode === 'shared' ? 'shared' : 'teacher'
            );
            sendTeacherControls({
              collaborationMode: nextMode,
              spotlightBoardKey: null,
            });
          }}
          onToggleLockDrawing={() =>
            sendTeacherControls({ drawingLocked: !liveControls.drawingLocked })
          }
          onToggleStudentDrawingLock={
            liveSession.role === 'teacher'
              ? (studentId, locked) => {
                  const nextMap = applyBatchDrawingLock(
                    liveControls.drawingLockedByStudent,
                    [studentId],
                    locked
                  );
                  sendTeacherControls({ drawingLockedByStudent: nextMap });
                }
              : undefined
          }
          onSetPageNavMode={(mode) =>
            sendTeacherControls(getControlsPatchForPageNavMode(mode))
          }
          onToggleSyncAudio={() =>
            sendTeacherControls({ syncAudio: !liveControls.syncAudio })
          }
          onToggleSpotlight={(boardKey) => {
            if (boardKey) {
              setTeacherViewedBoardKey(boardKey);
            }
            sendTeacherControls({ spotlightBoardKey: boardKey });
          }}
          onToggleLaserMode={() => {
            setIsLaserMode((prev) => {
              const next = !prev;
              if (!next) {
                setTeacherLocalLaser({ active: false, pageId: null, x: 0, y: 0 });
                sendLaserPointer({ active: false, pageId: null, x: 0, y: 0 });
              }
              return next;
            });
          }}
          onToggleTimerWidget={
            liveSession.role === 'teacher'
              ? handleToggleTimerWidget
              : undefined
          }
          onPushAssetsToRoom={() => void handlePushAssetsToRoom()}
          onRequestSync={() => {
            if (liveConnectionStatus !== 'connected') return;
            setIsSyncingRoomState(true);
            requestSync();
            window.setTimeout(() => setIsSyncingRoomState(false), 1800);
          }}
          isSyncingState={isSyncingRoomState}
          onRequestRemoveStudent={
            liveSession.role === 'teacher'
              ? (student) => setStudentPendingRemove(student)
              : undefined
          }
          onToggleRaiseHand={
            liveSession.role === 'student'
              ? (raised) => sendStudentStatus({ handRaised: raised })
              : undefined
          }
          onLowerStudentHands={
            liveSession.role === 'teacher'
              ? (studentIds) => lowerStudentHands(studentIds)
              : undefined
          }
          onAwardTrophy={
            liveSession.role === 'teacher'
              ? (studentIds, delta = 1) => awardTrophies(studentIds, delta)
              : undefined
          }
          onTriggerDiceRoll={
            liveSession.role === 'teacher' ? handleTriggerDiceRoll : undefined
          }
          onTriggerLuckyWheel={
            liveSession.role === 'teacher' ? handleTriggerLuckyWheel : undefined
          }
          onTriggerClassPodium={
            liveSession.role === 'teacher' ? handleTriggerClassPodium : undefined
          }
          onSubmitWork={(submitted) => sendStudentStatus({ submitted })}
          onLeaveRoom={handleLeaveLiveRoom}
          onCloseAndDeleteRoom={
            liveSession.role === 'teacher'
              ? () => setShowCloseRoomModal(true)
              : undefined
          }
          isClosingRoom={isClosingLiveRoom}
          isStudentFullscreen={isStudentFullscreen}
          totalPagesCount={pages.length}
          visiblePagesCount={studentAllowedPagesCount}
          onOpenPageScopeModal={
            liveSession.role === 'teacher'
              ? () => setShowPageScopeModal(true)
              : undefined
          }
          onOpenToolScopeModal={
            liveSession.role === 'teacher'
              ? (targetId = 'class') => {
                  setToolScopeInitialTargetId(targetId);
                  setShowToolScopeModal(true);
                }
              : undefined
          }
          onOpenStudentManager={
            liveSession.role === 'teacher'
              ? () => setShowStudentManagerModal(true)
              : undefined
          }
          onOpenClassOverview={
            liveSession.role === 'teacher'
              ? () => setShowClassOverviewModal(true)
              : undefined
          }
          onOpenPeerViewModal={
            liveSession.role === 'teacher'
              ? () => setShowPeerViewModal(true)
              : undefined
          }
          onOpenPeerGradingModal={
            liveSession.role === 'teacher'
              ? () => setShowPeerGradingModal(true)
              : undefined
          }
          studentViewedBoardKey={studentViewedBoardKey}
          studentCompareWithPeer={studentCompareWithPeer}
          onSelectStudentViewedBoardKey={(nextBoardKey) => {
            setStudentViewedBoardKey(nextBoardKey);
            if (nextBoardKey === 'self') {
              setStudentCompareWithPeer(false);
            }
          }}
          onToggleStudentCompareWithPeer={() => {
            setStudentCompareWithPeer((prev) => !prev);
            setFocusedSlot('left');
          }}
        />
      )}

      {/* Main Content */}
      {isDashboardView ? (
        <ClassroomDashboard
          currentRoomCode={liveSession?.code ?? null}
          currentRole={liveSession?.role ?? null}
          teacherAccount={teacherAccount}
          onOpenAuthModal={(mode = 'login') => {
            setTeacherAuthInitialMode(mode);
            setShowTeacherAuthModal(true);
          }}
          onOpenAdminPortal={handleOpenAdminPortal}
          onBackToWorkspace={handleCloseDashboard}
          onOpenCreateRoom={() => {
            justEnteredRoomFromModalRef.current = false;
            if (liveSession) {
              handleLeaveLiveRoom();
            }
            setLiveModalError(null);
            setLiveModalTab('create');
            setShowLiveModal(true);
          }}
          onEnterRoomAsTeacher={handleEnterRoomFromDashboard}
          onCurrentRoomDeleted={() => {
            handleLeaveLiveRoom();
          }}
        />
      ) : liveSession?.role === 'student' &&
        pages.length > 0 &&
        visiblePages.length === 0 ? (
        <main className="onboarding-main">
          <div
            className="student-no-allowed-pages-card"
            data-testid="student-no-allowed-pages"
            role="status"
          >
            <Lock size={28} />
            <h2>Giáo viên hiện đang tạm ẩn tất cả các trang</h2>
            <p>
              Vui lòng chờ giáo viên mở quyền truy cập trang bài tập phù hợp cho
              bạn.
            </p>
          </div>
        </main>
      ) : pages.length === 0 || !focusedPage ? (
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
            onOpenCreateReadingText={() => {
              setEditingReadingPage(null);
              setShowReadingCreatorModal(true);
            }}
            onOpenLessonLibrary={() => setShowLessonLibraryModal(true)}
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
                onOpenCreateReadingText={() => {
                  setEditingReadingPage(null);
                  setShowReadingCreatorModal(true);
                }}
                onOpenLessonLibrary={() => setShowLessonLibraryModal(true)}
                onEnterStudentFullscreen={handleEnterStudentFullscreen}
                onClosePanel={() => setIsTeacherDrawerOpen(false)}
                variant="drawer"
              />
            </div>
          )}

          <PageNavigationBar
            pages={visiblePages}
            activePageIndex={isSplitView ? safeLeftIndex : focusedPageIndex}
            focusedPageIndex={focusedPageIndex}
            companionPageIndex={safeRightIndex}
            isSplitView={isSplitView}
            isTeacherModeOpen={isTeacherDrawerOpen}
            isStudentFullscreen={isStudentFullscreen}
            isPageLocked={isStudentPageLocked}
            isSplitViewLocked={isStudentSplitLocked}
            pageLockedLabel={
              studentPageNavMode === 'follow'
                ? 'Theo trang GV'
                : 'Đã khóa tại chỗ'
            }
            pageHasWork={pageHasWork}
            onSelectActivePage={handleSelectActivePage}
            onSelectCompanionPage={handleSelectCompanionPage}
            onSwapSplitPages={handleSwapSplitPages}
            onToggleSplitView={handleToggleSplitView}
            onChangePageEngine={handleChangePageEngine}
            onApplyEngineToAllPages={handleApplyEngineToAllPages}
            onRemovePage={handleRemovePage}
            studentActivePage={studentActivePageInfo}
            teacherViewingMyBoard={teacherViewingMyBoardInfo}
            otherViewers={extraBoardViewers}
            isSilentInspection={Boolean(
              liveSession?.role === 'teacher' &&
                settings.silentStudentInspection &&
                activeBoardKey !== 'teacher' &&
                activeBoardKey !== 'shared' &&
                liveControls.spotlightBoardKey !== activeBoardKey
            )}
            onJumpToGlobalPageIndex={(globalIdx) => {
              const visIdx = mapGlobalPageIndexToVisibleIndex(
                pages,
                visiblePages,
                globalIdx
              );
              if (visIdx >= 0) {
                handleSelectActivePage(visIdx);
              }
            }}
          />

          {!hideStudentToolbars ? (
            <StudentToolbar
              activeTool={effectiveTool}
              onSelectTool={handleSelectTool}
              enginePreset={focusedPage.enginePreset}
              showAllToolsOverride={showAllToolsOverride}
              onToggleAllToolsOverride={() =>
                setShowAllToolsOverride((prev) => !prev)
              }
              selectedColour={activePaletteColour}
              onSelectColour={handleSelectColour}
              recentCustomColours={recentCustomColours}
              onCommitCustomColour={handleCommitCustomColour}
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
              canZoomIn={activeZoomFactor < MAX_ZOOM}
              canZoomOut={activeZoomFactor > MIN_ZOOM}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onFitScreen={handleFitScreen}
              totalPages={visiblePages.length}
              onDownloadPng={handleDownloadCurrentPng}
              onDownloadPdf={handleDownloadAllPdf}
              isExporting={isExporting}
              singleLineRibbon={settings.singleLineRibbon}
              verticalPalette={settings.verticalPalette}
              compactPalette={settings.compactPalette}
              collapsiblePalette={settings.collapsiblePalette}
              onToggleCollapsiblePalette={() =>
                setSettings((prev) => ({
                  ...prev,
                  collapsiblePalette: !prev.collapsiblePalette,
                }))
              }
              isStudentFullscreen={isStudentFullscreen}
              onExitStudentFullscreen={handleExitStudentFullscreen}
              allowedToolsOverride={toolScopeResolution.effectiveTools}
              hideHistoryActions={toolbarActionScope.hideHistoryActions}
              hideClearAll={toolbarActionScope.hideClearAll}
            />
          ) : (
            <div
              className="student-focus-lock-bar"
              data-testid="student-focus-lock-bar"
              role="status"
            >
              <div className="student-focus-lock-msg">
                {liveControls.spotlightBoardKey &&
                liveControls.spotlightBoardKey !== liveSession?.participantId ? (
                  <>
                    <Eye size={16} />
                    <span>
                      Đang xem bài làm của bạn:{' '}
                      <strong>{spotlightStudentName}</strong>
                    </span>
                  </>
                ) : isIndividuallyDrawingLocked && !liveControls.drawingLocked ? (
                  <>
                    <Lock size={16} />
                    <span>
                      Giáo viên đang tạm khóa quyền vẽ của bạn
                    </span>
                  </>
                ) : (
                  <>
                    <Lock size={16} />
                    <span>
                      Giáo viên đang tạm khóa bảng — Hãy tập trung theo dõi bài
                      giảng
                    </span>
                  </>
                )}
              </div>

              <div className="student-focus-lock-actions">
                {isStudentFullscreen && (
                  <button
                    type="button"
                    className="live-chip-btn"
                    onClick={handleExitStudentFullscreen}
                  >
                    <Minimize2 size={14} />
                    <span>Thoát Full</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {liveSession?.role === 'student' &&
            liveControls.spotlightBoardKey === liveSession.participantId && (
              <div
                className="student-self-spotlight-strip"
                data-testid="student-self-spotlight-strip"
              >
                <Eye size={15} />
                <span>
                  Bài làm của bạn (<strong>{liveSession.name}</strong>) đang được
                  giáo viên chiếu cho cả lớp xem
                </span>
              </div>
            )}

          {liveSession?.role === 'student' &&
            !liveControls.spotlightBoardKey &&
            activePeerBannerLabel && (
              <div
                className={`student-peer-banner ${
                  liveControls.peerGradingEnabled ? 'is-grading' : ''
                }`}
                data-testid="student-peer-banner"
                role="status"
              >
                <div className="student-peer-banner-msg">
                  {liveControls.peerGradingEnabled ? (
                    <UserCheck size={15} />
                  ) : (
                    <Eye size={15} />
                  )}
                  <span>
                    {liveControls.peerGradingEnabled ? (
                      <>
                        Bạn đang chấm chéo bài của:{' '}
                        <strong>{activePeerBannerLabel}</strong> (đã ẩn nút Xóa
                        hết)
                      </>
                    ) : isComparePeerActive ? (
                      <>
                        Đang so sánh 2 cột: <strong>Bài của tôi</strong> (trái)
                        ↔ <strong>{activePeerBannerLabel}</strong> (phải)
                      </>
                    ) : peerAccess.notesOnlyMode ? (
                      <>
                        Đang xem bài của <strong>{activePeerBannerLabel}</strong>{' '}
                        — Chỉ được gắn <strong>Ghim Note</strong> góp ý (bảo vệ
                        bài gốc)
                      </>
                    ) : (
                      <>
                        Đang xem bài của <strong>{activePeerBannerLabel}</strong>{' '}
                        (chỉ xem)
                      </>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  className="live-chip-btn"
                  data-testid="btn-peer-banner-back-self"
                  onClick={() => {
                    setStudentCompareWithPeer(false);
                    setStudentViewedBoardKey('self');
                  }}
                >
                  Về bài của tôi
                </button>
              </div>
            )}

          <div className="workspace-body-row">
            {settings.verticalPalette && !hideStudentToolbars && (
              <VerticalToolSidebar
                activeTool={effectiveTool}
                selectedColour={activePaletteColour}
                onSelectColour={handleSelectColour}
                recentCustomColours={recentCustomColours}
                onCommitCustomColour={handleCommitCustomColour}
                logicalBrushSize={logicalBrushSize}
                onChangeBrushSize={setLogicalBrushSize}
                logicalLineWidth={logicalLineWidth}
                onChangeLineWidth={setLogicalLineWidth}
                logicalStampSize={logicalStampSize}
                onChangeStampSize={setLogicalStampSize}
                logicalTextSize={logicalTextSize}
                onChangeTextSize={handleChangeTextSize}
                compactPalette={settings.compactPalette}
                collapsiblePalette={settings.collapsiblePalette}
                onToggleCollapsiblePalette={() =>
                  setSettings((prev) => ({
                    ...prev,
                    collapsiblePalette: !prev.collapsiblePalette,
                  }))
                }
              />
            )}

            <div className="stages-area-wrap">
              <div
                ref={stagesContainerRef}
                className={`stages-split-container ${
                  isSplitActive ? 'is-split' : 'is-single'
                }`}
                data-testid="stages-container"
              >
                {leftPage && (
                  <div
                    className="split-pane-slot"
                    data-testid="split-pane-left"
                    style={
                      isComparePeerActive ||
                      (isSplitView && visiblePages.length > 1 && rightPage)
                        ? {
                            width: `calc(${splitRatioPercent}% - 4px)`,
                            flex: '0 0 auto',
                          }
                        : { flex: '1 1 auto', width: '100%' }
                    }
                  >
                    {renderStagePane(
                      leftPage,
                      'left',
                      isComparePeerActive
                        ? `Bài của tôi (Page ${safeLeftIndex + 1})`
                        : isSplitView && visiblePages.length > 1
                          ? `Page ${safeLeftIndex + 1}`
                          : undefined
                    )}
                    {isSplitActive && (isComparePeerActive || rightPage) && (
                      <div
                        className={`floating-zoom-pill is-pane-pill ${
                          focusedSlot === 'left' ? 'is-focused-pill' : ''
                        }`}
                        data-testid="pane-zoom-left"
                      >
                        <button
                          type="button"
                          className="floating-zoom-btn"
                          data-testid="btn-pane-zoom-out-left"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedSlot('left');
                            stepSlotZoom('left', -1);
                          }}
                          disabled={leftZoomFactor <= MIN_ZOOM}
                          title="Thu nhỏ cột Trái"
                          aria-label="Zoom out left column"
                        >
                          <ZoomOut size={14} />
                        </button>
                        <span
                          className="floating-zoom-value"
                          data-testid="pane-zoom-value-left"
                        >
                          {Math.round(leftZoomFactor * 100)}%
                        </span>
                        <button
                          type="button"
                          className="floating-zoom-btn"
                          data-testid="btn-pane-zoom-in-left"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedSlot('left');
                            stepSlotZoom('left', 1);
                          }}
                          disabled={leftZoomFactor >= MAX_ZOOM}
                          title="Phóng to cột Trái"
                          aria-label="Zoom in left column"
                        >
                          <ZoomIn size={14} />
                        </button>
                        {leftZoomFactor !== 1 && (
                          <button
                            type="button"
                            className="floating-zoom-fit"
                            data-testid="btn-pane-zoom-fit-left"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFocusedSlot('left');
                              resetSlotZoom('left');
                            }}
                            title="Đưa cột Trái về 100%"
                          >
                            Fit
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {((isComparePeerActive && leftPage) ||
                  (isSplitView && visiblePages.length > 1 && rightPage)) && (
                  <>
                    <div
                      className="split-resize-divider"
                      data-testid="split-resize-divider"
                      role="separator"
                      aria-orientation="vertical"
                      aria-label="Kéo để chỉnh độ rộng hai cột (nháy đúp để chia đều 50/50)"
                      title="Kéo sang trái/phải để chỉnh độ rộng 2 cột (Nháy đúp để về 50/50)"
                      onPointerDown={handleStartSplitResize}
                      onDoubleClick={() => setSplitRatioPercent(50)}
                    >
                      <span className="split-resize-grip" />
                    </div>
                    <div
                      className="split-pane-slot"
                      data-testid="split-pane-right"
                      style={{
                        width: `calc(${100 - splitRatioPercent}% - 4px)`,
                        flex: '0 0 auto',
                      }}
                    >
                      {isComparePeerActive && leftPage
                        ? (() => {
                            void peerBoardsRevision;
                            const peerSnap = normalizeWorkSnapshot(
                              getCachedBoard(studentViewedBoardKey)[leftPage.id]
                            );
                            return renderStagePane(
                              leftPage,
                              'right',
                              `Bài của ${activePeerBannerLabel || 'Bạn'} (Page ${safeLeftIndex + 1})`,
                              {
                                boardKey: studentViewedBoardKey,
                                snapshot: peerSnap,
                              }
                            );
                          })()
                        : rightPage
                          ? renderStagePane(
                              rightPage,
                              'right',
                              `Page ${safeRightIndex + 1}`
                            )
                          : null}
                      <div
                        className={`floating-zoom-pill is-pane-pill ${
                          focusedSlot === 'right' ? 'is-focused-pill' : ''
                        }`}
                        data-testid="pane-zoom-right"
                      >
                        <button
                          type="button"
                          className="floating-zoom-btn"
                          data-testid="btn-pane-zoom-out-right"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedSlot('right');
                            stepSlotZoom('right', -1);
                          }}
                          disabled={rightZoomFactor <= MIN_ZOOM}
                          title="Thu nhỏ cột Phải"
                          aria-label="Zoom out right column"
                        >
                          <ZoomOut size={14} />
                        </button>
                        <span
                          className="floating-zoom-value"
                          data-testid="pane-zoom-value-right"
                        >
                          {Math.round(rightZoomFactor * 100)}%
                        </span>
                        <button
                          type="button"
                          className="floating-zoom-btn"
                          data-testid="btn-pane-zoom-in-right"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedSlot('right');
                            stepSlotZoom('right', 1);
                          }}
                          disabled={rightZoomFactor >= MAX_ZOOM}
                          title="Phóng to cột Phải"
                          aria-label="Zoom in right column"
                        >
                          <ZoomIn size={14} />
                        </button>
                        {rightZoomFactor !== 1 && (
                          <button
                            type="button"
                            className="floating-zoom-fit"
                            data-testid="btn-pane-zoom-fit-right"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFocusedSlot('right');
                              resetSlotZoom('right');
                            }}
                            title="Đưa cột Phải về 100%"
                          >
                            Fit
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {!isSplitActive && (leftZoomFactor !== 1 || hideStudentToolbars) && (
                <div
                  className="floating-zoom-pill"
                  data-testid="floating-zoom-pill"
                >
                  <button
                    type="button"
                    className="floating-zoom-btn"
                    onClick={handleZoomOut}
                    disabled={activeZoomFactor <= MIN_ZOOM}
                    title="Zoom out"
                    aria-label="Zoom out"
                  >
                    <ZoomOut size={15} />
                  </button>
                  <span className="floating-zoom-value">{zoomPercent}%</span>
                  <button
                    type="button"
                    className="floating-zoom-btn"
                    onClick={handleZoomIn}
                    disabled={activeZoomFactor >= MAX_ZOOM}
                    title="Zoom in"
                    aria-label="Zoom in"
                  >
                    <ZoomIn size={15} />
                  </button>
                  {activeZoomFactor !== 1 && (
                    <button
                      type="button"
                      className="floating-zoom-fit"
                      onClick={handleFitScreen}
                      title="Fit to screen"
                    >
                      Fit
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      {/* Student Allowed Pages Scope Modal */}
      <PageScopeModal
        isOpen={showPageScopeModal}
        pages={pages}
        allowedPageIds={liveControls.allowedPageIds}
        currentPageId={focusedPage?.id ?? null}
        companionPageId={rightPage?.id ?? null}
        isSplitView={isSplitActive}
        onSaveAllowedPages={(nextAllowedIds) =>
          sendTeacherControls({ allowedPageIds: nextAllowedIds })
        }
        onClose={() => setShowPageScopeModal(false)}
      />

      {/* Student Tool Permissions Modal (Class-wide & Per-student) */}
      <ToolScopeModal
        isOpen={showToolScopeModal}
        initialTargetId={toolScopeInitialTargetId}
        students={studentParticipantsOnly}
        allowedTools={liveControls.allowedTools}
        allowedToolsByStudent={liveControls.allowedToolsByStudent}
        allowHistoryOnRestrictedTools={Boolean(
          liveControls.allowHistoryOnRestrictedTools
        )}
        allowClearOnRestrictedTools={Boolean(
          liveControls.allowClearOnRestrictedTools
        )}
        drawingLockedByStudent={liveControls.drawingLockedByStudent}
        onSaveToolScope={(patch) => sendTeacherControls(patch)}
        onClose={() => setShowToolScopeModal(false)}
      />

      {/* Batch Student Manager Modal */}
      <StudentManagerModal
        isOpen={showStudentManagerModal}
        students={studentParticipantsOnly}
        activeBoardKey={teacherViewedBoardKey}
        spotlightBoardKey={liveControls.spotlightBoardKey}
        drawingLockedByStudent={liveControls.drawingLockedByStudent}
        allowedToolsByStudent={liveControls.allowedToolsByStudent}
        onSelectStudentBoard={(studentId) => setTeacherViewedBoardKey(studentId)}
        onBatchLockStudents={(studentIds, locked) => {
          const nextMap = applyBatchDrawingLock(
            liveControls.drawingLockedByStudent,
            studentIds,
            locked
          );
          sendTeacherControls({ drawingLockedByStudent: nextMap });
          pushToast({
            message: locked
              ? `Đã khóa vẽ cho ${studentIds.length} học sinh.`
              : `Đã mở khóa vẽ cho ${studentIds.length} học sinh.`,
            variant: 'success',
          });
        }}
        onBatchSetAllowedTools={(studentIds, toolsOrReset) => {
          const nextMap = applyBatchAllowedTools(
            liveControls.allowedToolsByStudent,
            studentIds,
            toolsOrReset
          );
          sendTeacherControls({ allowedToolsByStudent: nextMap });
          pushToast({
            message:
              toolsOrReset === null
                ? `Đã đưa ${studentIds.length} học sinh về công cụ mặc định của lớp.`
                : `Đã cập nhật bộ công cụ riêng cho ${studentIds.length} học sinh.`,
            variant: 'success',
          });
        }}
        onBatchRemoveStudents={(studentIds) => {
          removeStudents(studentIds);
          if (studentIds.includes(teacherViewedBoardKey)) {
            setTeacherViewedBoardKey(
              liveControls.collaborationMode === 'shared' ? 'shared' : 'teacher'
            );
          }
          pushToast({
            message: `Đã xóa ${studentIds.length} học sinh khỏi lớp.`,
            variant: 'success',
          });
        }}
        onBatchAwardTrophies={(studentIds, delta = 1) =>
          awardTrophies(studentIds, delta)
        }
        onBatchLowerHands={(studentIds) => {
          lowerStudentHands(studentIds);
          pushToast({
            message: `Đã hạ tay cho ${studentIds.length} học sinh.`,
            variant: 'info',
          });
        }}
        onClose={() => setShowStudentManagerModal(false)}
      />

      {/* Class Progress Matrix & Live Parallel Grid Modal */}
      <ClassOverviewModal
        isOpen={showClassOverviewModal}
        pages={pages}
        students={studentParticipantsOnly}
        collaborationMode={liveControls.collaborationMode}
        activeBoardKey={teacherViewedBoardKey}
        teacherPageIndex={focusedGlobalPageIndex}
        drawingLockedByStudent={liveControls.drawingLockedByStudent}
        getCachedBoard={getCachedBoard}
        subscribeBoards={subscribeBoards}
        onJumpToStudentPage={(studentId, pageIndex) => {
          setTeacherViewedBoardKey(studentId);
          if (pages.length > 0) {
            const clamped = Math.max(0, Math.min(pages.length - 1, pageIndex));
            setLeftPageIndex(clamped);
            setFocusedSlot('left');
          }
        }}
        onAwardTrophy={(studentIds, delta = 1) =>
          awardTrophies(studentIds, delta)
        }
        onToggleStudentLock={(studentId, locked) => {
          const nextMap = applyBatchDrawingLock(
            liveControls.drawingLockedByStudent,
            [studentId],
            locked
          );
          sendTeacherControls({ drawingLockedByStudent: nextMap });
        }}
        onClose={() => setShowClassOverviewModal(false)}
      />

      {/* Lesson Package (.klaswell) & Local Browser Library Modal */}
      <LessonLibraryModal
        isOpen={showLessonLibraryModal}
        hasCurrentPages={pages.length > 0}
        defaultTitle={
          liveRoom?.title ||
          (pages[0]?.name
            ? pages[0].name
                .replace(/\s*-\s*Trang\s*\d+$/i, '')
                .replace(/\.[^.]+$/, '')
            : 'Bài giảng Klaswell')
        }
        pagesCount={pages.length}
        hasAudio={Boolean(audio)}
        bookmarksCount={activeAudioBookmarks.length}
        onSaveToLibrary={handleSaveLessonToLibrary}
        onExportFile={handleExportLessonFile}
        onImportFile={handleImportLessonFile}
        onLoadSavedLesson={handleLoadSavedLessonFromLibrary}
        onExportSavedLesson={handleExportSavedLessonFromLibrary}
        onClose={() => setShowLessonLibraryModal(false)}
      />

      {/* Peer View & Comparison Settings Modal */}
      <PeerViewModal
        isOpen={showPeerViewModal}
        peerViewEnabled={Boolean(liveControls.peerViewEnabled)}
        peerViewAllowNotes={Boolean(liveControls.peerViewAllowNotes)}
        studentsCount={studentParticipantsOnly.length}
        onSavePeerView={({ peerViewEnabled, peerViewAllowNotes }) => {
          sendTeacherControls({
            peerViewEnabled,
            peerViewAllowNotes,
            ...(peerViewEnabled ? { peerGradingEnabled: false } : {}),
          });
        }}
        onClose={() => setShowPeerViewModal(false)}
      />

      {/* 1-1 Peer Grading Assignment Modal */}
      <PeerGradingModal
        isOpen={showPeerGradingModal}
        students={studentParticipantsOnly}
        peerGradingEnabled={Boolean(liveControls.peerGradingEnabled)}
        peerGradingAnonymous={Boolean(liveControls.peerGradingAnonymous)}
        peerGradingAssignments={liveControls.peerGradingAssignments ?? {}}
        onSavePeerGrading={({
          peerGradingEnabled,
          peerGradingAnonymous,
          peerGradingAssignments,
        }) => {
          sendTeacherControls({
            peerGradingEnabled,
            peerGradingAnonymous,
            peerGradingAssignments,
            ...(peerGradingEnabled ? { peerViewEnabled: false } : {}),
          });
        }}
        onClose={() => setShowPeerGradingModal(false)}
      />

      {/* Live Classroom Setup / Join Modal */}
      <LiveClassroomModal
        isOpen={showLiveModal}
        initialTab={liveModalTab}
        initialJoinCode={initialJoinCode}
        hasLocalPages={pages.length > 0}
        hasLocalAudio={Boolean(audio)}
        isBusy={liveBusy}
        busyStatus={liveBusyStatus}
        errorMessage={liveModalError}
        teacherAccount={teacherAccount}
        onOpenAuthModal={(mode = 'login') => {
          setTeacherAuthInitialMode(mode);
          setShowTeacherAuthModal(true);
        }}
        onAccountUpdated={(updated) => setTeacherAccount(updated)}
        onCreateRoom={handleCreateLiveRoom}
        onJoinRoom={handleJoinLiveRoom}
        onClose={() => {
          setShowLiveModal(false);
          if (justEnteredRoomFromModalRef.current) {
            justEnteredRoomFromModalRef.current = false;
            navigateToRoute('workspace');
          }
        }}
      />

      {/* Teacher Account Auth & Profile Modal */}
      <TeacherAuthModal
        isOpen={showTeacherAuthModal}
        initialMode={teacherAuthInitialMode}
        account={teacherAccount}
        onAccountChanged={(nextAcc) => setTeacherAccount(nextAcc)}
        onClose={() => setShowTeacherAuthModal(false)}
      />

      {/* App Settings Modal */}
      <SettingsModal
        isOpen={showSettingsModal}
        settings={settings}
        onUpdateSettings={setSettings}
        onClose={() => setShowSettingsModal(false)}
      />

      {/* Interactive Reading & Questions Creator Modal */}
      <ReadingPageModal
        isOpen={showReadingCreatorModal}
        editingPage={editingReadingPage}
        hasExistingPages={pages.length > 0}
        onSavePages={handleSaveReadingPages}
        onClose={() => {
          setShowReadingCreatorModal(false);
          setEditingReadingPage(null);
        }}
      />

      {/* Clear Current Page Confirmation Modal */}
      <ConfirmModal
        isOpen={showClearModal}
        title={
          visiblePages.length > 1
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

      {/* Floating Classroom Timer Widget (Countdown & Stopwatch) */}
      {!isDashboardView && (
        <ClassroomTimerWidget
          timer={activeTimerState}
          canControl={canControlTimer}
          isLiveClassroom={Boolean(liveSession)}
          clockOffsetMs={effectiveClockOffsetMs}
          onUpdateTimer={handleUpdateTimer}
          onCountdownExpired={handleCountdownExpired}
        />
      )}

      {/* Close & Delete Live Classroom Confirmation Modal */}
      <ConfirmModal
        isOpen={showCloseRoomModal}
        title={`Đóng & xóa lớp học ${liveSession?.code ?? ''}?`}
        description="Toàn bộ học sinh sẽ bị ngắt kết nối và toàn bộ đề bài, audio, bài làm của lớp này trên máy chủ sẽ bị xóa vĩnh viễn."
        confirmLabel={isClosingLiveRoom ? 'Đang xóa...' : 'Đóng & xóa lớp'}
        cancelLabel="Hủy"
        onConfirm={() => {
          void handleConfirmDeleteLiveRoom();
        }}
        onCancel={() => {
          if (!isClosingLiveRoom) {
            setShowCloseRoomModal(false);
          }
        }}
      />

      {/* Remove Single Student From Classroom Confirmation Modal */}
      <ConfirmModal
        isOpen={studentPendingRemove !== null}
        title={`Xóa học sinh "${studentPendingRemove?.name ?? ''}" khỏi lớp?`}
        description="Học sinh này sẽ bị ngắt kết nối (nếu đang online) và toàn bộ bài làm của em trên lớp Live này sẽ bị xóa khỏi danh sách."
        confirmLabel="Xóa khỏi lớp"
        cancelLabel="Hủy"
        onConfirm={() => {
          if (studentPendingRemove) {
            const targetId = studentPendingRemove.id;
            const targetName = studentPendingRemove.name;
            removeStudent(targetId);
            if (teacherViewedBoardKey === targetId) {
              setTeacherViewedBoardKey(
                liveControls.collaborationMode === 'shared' ? 'shared' : 'teacher'
              );
            }
            setStudentPendingRemove(null);
            pushToast({
              message: `Đã xóa học sinh ${targetName} khỏi lớp.`,
              variant: 'success',
            });
          }
        }}
        onCancel={() => setStudentPendingRemove(null)}
      />

      {liveSession?.role === 'student' &&
        settings.gamificationEffects &&
        !isDashboardView &&
        !isAdminView && (() => {
          const selfStudent = liveParticipants.find(
            (p) => p.id === liveSession.participantId
          );
          return (
            <StudentMascotWidget
              trophiesCount={selfStudent?.trophiesCount ?? 0}
              isHandRaised={selfStudent?.handRaisedAt != null}
              isSubmitted={Boolean(selfStudent?.submittedAt)}
              celebrationKey={trophyCelebration?.key ?? null}
            />
          );
        })()}

      {activeGamificationEvent?.kind === 'dice_roll' && (
        <Dice3DModal
          event={activeGamificationEvent}
          isTeacher={liveSession?.role === 'teacher'}
          effectsEnabled={settings.gamificationEffects}
          onRollAgain={handleTriggerDiceRoll}
          onClose={handleCloseGamificationModal}
        />
      )}

      {activeGamificationEvent?.kind === 'wheel_spin' && (
        <LuckyWheelModal
          event={activeGamificationEvent}
          isTeacher={liveSession?.role === 'teacher'}
          effectsEnabled={settings.gamificationEffects}
          onSpinAgain={handleTriggerLuckyWheel}
          onAwardWinnerTrophy={(winnerId) => awardTrophies([winnerId], 1)}
          onClose={handleCloseGamificationModal}
        />
      )}

      {activeGamificationEvent?.kind === 'show_podium' && (
        <ClassPodiumModal
          participants={liveParticipants}
          effectsEnabled={settings.gamificationEffects}
          onClose={handleCloseGamificationModal}
        />
      )}

      {trophyCelebration && (
        <TrophyCelebrationOverlay
          key={trophyCelebration.key}
          studentName={trophyCelebration.studentName}
          teacherName={trophyCelebration.teacherName}
          delta={trophyCelebration.delta}
          totalCount={trophyCelebration.totalCount}
          comboCount={trophyCelebration.comboCount}
          effectsEnabled={settings.gamificationEffects}
          onDismiss={() => setTrophyCelebration(null)}
        />
      )}

      <ToastViewport />
    </div>
  );
};

export default App;
