import { describe, expect, it } from 'vitest';
import {
  COLOUR_PALETTE,
  DEFAULT_APP_SETTINGS,
  ENGINE_PRESETS,
  toNaturalSize,
} from '../constants';
import {
  clampPointToWorksheet,
  clientToNaturalPoint,
  constrainPointToAxis,
  getTickPoints,
} from '../utils/canvasRender';
import {
  EMPTY_WORK_SNAPSHOT,
  mergeRemoteSnapshotProtectingLocal,
} from '../hooks/useWorkHistory';

describe('Listen, Colour & Write core logic', () => {
  it('defines expected default settings for layout and canvas shortcuts', () => {
    expect(DEFAULT_APP_SETTINGS).toEqual({
      verticalPalette: false,
      singleLineRibbon: false,
      compactPalette: true,
      collapsiblePalette: false,
      ctrlWheelZoom: true,
      spacebarPan: true,
      shiftAxisLock: true,
      silentStudentInspection: true,
      showLiveCursors: true,
      toastDurationSec: 3,
      gamificationEffects: true,
    });
  });

  it('locks movement strictly horizontally or vertically when Shift axis-lock is active', () => {
    const anchor = { x: 100, y: 200 };

    // Initial horizontal dominance -> locks to X axis (y stays fixed at 200)
    const horiz = constrainPointToAxis(anchor, { x: 260, y: 245 }, null);
    expect(horiz.axis).toBe('x');
    expect(horiz.point).toEqual({ x: 260, y: 200 });

    // Once locked to X axis, even huge vertical drift keeps y strictly at 200
    const stayedHoriz = constrainPointToAxis(anchor, { x: 110, y: 480 }, horiz.axis);
    expect(stayedHoriz.axis).toBe('x');
    expect(stayedHoriz.point).toEqual({ x: 110, y: 200 });

    // Initial vertical dominance -> locks to Y axis (x stays fixed at 100)
    const vert = constrainPointToAxis(anchor, { x: 130, y: 390 }, null);
    expect(vert.axis).toBe('y');
    expect(vert.point).toEqual({ x: 100, y: 390 });

    // Once locked to Y axis, even huge horizontal drift keeps x strictly at 100
    const stayedVert = constrainPointToAxis(anchor, { x: 450, y: 215 }, vert.axis);
    expect(stayedVert.axis).toBe('y');
    expect(stayedVert.point).toEqual({ x: 100, y: 215 });
  });

  it('configures all 5 task engine presets with valid default tools', () => {
    const presetIds = [
      'all',
      'draw-lines',
      'write-fill',
      'tick-circle',
      'colour-write',
    ] as const;
    for (const id of presetIds) {
      const preset = ENGINE_PRESETS[id];
      expect(preset.tools).toContain(preset.defaultTool);
      expect(preset.tools).toContain('pan');
    }
    expect(ENGINE_PRESETS.all.tools).toContain('note');
  });

  it('computes checkmark tick polyline points centered around stamp coordinates', () => {
    const [p1, p2, p3] = getTickPoints({ cx: 200, cy: 300, rx: 20, ry: 20 });
    expect(p1.x).toBeLessThan(p2.x);
    expect(p2.x).toBeLessThan(p3.x);
    expect(p2.y).toBeGreaterThan(p1.y);
    expect(p3.y).toBeLessThan(p2.y);
  });
  it('includes all 10 required colours with semi-transparent opacity', () => {
    const requiredIds = [
      'red',
      'blue',
      'green',
      'yellow',
      'orange',
      'purple',
      'pink',
      'brown',
      'black',
      'grey',
    ];
    const paletteIds = COLOUR_PALETTE.map((c) => c.id);
    for (const req of requiredIds) {
      expect(paletteIds).toContain(req);
    }
    for (const col of COLOUR_PALETTE) {
      expect(col.opacity).toBeGreaterThan(0.35);
      expect(col.opacity).toBeLessThan(0.65);
    }
  });

  it('maps client coordinates accurately to natural worksheet coordinates across zoom levels', () => {
    const naturalWidth = 1000;
    const naturalHeight = 1400;

    // At 0.5x zoom (500x700 display box)
    const rectHalf = { left: 100, top: 80, width: 500, height: 700 };
    const ptHalf = clientToNaturalPoint(350, 430, rectHalf, naturalWidth, naturalHeight);
    expect(ptHalf.x).toBeCloseTo(500, 3);
    expect(ptHalf.y).toBeCloseTo(700, 3);

    // At 2.0x zoom (2000x2800 display box scrolled negatively)
    const rectDouble = { left: -400, top: -600, width: 2000, height: 2800 };
    const ptDouble = clientToNaturalPoint(600, 800, rectDouble, naturalWidth, naturalHeight);
    expect(ptDouble.x).toBeCloseTo(500, 3);
    expect(ptDouble.y).toBeCloseTo(700, 3);
  });

  it('clamps out-of-bounds coordinates safely to worksheet edges', () => {
    expect(clampPointToWorksheet({ x: -25, y: 1900 }, 1000, 1400)).toEqual({
      x: 0,
      y: 1400,
    });
  });

  it('scales brush and text sizes proportionally to worksheet natural resolution', () => {
    const lowRes = toNaturalSize(20, 900, 1200);
    const highRes = toNaturalSize(20, 1800, 2400);
    expect(highRes).toBeCloseTo(lowRes * 2, 1);
  });

  it('preserves actively edited text and uncommitted local work when delayed remote snapshots arrive', () => {
    const localSnapshot = {
      ...EMPTY_WORK_SNAPSHOT,
      texts: [
        {
          id: 'text-active',
          x: 100,
          y: 200,
          text: 'The quick brown fox',
          fontSize: 24,
          color: '#1d4ed8',
        },
        {
          id: 'text-just-finished',
          x: 100,
          y: 260,
          text: 'Second line',
          fontSize: 24,
          color: '#1d4ed8',
        },
      ],
    };

    // Delayed remote snapshot arrives from peer who drew a line but hasn't received local texts yet
    const staleRemoteSnapshot = {
      ...EMPTY_WORK_SNAPSHOT,
      lines: [
        {
          id: 'line-remote',
          x1: 10,
          y1: 10,
          x2: 200,
          y2: 200,
          color: '#dc2626',
          strokeWidth: 4,
        },
      ],
      texts: [
        {
          id: 'text-active',
          x: 100,
          y: 200,
          text: 'The qui', // Older server text before recent keystrokes!
          fontSize: 24,
          color: '#1d4ed8',
        },
      ],
    };

    const merged = mergeRemoteSnapshotProtectingLocal(
      localSnapshot,
      staleRemoteSnapshot,
      {
        activeTextId: 'text-active',
        hasPendingLocalSync: true,
        lastSyncedSnapshot: {
          ...EMPTY_WORK_SNAPSHOT,
          texts: [
            {
              id: 'text-active',
              x: 100,
              y: 200,
              text: 'The qui',
              fontSize: 24,
              color: '#1d4ed8',
            },
          ],
        },
      }
    );

    // Remote line is merged in cleanly
    expect(merged.lines).toHaveLength(1);
    expect(merged.lines[0].id).toBe('line-remote');
    // Actively edited text keeps full local characters rather than rewinding
    expect(merged.texts.find((t) => t.id === 'text-active')?.text).toBe(
      'The quick brown fox'
    );
    // Un-uploaded newly created text is not wiped out
    expect(merged.texts.find((t) => t.id === 'text-just-finished')?.text).toBe(
      'Second line'
    );
  });
});
