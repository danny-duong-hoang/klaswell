import { describe, expect, it } from 'vitest';
import {
  ALL_WORKSHEET_TOOLS,
  normalizeAllowedTools,
  pickFallbackTool,
  resolveEffectiveToolScope,
  sanitizeAllowedToolsByStudent,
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
});
