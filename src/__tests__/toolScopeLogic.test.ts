import { describe, expect, it } from 'vitest';
import {
  ALL_WORKSHEET_TOOLS,
  applyBatchAllowedTools,
  applyBatchDrawingLock,
  isStudentDrawingLocked,
  normalizeAllowedTools,
  pickFallbackTool,
  resolveEffectiveToolScope,
  resolveRestrictedToolbarActions,
  sanitizeAllowedToolsByStudent,
  sanitizeDrawingLockedByStudent,
} from '../utils/toolScopeLogic';
import type { RoomControls } from '../types';

const BASE_CONTROLS: RoomControls = {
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
  allowedTools: null,
  allowedToolsByStudent: {},
};

describe('Live classroom student tool permissions logic', () => {
  it('normalizes tool lists in canonical toolbar order and preserves null', () => {
    expect(normalizeAllowedTools(null)).toBeNull();
    expect(normalizeAllowedTools(undefined)).toBeNull();
    expect(normalizeAllowedTools(['pan', 'text', 'unknown', 'text', 'colour'])).toEqual([
      'colour',
      'text',
      'pan',
    ]);
  });

  it('sanitizes per-student overrides map and ignores empty or invalid entries', () => {
    expect(
      sanitizeAllowedToolsByStudent({
        ' s1 ': ['line', 'pan'],
        s2: [],
        '': ['text'],
        s3: null,
      })
    ).toEqual({
      s1: ['line', 'pan'],
    });
  });

  it('never restricts teachers or offline sessions even when room restrictions exist', () => {
    const controls: RoomControls = {
      ...BASE_CONTROLS,
      allowedTools: ['line', 'pan'],
      allowedToolsByStudent: { s1: ['tick'] },
    };
    const teacherScope = resolveEffectiveToolScope({
      role: 'teacher',
      selfParticipantId: 'teacher',
      controls,
    });
    expect(teacherScope.effectiveTools).toBeNull();
    expect(teacherScope.hasAnyRoomRestriction).toBe(true);

    const offlineScope = resolveEffectiveToolScope({
      role: null,
      selfParticipantId: null,
      controls,
    });
    expect(offlineScope.effectiveTools).toBeNull();
  });

  it('gives per-student override precedence over class-wide tools, and peer override precedence on peer boards', () => {
    const controls: RoomControls = {
      ...BASE_CONTROLS,
      allowedTools: ['line', 'pan'],
      allowedToolsByStudent: {
        s2: ['colour', 'text', 'pan'],
      },
    };

    // s1 inherits class-wide ['line', 'pan']
    expect(
      resolveEffectiveToolScope({
        role: 'student',
        selfParticipantId: 's1',
        controls,
      })
    ).toEqual({
      effectiveTools: ['line', 'pan'],
      isCustomForStudent: false,
      hasAnyRoomRestriction: true,
    });

    // s2 gets custom override ['colour', 'text', 'pan']
    expect(
      resolveEffectiveToolScope({
        role: 'student',
        selfParticipantId: 's2',
        controls,
      })
    ).toEqual({
      effectiveTools: ['colour', 'text', 'pan'],
      isCustomForStudent: true,
      hasAnyRoomRestriction: true,
    });

    // Viewing a peer board uses peerAllowedToolsOverride first
    expect(
      resolveEffectiveToolScope({
        role: 'student',
        selfParticipantId: 's2',
        controls,
        peerAllowedToolsOverride: ['note', 'pan'],
      })
    ).toEqual({
      effectiveTools: ['note', 'pan'],
      isCustomForStudent: false,
      hasAnyRoomRestriction: true,
    });
  });

  it('picks a valid fallback tool cleanly when activeTool is disallowed', () => {
    expect(pickFallbackTool('colour', ALL_WORKSHEET_TOOLS)).toBe('colour');
    expect(pickFallbackTool('colour', ['line', 'pan'])).toBe('line');
    expect(pickFallbackTool('eraser', ['text', 'pan'])).toBe('text');
    expect(pickFallbackTool('colour', ['tick', 'pan'])).toBe('tick');
    expect(pickFallbackTool('colour', null)).toBe('colour');
  });

  it('sanitizes and resolves per-student drawing locks', () => {
    expect(sanitizeDrawingLockedByStudent(null)).toEqual({});
    expect(
      sanitizeDrawingLockedByStudent({
        ' s1 ': true,
        s2: false,
        '': true,
      })
    ).toEqual({ s1: true });

    expect(
      isStudentDrawingLocked(
        { drawingLocked: false, drawingLockedByStudent: { s1: true } },
        's1'
      )
    ).toBe(true);
    expect(
      isStudentDrawingLocked(
        { drawingLocked: false, drawingLockedByStudent: { s1: true } },
        's2'
      )
    ).toBe(false);
    expect(
      isStudentDrawingLocked(
        { drawingLocked: true, drawingLockedByStudent: {} },
        's2'
      )
    ).toBe(true);
  });

  it('resolves hidden history and clear actions when tools are restricted', () => {
    const baseControls = {
      allowHistoryOnRestrictedTools: false,
      allowClearOnRestrictedTools: false,
    };

    // Teacher always has history/clear unless peer board explicitly blocks Clear all
    expect(
      resolveRestrictedToolbarActions({
        role: 'teacher',
        selfParticipantId: 't1',
        controls: baseControls,
        effectiveTools: ['line'],
      })
    ).toEqual({ hideHistoryActions: false, hideClearAll: false });

    // Unrestricted student keeps history and clear
    expect(
      resolveRestrictedToolbarActions({
        role: 'student',
        selfParticipantId: 's1',
        controls: baseControls,
        effectiveTools: null,
      })
    ).toEqual({ hideHistoryActions: false, hideClearAll: false });

    // Restricted student hides history and clear by default
    expect(
      resolveRestrictedToolbarActions({
        role: 'student',
        selfParticipantId: 's1',
        controls: baseControls,
        effectiveTools: ['line', 'pan'],
      })
    ).toEqual({ hideHistoryActions: true, hideClearAll: true });

    // Explicit opt-ins re-enable history and/or clear for editable restricted tools
    expect(
      resolveRestrictedToolbarActions({
        role: 'student',
        selfParticipantId: 's1',
        controls: {
          allowHistoryOnRestrictedTools: true,
          allowClearOnRestrictedTools: true,
        },
        effectiveTools: ['line', 'pan'],
      })
    ).toEqual({ hideHistoryActions: false, hideClearAll: false });

    // View-only (Move/pan only) always hides both even if opt-ins are true
    expect(
      resolveRestrictedToolbarActions({
        role: 'student',
        selfParticipantId: 's1',
        controls: {
          allowHistoryOnRestrictedTools: true,
          allowClearOnRestrictedTools: true,
        },
        effectiveTools: ['pan'],
      })
    ).toEqual({ hideHistoryActions: true, hideClearAll: true });

    // Peer board hides Clear all even if opt-in is enabled, while keeping history actions
    expect(
      resolveRestrictedToolbarActions({
        role: 'student',
        selfParticipantId: 's1',
        controls: {
          allowHistoryOnRestrictedTools: true,
          allowClearOnRestrictedTools: true,
        },
        effectiveTools: null,
        peerHideClearAll: true,
      })
    ).toEqual({ hideHistoryActions: false, hideClearAll: true });
  });

  it('applies batch drawing locks and batch tool scopes without touching unselected students', () => {
    const locked = applyBatchDrawingLock({ s3: true }, ['s1', 's2'], true);
    expect(locked).toEqual({ s1: true, s2: true, s3: true });

    const unlocked = applyBatchDrawingLock(locked, ['s2', 's3'], false);
    expect(unlocked).toEqual({ s1: true });

    const updatedTools = applyBatchAllowedTools(
      { s3: ['text'] },
      ['s1', 's2'],
      ['line', 'tick']
    );
    expect(updatedTools).toEqual({
      s1: ['line', 'tick'],
      s2: ['line', 'tick'],
      s3: ['text'],
    });

    const resetTools = applyBatchAllowedTools(updatedTools, ['s1', 's3'], null);
    expect(resetTools).toEqual({
      s2: ['line', 'tick'],
    });
  });
});
