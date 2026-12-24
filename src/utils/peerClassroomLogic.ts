import type { LiveRole, ParticipantInfo, RoomControls, ToolType } from '../types';

export type ActivePeerMode = 'off' | 'peer-view' | 'peer-grading';

export const PEER_NOTES_ONLY_TOOLS: ToolType[] = ['note', 'pan'];

export const PEER_GRADING_TOOLS: ToolType[] = [
  'tick',
  'cross',
  'circle',
  'text',
  'note',
  'highlighter',
  'colour',
  'line',
  'eraser',
  'pan',
];

/**
 * Generates a round-robin derangement map (student[i] grades student[(i + 1) % n])
 * so every student receives one peer worksheet and no student grades their own work.
 */
export function buildRoundRobinAssignments(
  studentIds: string[]
): Record<string, string> {
  const unique = Array.from(
    new Set(studentIds.map((id) => id.trim()).filter(Boolean))
  );
  if (unique.length < 2) return {};

  const map: Record<string, string> = {};
  for (let i = 0; i < unique.length; i++) {
    map[unique[i]] = unique[(i + 1) % unique.length];
  }
  return map;
}

/**
 * Sanitizes incoming peerGradingAssignments: keeps only non-empty non-self mappings
 * targeting valid student IDs when provided.
 */
export function sanitizePeerAssignments(
  raw: unknown,
  validStudentIds?: string[]
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const validSet = validStudentIds ? new Set(validStudentIds) : null;
  const result: Record<string, string> = {};

  for (const [reviewerId, targetId] of Object.entries(raw)) {
    if (typeof targetId !== 'string') continue;
    const rev = reviewerId.trim();
    const tgt = targetId.trim();
    if (!rev || !tgt || rev === tgt) continue;
    if (validSet && (!validSet.has(rev) || !validSet.has(tgt))) continue;
    result[rev] = tgt;
  }
  return result;
}

export interface StudentPeerAccess {
  activePeerMode: ActivePeerMode;
  canViewAnyPeer: boolean;
  assignedPeerBoardKey: string | null;
  isViewingPeerBoard: boolean;
  isReadOnly: boolean;
  notesOnlyMode: boolean;
  hideClearAll: boolean;
  allowedToolsOverride: ToolType[] | null;
}

/**
 * Resolves effective permissions & tool restrictions for a student viewing either
 * their own board, the spotlighted board, or a classmate's board.
 */
export function getStudentPeerAccess(params: {
  role: LiveRole | null | undefined;
  selfParticipantId: string | null | undefined;
  viewedBoardKey: string;
  controls: RoomControls;
}): StudentPeerAccess {
  const { role, selfParticipantId, viewedBoardKey, controls } = params;

  const activePeerMode: ActivePeerMode = controls.peerGradingEnabled
    ? 'peer-grading'
    : controls.peerViewEnabled
      ? 'peer-view'
      : 'off';

  if (role !== 'student' || !selfParticipantId) {
    return {
      activePeerMode,
      canViewAnyPeer: false,
      assignedPeerBoardKey: null,
      isViewingPeerBoard: false,
      isReadOnly: false,
      notesOnlyMode: false,
      hideClearAll: false,
      allowedToolsOverride: null,
    };
  }

  const assignedPeerBoardKey =
    controls.peerGradingEnabled && controls.peerGradingAssignments
      ? controls.peerGradingAssignments[selfParticipantId] ?? null
      : null;

  const canViewAnyPeer =
    activePeerMode === 'peer-view' && controls.collaborationMode !== 'shared';

  const isSpotlightLocked =
    controls.spotlightBoardKey !== null &&
    controls.spotlightBoardKey !== selfParticipantId;

  if (
    isSpotlightLocked ||
    controls.drawingLocked ||
    Boolean(controls.drawingLockedByStudent?.[selfParticipantId])
  ) {
    return {
      activePeerMode,
      canViewAnyPeer,
      assignedPeerBoardKey,
      isViewingPeerBoard: false,
      isReadOnly: true,
      notesOnlyMode: false,
      hideClearAll: false,
      allowedToolsOverride: null,
    };
  }

  const isOwnOrShared =
    viewedBoardKey === selfParticipantId ||
    viewedBoardKey === 'shared' ||
    viewedBoardKey === 'local';

  if (isOwnOrShared) {
    return {
      activePeerMode,
      canViewAnyPeer,
      assignedPeerBoardKey,
      isViewingPeerBoard: false,
      isReadOnly: false,
      notesOnlyMode: false,
      hideClearAll: false,
      allowedToolsOverride: null,
    };
  }

  // Student is viewing a classmate's board
  if (
    activePeerMode === 'peer-grading' &&
    assignedPeerBoardKey === viewedBoardKey
  ) {
    return {
      activePeerMode,
      canViewAnyPeer,
      assignedPeerBoardKey,
      isViewingPeerBoard: true,
      isReadOnly: false,
      notesOnlyMode: false,
      hideClearAll: true,
      allowedToolsOverride: PEER_GRADING_TOOLS,
    };
  }

  if (activePeerMode === 'peer-view') {
    const notesOnly = Boolean(controls.peerViewAllowNotes);
    return {
      activePeerMode,
      canViewAnyPeer,
      assignedPeerBoardKey,
      isViewingPeerBoard: true,
      isReadOnly: !notesOnly,
      notesOnlyMode: notesOnly,
      hideClearAll: true,
      allowedToolsOverride: notesOnly ? PEER_NOTES_ONLY_TOOLS : ['pan'],
    };
  }

  return {
    activePeerMode,
    canViewAnyPeer,
    assignedPeerBoardKey,
    isViewingPeerBoard: false,
    isReadOnly: true,
    notesOnlyMode: false,
    hideClearAll: true,
    allowedToolsOverride: null,
  };
}

/**
 * Formats a classmate label, masking real names with "Bài #N" when anonymous mode is on for students.
 */
export function getPeerDisplayLabel(
  boardKey: string,
  students: ParticipantInfo[],
  anonymous: boolean,
  role: LiveRole
): string {
  const idx = students.findIndex((s) => s.id === boardKey);
  if (anonymous && role === 'student') {
    return idx >= 0 ? `Bài #${idx + 1}` : 'Bài bạn';
  }
  return idx >= 0 ? students[idx].name : 'Học sinh';
}
