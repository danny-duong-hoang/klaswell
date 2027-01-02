import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AudioPlaybackState,
  GamificationEvent,
  LaserPointerState,
  LiveRole,
  ParticipantInfo,
  RemoteCursorItem,
  RemotePageMeta,
  RoomControls,
  RoomSummary,
  TrophyAwardedEvent,
  ViewPresenceItem,
  WorkSnapshot,
} from '../types';
import { buildRoomWebSocketUrl } from '../utils/liveClient';
import { CURSOR_STALE_MS } from '../utils/presenceLogic';
import { DEFAULT_TIMER_STATE } from '../utils/timerLogic';

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface LiveSessionParams {
  code: string;
  role: LiveRole;
  participantId: string;
  name: string;
  teacherToken?: string | null;
}

interface UseClassroomCallbacks {
  onInitialRoomState: (payload: {
    room: RoomSummary;
    selfParticipantId: string;
    selfRole: LiveRole;
    boardsByKey: Record<string, Record<string, WorkSnapshot>>;
  }) => void;
  onRoomSynced?: (payload: {
    room: RoomSummary;
    selfParticipantId: string;
    selfRole: LiveRole;
    boardsByKey: Record<string, Record<string, WorkSnapshot>>;
  }) => void;
  onRemoteBoardUpdate: (payload: {
    boardKey: string;
    pageId: string;
    snapshot: WorkSnapshot;
    senderId: string;
  }) => void;
  onSpotlightBoardsLoaded?: (
    boardKey: string,
    pages: Record<string, WorkSnapshot>
  ) => void;
  onPeerBoardsLoaded?: (
    boards: Record<string, Record<string, WorkSnapshot>>
  ) => void;
  onAssetsUpdated: (room: RoomSummary) => void;
  onControlsUpdated: (
    controls: RoomControls,
    allowedPages?: RemotePageMeta[]
  ) => void;
  onAudioSync: (playback: AudioPlaybackState) => void;
  onTrophyAwarded?: (event: TrophyAwardedEvent) => void;
  onGamificationEvent?: (event: GamificationEvent) => void;
  onActionRejected?: (reason: string) => void;
  onRoomClosed?: (reason: string) => void;
  onRemovedFromRoom?: (reason: string) => void;
}

const DEFAULT_CONTROLS: RoomControls = {
  collaborationMode: 'individual',
  drawingLocked: false,
  drawingLockedByStudent: {},
  pageLock: true,
  followTeacher: true,
  syncAudio: true,
  activeLeftIndex: 0,
  activeRightIndex: 1,
  isSplitView: false,
  spotlightBoardKey: null,
  allowedPageIds: null,
  peerViewEnabled: false,
  peerViewAllowNotes: false,
  peerGradingEnabled: false,
  peerGradingAnonymous: false,
  peerGradingAssignments: {},
  allowedTools: null,
  allowedToolsByStudent: {},
  allowHistoryOnRestrictedTools: false,
  allowClearOnRestrictedTools: false,
  timer: DEFAULT_TIMER_STATE,
  audioBookmarks: [],
};

