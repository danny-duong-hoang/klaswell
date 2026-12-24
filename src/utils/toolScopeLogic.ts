import type { LiveRole, RoomControls, ToolType } from '../types';

export const ALL_WORKSHEET_TOOLS: ToolType[] = [
  'colour',
  'line',
  'text',
  'letter',
  'tick',
  'cross',
  'circle',
  'highlighter',
  'note',
  'eraser',
  'pan',
];

export interface ToolPresetDefinition {
  id: string;
  label: string;
  tools: ToolType[] | null;
}

export const TOOL_SCOPE_PRESETS: ToolPresetDefinition[] = [
  {
    id: 'all',
    label: 'Mở tất cả (11 công cụ)',
    tools: null,
  },
  {
    id: 'colour-write',
    label: 'Tô màu & Viết',
    tools: ['colour', 'text', 'eraser', 'pan'],
  },
  {
    id: 'draw-lines',
    label: 'Nối dây',
    tools: ['line', 'pan'],
  },
  {
    id: 'write-fill',
    label: 'Điền từ / Chữ',
    tools: ['text', 'letter', 'eraser', 'pan'],
  },
  {
    id: 'tick-circle',
    label: 'Tick / Khoanh đáp án',
    tools: ['tick', 'cross', 'circle', 'pan'],
  },
];

const VALID_TOOL_SET = new Set<string>(ALL_WORKSHEET_TOOLS);

/**
 * Normalizes an optional tool whitelist, preserving canonical ALL_WORKSHEET_TOOLS order.
 * Returns null if raw is null/undefined (meaning unrestricted).
 */
export function normalizeAllowedTools(
  raw: unknown
): ToolType[] | null {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return null;

  const picked = new Set<ToolType>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_TOOL_SET.has(item.trim())) {
      picked.add(item.trim() as ToolType);
    }
  }
  return ALL_WORKSHEET_TOOLS.filter((tool) => picked.has(tool));
}

/**
 * Sanitizes per-student tool override map; drops invalid student IDs or empty/null entries.
 */
export function sanitizeAllowedToolsByStudent(
  raw: unknown
): Record<string, ToolType[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, ToolType[]> = {};
  for (const [sid, list] of Object.entries(raw)) {
    const cleanId = sid.trim();
    if (!cleanId) continue;
    const normalized = normalizeAllowedTools(list);
    if (normalized && normalized.length > 0) {
      result[cleanId] = normalized;
    }
  }
  return result;
}

/**
 * Sanitizes per-student drawing lock map, keeping only active `true` locks.
 */
export function sanitizeDrawingLockedByStudent(
  raw: unknown
): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, boolean> = {};
  for (const [sid, locked] of Object.entries(raw)) {
    const cleanId = sid.trim();
    if (cleanId && locked === true) {
      result[cleanId] = true;
    }
  }
  return result;
}

export function isStudentDrawingLocked(
  controls: Pick<RoomControls, 'drawingLocked' | 'drawingLockedByStudent'>,
  studentId: string | null | undefined
): boolean {
  if (controls.drawingLocked) return true;
  if (!studentId) return false;
  return Boolean(controls.drawingLockedByStudent?.[studentId]);
}

/**
 * Updates per-student drawing lock map for one or more students in a single patch.
 */
export function applyBatchDrawingLock(
  currentMap: Record<string, boolean> | undefined,
  studentIds: string[],
  locked: boolean
): Record<string, boolean> {
  const next = sanitizeDrawingLockedByStudent(currentMap);
  for (const rawId of studentIds) {
    const id = rawId.trim();
    if (!id) continue;
    if (locked) {
      next[id] = true;
    } else {
      delete next[id];
    }
  }
  return next;
}

/**
 * Updates per-student tool overrides for one or more students at once.
 * Passing `null` (or all tools) removes custom overrides so they follow the class setting.
 */
export function applyBatchAllowedTools(
  currentMap: Record<string, ToolType[]> | undefined,
  studentIds: string[],
  toolsOrReset: ToolType[] | null
): Record<string, ToolType[]> {
  const next = sanitizeAllowedToolsByStudent(currentMap);
  const normalized = normalizeAllowedTools(toolsOrReset);
  for (const rawId of studentIds) {
    const id = rawId.trim();
    if (!id) continue;
    if (normalized && normalized.length > 0) {
      next[id] = normalized;
    } else {
      delete next[id];
    }
  }
  return next;
}

export interface RestrictedToolbarActions {
  hideHistoryActions: boolean;
  hideClearAll: boolean;
}

