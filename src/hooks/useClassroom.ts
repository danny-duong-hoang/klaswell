import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AudioPlaybackState,
  LaserPointerState,
  LiveRole,
  ParticipantInfo,
  RoomControls,
  RoomSummary,
  WorkSnapshot,
} from '../types';
import { buildRoomWebSocketUrl } from '../utils/liveClient';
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
  onControlsUpdated: (controls: RoomControls) => void;
  onAudioSync: (playback: AudioPlaybackState) => void;
  onActionRejected?: (reason: string) => void;
  onRoomClosed?: (reason: string) => void;
}

const DEFAULT_CONTROLS: RoomControls = {
  collaborationMode: 'individual',
  drawingLocked: false,
  pageLock: false,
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
  timer: DEFAULT_TIMER_STATE,
};

export function useClassroom(callbacks: UseClassroomCallbacks) {
  const [session, setSession] = useState<LiveSessionParams | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('disconnected');
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [participants, setParticipants] = useState<ParticipantInfo[]>([]);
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
  const manualDisconnectRef = useRef<boolean>(false);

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
  }, []);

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
    setSession(null);
    setRoom(null);
    setParticipants([]);
    setControls(DEFAULT_CONTROLS);
    setLaserPointer({ active: false, pageId: null, x: 0, y: 0 });
    setConnectionStatus('disconnected');
    setLiveError(null);
  }, [clearTimers]);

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
          const nextBoards =
            (msg.boards as Record<string, Record<string, WorkSnapshot>>) ?? {};
          boardsByKeyRef.current = nextBoards;
          setRoom(nextRoom);
          setParticipants(nextParticipants);
          setControls(nextRoom.controls);
          callbacksRef.current.onInitialRoomState({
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

        if (msgType === 'board_update') {
          const boardKey = msg.boardKey as string;
          const pageId = msg.pageId as string;
          const snapshot = msg.snapshot as WorkSnapshot;
          const senderId = msg.senderId as string;
          if (!boardsByKeyRef.current[boardKey]) {
            boardsByKeyRef.current[boardKey] = {};
          }
          boardsByKeyRef.current[boardKey][pageId] = snapshot;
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
          callbacksRef.current.onSpotlightBoardsLoaded?.(boardKey, pages);
          return;
        }

        if (msgType === 'peer_boards') {
          const peerBoards =
            (msg.boards as Record<string, Record<string, WorkSnapshot>>) ?? {};
          for (const [bKey, pageMap] of Object.entries(peerBoards)) {
            boardsByKeyRef.current[bKey] = pageMap ?? {};
          }
          callbacksRef.current.onPeerBoardsLoaded?.(peerBoards);
          return;
        }

        if (msgType === 'controls_updated') {
          if (typeof msg.serverTime === 'number' && Number.isFinite(msg.serverTime)) {
            setServerClockOffsetMs(msg.serverTime - Date.now());
          }
          const nextControls = msg.controls as RoomControls;
          const spotlightPages = msg.spotlightPages as
            | Record<string, WorkSnapshot>
            | undefined;
          if (nextControls.spotlightBoardKey && spotlightPages) {
            boardsByKeyRef.current[nextControls.spotlightBoardKey] =
              spotlightPages;
          }
          setControls(nextControls);
          setRoom((prev) => (prev ? { ...prev, controls: nextControls } : prev));
          callbacksRef.current.onControlsUpdated(nextControls);
          return;
        }

        if (msgType === 'assets_updated') {
          const nextRoom = msg.room as RoomSummary;
          setRoom(nextRoom);
          callbacksRef.current.onAssetsUpdated(nextRoom);
          return;
        }

        if (msgType === 'audio_sync') {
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

        if (msgType === 'room_closed') {
          const reason =
            (msg.reason as string) || 'Giáo viên đã đóng và xóa lớp học.';
          manualDisconnectRef.current = true;
          clearTimers();
          boardsByKeyRef.current = {};
          setRoom(null);
          setParticipants([]);
          setControls(DEFAULT_CONTROLS);
          setLaserPointer({ active: false, pageId: null, x: 0, y: 0 });
          setSession(null);
          setConnectionStatus('disconnected');
          setLiveError(reason);
          callbacksRef.current.onRoomClosed?.(reason);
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
          (ev.reason === 'Room expired' || ev.reason === 'Room closed by teacher')
        ) {
          const reason =
            ev.reason === 'Room closed by teacher'
              ? 'Giáo viên đã đóng và xóa lớp học.'
              : 'Phòng học đã hết hạn.';
          manualDisconnectRef.current = true;
          boardsByKeyRef.current = {};
          setRoom(null);
          setParticipants([]);
          setControls(DEFAULT_CONTROLS);
          setLaserPointer({ active: false, pageId: null, x: 0, y: 0 });
          setSession(null);
          setLiveError(reason);
          setConnectionStatus('disconnected');
          callbacksRef.current.onRoomClosed?.(reason);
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
    (isPlaying: boolean, currentTime: number) => {
      sendMessage({
        type: 'audio_sync',
        isPlaying,
        currentTime,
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
    (patch: { currentPageIndex?: number; submitted?: boolean }) => {
      sendMessage({
        type: 'student_status',
        ...patch,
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
    getCachedBoard,
  };
}