export function useClassroom(callbacks: UseClassroomCallbacks) {
  const [session, setSession] = useState<LiveSessionParams | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('disconnected');
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [participants, setParticipants] = useState<ParticipantInfo[]>([]);
  const [viewers, setViewers] = useState<ViewPresenceItem[]>([]);
  const [controls, setControls] = useState<RoomControls>(DEFAULT_CONTROLS);
  const [laserPointer, setLaserPointer] = useState<LaserPointerState>({
    active: false,
    pageId: null,
    x: 0,
    y: 0,
  });
  const [liveError, setLiveError] = useState<string | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState<number>(0);

  // Store latest callbacks in ref to avoid reconnecting WebSocket when callbacks change
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  // In-memory cache of all visible boards by boardKey -> pageId -> WorkSnapshot
  const boardsByKeyRef = useRef<Record<string, Record<string, WorkSnapshot>>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const laserHideTimerRef = useRef<number | null>(null);
  const cursorExpiryTimerRef = useRef<number | null>(null);
  const manualDisconnectRef = useRef<boolean>(false);
  const lastViewStateSentRef = useRef<string | null>(null);
  const lastStudentPageSentRef = useRef<number | null>(null);

  // External store for remote cursors so high-frequency pointer moves never re-render App or Canvas stages
  const cursorsMapRef = useRef<Record<string, RemoteCursorItem>>({});
  const cursorListenersRef = useRef<Set<() => void>>(new Set());
  const boardsVersionRef = useRef<number>(0);
  const boardListenersRef = useRef<Set<() => void>>(new Set());

  const notifyBoardListeners = useCallback(() => {
    boardsVersionRef.current += 1;
    boardListenersRef.current.forEach((cb) => cb());
  }, []);

  const subscribeBoards = useCallback((cb: () => void) => {
    boardListenersRef.current.add(cb);
    return () => {
      boardListenersRef.current.delete(cb);
    };
  }, []);

  const getBoardsRevision = useCallback(() => boardsVersionRef.current, []);

  const notifyCursorListeners = useCallback(() => {
    cursorListenersRef.current.forEach((cb) => cb());
  }, []);

  const subscribeCursors = useCallback((cb: () => void) => {
    cursorListenersRef.current.add(cb);
    return () => {
      cursorListenersRef.current.delete(cb);
    };
  }, []);

  const getCursorsSnapshot = useCallback(() => cursorsMapRef.current, []);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current !== null) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    if (laserHideTimerRef.current !== null) {
      window.clearTimeout(laserHideTimerRef.current);
      laserHideTimerRef.current = null;
    }
    if (cursorExpiryTimerRef.current !== null) {
      window.clearInterval(cursorExpiryTimerRef.current);
      cursorExpiryTimerRef.current = null;
    }
  }, []);

  const resetCursors = useCallback(() => {
    if (cursorExpiryTimerRef.current !== null) {
      window.clearInterval(cursorExpiryTimerRef.current);
      cursorExpiryTimerRef.current = null;
    }
    if (Object.keys(cursorsMapRef.current).length > 0) {
      cursorsMapRef.current = {};
      notifyCursorListeners();
    }
  }, [notifyCursorListeners]);

  const ensureCursorExpiryLoop = useCallback(() => {
    if (cursorExpiryTimerRef.current !== null) return;
    cursorExpiryTimerRef.current = window.setInterval(() => {
      const now = Date.now();
      const prev = cursorsMapRef.current;
      let changed = false;
      const next: Record<string, RemoteCursorItem> = {};
      for (const [pid, item] of Object.entries(prev)) {
        if (item.active && now - item.updatedAt <= CURSOR_STALE_MS) {
          next[pid] = item;
        } else {
          changed = true;
        }
      }
      if (Object.keys(next).length === 0 && cursorExpiryTimerRef.current !== null) {
        window.clearInterval(cursorExpiryTimerRef.current);
        cursorExpiryTimerRef.current = null;
      }
      if (changed) {
        cursorsMapRef.current = next;
        notifyCursorListeners();
      }
    }, 1000);
  }, [notifyCursorListeners]);

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    clearTimers();
    if (wsRef.current) {
      try {
        wsRef.current.close(1000, 'Leave classroom');
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    boardsByKeyRef.current = {};
    lastViewStateSentRef.current = null;
    lastStudentPageSentRef.current = null;
    resetCursors();
    setSession(null);
    setRoom(null);
    setParticipants([]);
    setViewers([]);
    setControls(DEFAULT_CONTROLS);
    setLaserPointer({ active: false, pageId: null, x: 0, y: 0 });
    setConnectionStatus('disconnected');
    setLiveError(null);
  }, [clearTimers, resetCursors]);

  const connectToRoom = useCallback((params: LiveSessionParams) => {
    manualDisconnectRef.current = false;
    setLiveError(null);
    setSession(params);
  }, []);

  useEffect(() => {
    if (!session) return;

    let cancelled = false;
    let attempt = 0;

    const openSocket = () => {
      if (cancelled || manualDisconnectRef.current) return;
      setConnectionStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const url = buildRoomWebSocketUrl(session);
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        attempt = 0;
        setConnectionStatus('connected');
        setLiveError(null);

        if (pingTimerRef.current !== null) {
          window.clearInterval(pingTimerRef.current);
        }
        pingTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        if (cancelled || typeof event.data !== 'string') return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }

        const msgType = msg.type;
        if (msgType === 'room_state') {
          if (typeof msg.serverTime === 'number' && Number.isFinite(msg.serverTime)) {
            setServerClockOffsetMs(msg.serverTime - Date.now());
          }
          const nextRoom = msg.room as RoomSummary;
          const nextParticipants = (msg.participants as ParticipantInfo[]) ?? [];
          const nextViewers = (msg.viewers as ViewPresenceItem[]) ?? [];
          const nextBoards =
            (msg.boards as Record<string, Record<string, WorkSnapshot>>) ?? {};
          boardsByKeyRef.current = nextBoards;
          lastViewStateSentRef.current = null;
          lastStudentPageSentRef.current = null;
          resetCursors();
          setRoom(nextRoom);
          setParticipants(nextParticipants);
          setViewers(nextViewers);
          setControls(nextRoom.controls);
          notifyBoardListeners();
          callbacksRef.current.onInitialRoomState({
            room: nextRoom,
            selfParticipantId: msg.selfParticipantId as string,
            selfRole: msg.selfRole as LiveRole,
            boardsByKey: nextBoards,
          });
          return;
        }

        if (msgType === 'sync_state') {
          if (typeof msg.serverTime === 'number' && Number.isFinite(msg.serverTime)) {
            setServerClockOffsetMs(msg.serverTime - Date.now());
          }
          const nextRoom = msg.room as RoomSummary;
          const nextParticipants = (msg.participants as ParticipantInfo[]) ?? [];
          const nextViewers = (msg.viewers as ViewPresenceItem[]) ?? [];
          const nextBoards =
            (msg.boards as Record<string, Record<string, WorkSnapshot>>) ?? {};
          boardsByKeyRef.current = nextBoards;
          setRoom(nextRoom);
          setParticipants(nextParticipants);
          setViewers(nextViewers);
          setControls(nextRoom.controls);
          notifyBoardListeners();
          callbacksRef.current.onRoomSynced?.({
            room: nextRoom,
            selfParticipantId: msg.selfParticipantId as string,
            selfRole: msg.selfRole as LiveRole,
            boardsByKey: nextBoards,
          });
          return;
        }

        if (msgType === 'presence_update') {
          setParticipants((msg.participants as ParticipantInfo[]) ?? []);
          return;
        }

        if (msgType === 'view_presence') {
          const nextViewers = (msg.viewers as ViewPresenceItem[]) ?? [];
          setViewers(nextViewers);
          // Prune cursors from viewers who left or switched away from the board
          const viewerBoardById = new Map(
            nextViewers.map((v) => [v.participantId, v.boardKey])
          );
          const prevCursors = cursorsMapRef.current;
          if (Object.keys(prevCursors).length > 0) {
            let changed = false;
            const nextCursors: Record<string, RemoteCursorItem> = {};
            for (const [pid, cursor] of Object.entries(prevCursors)) {
              if (viewerBoardById.get(pid) === cursor.boardKey) {
                nextCursors[pid] = cursor;
              } else {
                changed = true;
              }
            }
            if (changed) {
              cursorsMapRef.current = nextCursors;
              notifyCursorListeners();
            }
          }
          return;
        }

        if (msgType === 'cursor_move') {
          const participantId = msg.participantId as string;
          if (!participantId) return;
          const active = Boolean(msg.active);
          const pageId = (msg.pageId as string | null) ?? null;
          const prev = cursorsMapRef.current;

          if (!active || !pageId) {
            if (prev[participantId]) {
              const next = { ...prev };
              delete next[participantId];
              cursorsMapRef.current = next;
              notifyCursorListeners();
            }
            return;
          }

          cursorsMapRef.current = {
            ...prev,
            [participantId]: {
              participantId,
              name: (msg.name as string) || 'Học sinh',
              role: msg.role === 'teacher' ? 'teacher' : 'student',
              boardKey: (msg.boardKey as string) || '',
              pageId,
              x: typeof msg.x === 'number' ? msg.x : 0,
              y: typeof msg.y === 'number' ? msg.y : 0,
              active: true,
              updatedAt: Date.now(),
            },
          };
          notifyCursorListeners();
          ensureCursorExpiryLoop();
          return;
        }

        if (msgType === 'board_update') {
          const boardKey = msg.boardKey as string;
          const pageId = msg.pageId as string;
          const snapshot = msg.snapshot as WorkSnapshot;
          const senderId = msg.senderId as string;
          if (!boardsByKeyRef.current[boardKey]) {
            boardsByKeyRef.current[boardKey] = {};
          }
          boardsByKeyRef.current[boardKey][pageId] = snapshot;
          notifyBoardListeners();
          callbacksRef.current.onRemoteBoardUpdate({
            boardKey,
            pageId,
            snapshot,
            senderId,
          });
          return;
        }

        if (msgType === 'spotlight_boards') {
          const boardKey = msg.boardKey as string;
          const pages = (msg.pages as Record<string, WorkSnapshot>) ?? {};
          boardsByKeyRef.current[boardKey] = pages;
          notifyBoardListeners();
          callbacksRef.current.onSpotlightBoardsLoaded?.(boardKey, pages);
          return;
        }

        if (msgType === 'peer_boards') {
          const peerBoards =
            (msg.boards as Record<string, Record<string, WorkSnapshot>>) ?? {};
          for (const [bKey, pageMap] of Object.entries(peerBoards)) {
            boardsByKeyRef.current[bKey] = pageMap ?? {};
          }
          notifyBoardListeners();
          callbacksRef.current.onPeerBoardsLoaded?.(peerBoards);
          return;
        }

        if (msgType === 'controls_updated') {
          if (typeof msg.serverTime === 'number' && Number.isFinite(msg.serverTime)) {
            setServerClockOffsetMs(msg.serverTime - Date.now());
          }
          const nextControls = msg.controls as RoomControls;
          const nextAllowedPages = Array.isArray(msg.allowedPages)
            ? (msg.allowedPages as RemotePageMeta[])
            : undefined;
          const spotlightPages = msg.spotlightPages as
            | Record<string, WorkSnapshot>
            | undefined;
          if (nextControls.spotlightBoardKey && spotlightPages) {
            boardsByKeyRef.current[nextControls.spotlightBoardKey] =
              spotlightPages;
          }
          setControls(nextControls);
          setRoom((prev) =>
            prev
              ? {
                  ...prev,
                  controls: nextControls,
                  ...(nextAllowedPages ? { pages: nextAllowedPages } : {}),
                }
              : prev
          );
          callbacksRef.current.onControlsUpdated(nextControls, nextAllowedPages);
          return;
        }

        if (msgType === 'assets_updated') {
          const nextRoom = msg.room as RoomSummary;
          setRoom(nextRoom);
          callbacksRef.current.onAssetsUpdated(nextRoom);
          return;
        }

        if (msgType === 'audio_sync') {
          if (typeof msg.serverTime === 'number' && Number.isFinite(msg.serverTime)) {
            setServerClockOffsetMs(msg.serverTime - Date.now());
          }
          const playback = msg.audioPlayback as AudioPlaybackState;
          setRoom((prev) =>
            prev ? { ...prev, audioPlayback: playback } : prev
          );
          callbacksRef.current.onAudioSync(playback);
          return;
        }

        if (msgType === 'laser_pointer') {
          const active = Boolean(msg.active);
          setLaserPointer({
            active,
            pageId: (msg.pageId as string | null) ?? null,
            x: (msg.x as number) ?? 0,
            y: (msg.y as number) ?? 0,
          });
          if (laserHideTimerRef.current !== null) {
            window.clearTimeout(laserHideTimerRef.current);
          }
          if (active) {
            laserHideTimerRef.current = window.setTimeout(() => {
              setLaserPointer((prev) => ({ ...prev, active: false }));
            }, 3000);
          }
          return;
        }

        if (msgType === 'action_rejected') {
          const reason = (msg.reason as string) || 'Thao tác tạm thời bị khóa.';
          callbacksRef.current.onActionRejected?.(reason);
          return;
        }

        if (msgType === 'trophy_awarded') {
          const event: TrophyAwardedEvent = {
            teacherName:
              typeof msg.teacherName === 'string' && msg.teacherName.trim()
                ? msg.teacherName.trim()
                : 'Giáo viên',
            delta: typeof msg.delta === 'number' ? msg.delta : 1,
            students: Array.isArray(msg.students)
              ? (msg.students as TrophyAwardedEvent['students'])
              : [],
          };
          callbacksRef.current.onTrophyAwarded?.(event);
          return;
        }

        if (msgType === 'gamification_event') {
          const event = msg.event as GamificationEvent | undefined;
          if (event && typeof event === 'object' && typeof event.kind === 'string') {
            callbacksRef.current.onGamificationEvent?.(event);
          }
          return;
        }

        if (msgType === 'room_closed' || msgType === 'removed_from_room') {
          const reason =
            (msg.reason as string) ||
            (msgType === 'removed_from_room'
              ? 'Giáo viên đã xóa bạn khỏi lớp học.'
              : 'Giáo viên đã đóng và xóa lớp học.');
          manualDisconnectRef.current = true;
          clearTimers();
          boardsByKeyRef.current = {};
          lastViewStateSentRef.current = null;
          resetCursors();
          setRoom(null);
          setParticipants([]);
          setViewers([]);
          setControls(DEFAULT_CONTROLS);
          setLaserPointer({ active: false, pageId: null, x: 0, y: 0 });
          setSession(null);
          setConnectionStatus('disconnected');
          setLiveError(reason);
          if (msgType === 'removed_from_room') {
            callbacksRef.current.onRemovedFromRoom?.(reason);
          } else {
            callbacksRef.current.onRoomClosed?.(reason);
          }
        }
      };

      ws.onerror = () => {
        if (!cancelled) {
          setLiveError('Mất kết nối tới phòng học, đang thử kết nối lại...');
        }
      };

      ws.onclose = (ev) => {
        if (pingTimerRef.current !== null) {
          window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        if (cancelled || manualDisconnectRef.current) return;
        if (
          ev.code === 1000 &&
          (ev.reason === 'Room expired' ||
            ev.reason === 'Room closed by teacher' ||
            ev.reason === 'Removed by teacher')
        ) {
          const reason =
            ev.reason === 'Removed by teacher'
              ? 'Giáo viên đã xóa bạn khỏi lớp học.'
              : ev.reason === 'Room closed by teacher'
                ? 'Giáo viên đã đóng và xóa lớp học.'
                : 'Phòng học đã hết hạn.';
          manualDisconnectRef.current = true;
          boardsByKeyRef.current = {};
          lastViewStateSentRef.current = null;
          resetCursors();
          setRoom(null);
          setParticipants([]);
          setViewers([]);
          setControls(DEFAULT_CONTROLS);
          setLaserPointer({ active: false, pageId: null, x: 0, y: 0 });
          setSession(null);
          setLiveError(reason);
          setConnectionStatus('disconnected');
          if (ev.reason === 'Removed by teacher') {
            callbacksRef.current.onRemovedFromRoom?.(reason);
          } else {
            callbacksRef.current.onRoomClosed?.(reason);
          }
          return;
        }
        attempt += 1;
        const delayMs = Math.min(8000, 800 * Math.pow(1.5, Math.min(attempt, 5)));
        setConnectionStatus('reconnecting');
        reconnectTimerRef.current = window.setTimeout(openSocket, delayMs);
      };
    };

    openSocket();

    return () => {
      cancelled = true;
      clearTimers();
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, 'Reconnect cleanup');
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }
    };
  }, [session, clearTimers]);

  const sendMessage = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(payload));
  }, []);

  const sendBoardUpdate = useCallback(
    (boardKey: string, pageId: string, snapshot: WorkSnapshot) => {
      if (!boardsByKeyRef.current[boardKey]) {
        boardsByKeyRef.current[boardKey] = {};
      }
      boardsByKeyRef.current[boardKey][pageId] = snapshot;
      notifyBoardListeners();
      sendMessage({
        type: 'board_update',
        boardKey,
        pageId,
        snapshot,
      });
    },
    [sendMessage]
  );

  const sendTeacherControls = useCallback(
    (patch: Partial<RoomControls>) => {
      setControls((prev) => ({ ...prev, ...patch }));
      sendMessage({
        type: 'teacher_controls',
        controls: patch,
      });
    },
    [sendMessage]
  );

  const sendAudioSync = useCallback(
    (
      isPlaying: boolean,
      currentTime: number,
      options?: {
        playbackRate?: number;
        loopStartSec?: number | null;
        loopEndSec?: number | null;
      }
    ) => {
      sendMessage({
        type: 'audio_sync',
        isPlaying,
        currentTime,
        ...(options ?? {}),
      });
    },
    [sendMessage]
  );

  const sendLaserPointer = useCallback(
    (state: LaserPointerState) => {
      sendMessage({
        type: 'laser_pointer',
        ...state,
      });
    },
    [sendMessage]
  );

  const sendStudentStatus = useCallback(
    (patch: {
      currentPageIndex?: number;
      submitted?: boolean;
      handRaised?: boolean;
      audioBlocked?: boolean;
    }) => {
      if (
        patch.submitted === undefined &&
        patch.handRaised === undefined &&
        patch.audioBlocked === undefined &&
        typeof patch.currentPageIndex === 'number'
      ) {
        const normalizedPage = Math.max(0, Math.floor(patch.currentPageIndex));
        if (lastStudentPageSentRef.current === normalizedPage) return;
        const ws = wsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        lastStudentPageSentRef.current = normalizedPage;
        ws.send(
          JSON.stringify({
            type: 'student_status',
            currentPageIndex: normalizedPage,
          })
        );
        return;
      }
      if (typeof patch.currentPageIndex === 'number') {
        lastStudentPageSentRef.current = Math.max(
          0,
          Math.floor(patch.currentPageIndex)
        );
      }
      sendMessage({
        type: 'student_status',
        ...patch,
      });
    },
    [sendMessage]
  );

  const sendViewState = useCallback(
    (state: {
      boardKey: string;
      pageIndex: number;
      secondaryPageIndex?: number | null;
    }) => {
      const normalized = {
        boardKey: state.boardKey,
        pageIndex: Math.max(0, Math.floor(state.pageIndex)),
        secondaryPageIndex:
          typeof state.secondaryPageIndex === 'number'
            ? Math.max(0, Math.floor(state.secondaryPageIndex))
            : null,
      };
      const key = `${normalized.boardKey}:${normalized.pageIndex}:${normalized.secondaryPageIndex ?? 'none'}`;
      if (lastViewStateSentRef.current === key) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      lastViewStateSentRef.current = key;
      ws.send(
        JSON.stringify({
          type: 'view_state',
          ...normalized,
        })
      );
    },
    []
  );

  const sendCursorMove = useCallback(
    (state: {
      boardKey: string;
      pageId: string | null;
      x: number;
      y: number;
      active: boolean;
    }) => {
      sendMessage({
        type: 'cursor_move',
        ...state,
      });
    },
    [sendMessage]
  );

  const requestSync = useCallback(() => {
    sendMessage({ type: 'request_sync' });
  }, [sendMessage]);

  const removeStudent = useCallback(
    (studentId: string) => {
      sendMessage({
        type: 'remove_student',
        studentId,
      });
    },
    [sendMessage]
  );

  const removeStudents = useCallback(
    (studentIds: string[]) => {
      const cleaned = Array.from(
        new Set(studentIds.map((id) => id.trim()).filter(Boolean))
      );
      if (cleaned.length === 0) return;
      sendMessage({
        type: 'remove_students',
        studentIds: cleaned,
      });
    },
    [sendMessage]
  );

  const awardTrophies = useCallback(
    (studentIds: string[], delta = 1) => {
      const cleaned = Array.from(
        new Set(studentIds.map((id) => id.trim()).filter(Boolean))
      );
      if (cleaned.length === 0 || delta === 0) return;
      sendMessage({
        type: 'award_trophy',
        studentIds: cleaned,
        delta,
      });
    },
    [sendMessage]
  );

  const lowerStudentHands = useCallback(
    (studentIds: string[]) => {
      const cleaned = Array.from(
        new Set(studentIds.map((id) => id.trim()).filter(Boolean))
      );
      if (cleaned.length === 0) return;
      sendMessage({
        type: 'lower_hands',
        studentIds: cleaned,
      });
    },
    [sendMessage]
  );

  const sendGamificationEvent = useCallback(
    (event: GamificationEvent) => {
      sendMessage({
        type: 'gamification_event',
        event,
      });
    },
    [sendMessage]
  );

  const getCachedBoard = useCallback(
    (boardKey: string): Record<string, WorkSnapshot> => {
      return boardsByKeyRef.current[boardKey] ?? {};
    },
    []
  );

  return {
    session,
    connectionStatus,
    room,
    participants,
    viewers,
    controls,
    serverClockOffsetMs,
    laserPointer,
    liveError,
    connectToRoom,
    disconnect,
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
    getBoardsRevision,
    getCachedBoard,
  };
}