/**
 * Enforces Phuong an 1: when a student has restricted tools (class-wide or individual),
 * Undo/Redo and Clear are hidden by default unless the teacher explicitly enables them
 * in ToolScopeModal (and always hidden in view-only Move mode).
 */
export function resolveRestrictedToolbarActions(params: {
  role: LiveRole | null | undefined;
  selfParticipantId: string | null | undefined;
  controls: Pick<
    RoomControls,
    'allowHistoryOnRestrictedTools' | 'allowClearOnRestrictedTools'
  >;
  effectiveTools: ToolType[] | null;
  peerHideClearAll?: boolean;
}): RestrictedToolbarActions {
  const {
    role,
    selfParticipantId,
    controls,
    effectiveTools,
    peerHideClearAll = false,
  } = params;

  if (role !== 'student' || !selfParticipantId) {
    return { hideHistoryActions: false, hideClearAll: false };
  }

  if (!effectiveTools) {
    return {
      hideHistoryActions: false,
      hideClearAll: Boolean(peerHideClearAll),
    };
  }

  const isViewOnlyMove = effectiveTools.every((t) => t === 'pan');
  if (isViewOnlyMove) {
    return { hideHistoryActions: true, hideClearAll: true };
  }

  if (peerHideClearAll) {
    return { hideHistoryActions: false, hideClearAll: true };
  }

  return {
    hideHistoryActions: !Boolean(controls.allowHistoryOnRestrictedTools),
    hideClearAll: !Boolean(controls.allowClearOnRestrictedTools),
  };
}

export interface ResolvedStudentToolScope {
  /** Final tool list override for StudentToolbar, or null if unrestricted */
  effectiveTools: ToolType[] | null;
  /** True when the list comes from this student's individual override rather than class-wide */
  isCustomForStudent: boolean;
  /** True when either class-wide or per-student restrictions exist anywhere in the room */
  hasAnyRoomRestriction: boolean;
}

/**
 * Computes effective drawing/writing tool permissions for a participant:
 * - Teachers and offline sessions are never restricted (`null`).
 * - Active peer review tool restrictions (peer grading / notes-only) take precedence on peer boards.
 * - Otherwise, per-student override (`allowedToolsByStudent[id]`) wins over class-wide `allowedTools`.
 */
export function resolveEffectiveToolScope(params: {
  role: LiveRole | null | undefined;
  selfParticipantId: string | null | undefined;
  controls: RoomControls;
  peerAllowedToolsOverride?: ToolType[] | null;
}): ResolvedStudentToolScope {
  const { role, selfParticipantId, controls, peerAllowedToolsOverride } = params;

  const classTools = normalizeAllowedTools(controls.allowedTools);
  const perStudentMap = sanitizeAllowedToolsByStudent(
    controls.allowedToolsByStudent
  );
  const hasPerStudentOverrides = Object.keys(perStudentMap).length > 0;
  const hasAnyRoomRestriction = Boolean(classTools || hasPerStudentOverrides);

  if (role !== 'student' || !selfParticipantId) {
    return {
      effectiveTools: null,
      isCustomForStudent: false,
      hasAnyRoomRestriction,
    };
  }

  if (peerAllowedToolsOverride && peerAllowedToolsOverride.length > 0) {
    return {
      effectiveTools: peerAllowedToolsOverride,
      isCustomForStudent: false,
      hasAnyRoomRestriction,
    };
  }

  const studentSpecific = perStudentMap[selfParticipantId];
  if (studentSpecific && studentSpecific.length > 0) {
    return {
      effectiveTools: studentSpecific,
      isCustomForStudent: true,
      hasAnyRoomRestriction,
    };
  }

  if (classTools && classTools.length > 0) {
    return {
      effectiveTools: classTools,
      isCustomForStudent: false,
      hasAnyRoomRestriction,
    };
  }

  return {
    effectiveTools: null,
    isCustomForStudent: false,
    hasAnyRoomRestriction,
  };
}

/**
 * Picks a valid fallback tool when the current activeTool is no longer allowed.
 */
export function pickFallbackTool(
  currentTool: ToolType,
  allowedTools: ToolType[] | null
): ToolType {
  if (!allowedTools || allowedTools.length === 0) return currentTool;
  if (allowedTools.includes(currentTool)) return currentTool;
  if (allowedTools.includes('text')) return 'text';
  if (allowedTools.includes('tick')) return 'tick';
  if (allowedTools.includes('colour')) return 'colour';
  if (allowedTools.includes('line')) return 'line';
  if (allowedTools.includes('note')) return 'note';
  return allowedTools[0];
}
