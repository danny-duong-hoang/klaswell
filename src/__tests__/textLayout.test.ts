import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEXT_LINE_HEIGHT,
  TEXT_LINE_HEIGHT_PRESETS,
  buildCanvasFont,
  clampTextBoxWidth,
  computeAutoMaxTextBoxWidth,
  getAlignedTextX,
  normalizeTextLineHeight,
  wrapTextToWidth,
} from '../utils/textLayout';

// Deterministic monospace-like mock: each character is 10px wide
const monoMeasure = (s: string) => s.length * 10;

describe('Text box wrap, width clamping & formatting helpers', () => {
  it('computes safe auto max width up to the right edge of the worksheet', () => {
    expect(computeAutoMaxTextBoxWidth(200, 1000)).toBe(784);
    expect(computeAutoMaxTextBoxWidth(960, 1000)).toBe(64); // MIN_TEXT_BOX_WIDTH floor
  });

  it('clamps resized box width between minimum and page right margin', () => {
    expect(clampTextBoxWidth(30, 100, 800, 64)).toBe(64);
    expect(clampTextBoxWidth(900, 100, 800, 64)).toBe(692); // 800 - 100 - 8
    expect(clampTextBoxWidth(245.6, 100, 800, 64)).toBe(246);
  });

  it('computes Canvas fillText X coordinate from alignment and boxWidth', () => {
    expect(getAlignedTextX(100, undefined, 'center')).toBe(100);
    expect(getAlignedTextX(100, 200, 'left')).toBe(100);
    expect(getAlignedTextX(100, 200, 'center')).toBe(200);
    expect(getAlignedTextX(100, 200, 'right')).toBe(300);
  });

  it('builds Canvas font string with optional italic style', () => {
    expect(buildCanvasFont(24, 700, 'Arial, sans-serif', false)).toBe(
      '700 24px Arial, sans-serif'
    );
    expect(buildCanvasFont(24, 700, 'Arial, sans-serif', true)).toBe(
      'italic 700 24px Arial, sans-serif'
    );
  });

  it('wraps words, preserves explicit newlines, and breaks overly long tokens', () => {
    expect(wrapTextToWidth('hello world again', 110, monoMeasure)).toEqual([
      'hello world',
      'again',
    ]);

    expect(wrapTextToWidth('line one\n\nline two words', 80, monoMeasure)).toEqual([
      'line one',
      '',
      'line two',
      'words',
    ]);

    // 13-char single word inside 60px box -> breaks at 6, 6, 1
    expect(wrapTextToWidth('supercalifrag', 60, monoMeasure)).toEqual([
      'superc',
      'alifra',
      'g',
    ]);
  });

  it('normalizes and clamps text lineHeight values safely', () => {
    expect(TEXT_LINE_HEIGHT_PRESETS).toContain(DEFAULT_TEXT_LINE_HEIGHT);
    expect(normalizeTextLineHeight(undefined)).toBe(DEFAULT_TEXT_LINE_HEIGHT);
    expect(normalizeTextLineHeight(Number.NaN)).toBe(DEFAULT_TEXT_LINE_HEIGHT);
    expect(normalizeTextLineHeight(0)).toBe(DEFAULT_TEXT_LINE_HEIGHT);
    expect(normalizeTextLineHeight(-1)).toBe(DEFAULT_TEXT_LINE_HEIGHT);
    expect(normalizeTextLineHeight(0.5)).toBe(0.8);
    expect(normalizeTextLineHeight(5)).toBe(3.0);
    expect(normalizeTextLineHeight(1.349)).toBe(1.35);
    expect(normalizeTextLineHeight(1.5)).toBe(1.5);
  });
});
