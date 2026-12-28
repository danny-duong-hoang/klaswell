import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEXT_LINE_HEIGHT,
  TEXT_LINE_HEIGHT_PRESETS,
  applyColorToTextRange,
  buildCanvasFont,
  clampTextBoxWidth,
  computeAutoMaxTextBoxWidth,
  getAlignedTextX,
  getColorAtTextOffset,
  getTextColorSegments,
  normalizeTextLineHeight,
  shiftTextColorSpansOnEdit,
  sliceSegmentsForRange,
  wrapTextRangesToWidth,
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

  it('applies, splits, shifts on edit, and wraps inline text color spans cleanly', () => {
    const base = '#ea580c';
    const text = 'dadadsasdads';

    // Color only "asd" at [6, 9)
    let spans = applyColorToTextRange(text, undefined, base, 6, 9, '#dc2626');
    expect(spans).toEqual([{ start: 6, end: 9, color: '#dc2626' }]);

    // Override overlapping [7, 11) with blue
    spans = applyColorToTextRange(text, spans, base, 7, 11, '#2563eb');
    expect(spans).toEqual([
      { start: 6, end: 7, color: '#dc2626' },
      { start: 7, end: 11, color: '#2563eb' },
    ]);

    // Segments cover full text in order
    expect(getTextColorSegments(text, base, spans)).toEqual([
      { start: 0, end: 6, text: 'dadads', color: '#ea580c' },
      { start: 6, end: 7, text: 'a', color: '#dc2626' },
      { start: 7, end: 11, text: 'sdad', color: '#2563eb' },
      { start: 11, end: 12, text: 's', color: '#ea580c' },
    ]);

    // Inserting characters inside red span keeps inserted characters red and shifts later blue span
    const afterInsert = shiftTextColorSpansOnEdit(text, 'dadadsaXXsdads', spans, base);
    expect(afterInsert).toEqual([
      { start: 6, end: 9, color: '#dc2626' },
      { start: 9, end: 13, color: '#2563eb' },
    ]);

    // Deleting part of red span shrinks it cleanly
    const afterDelete = shiftTextColorSpansOnEdit('dadadsaXXsdads', 'dadadsasdads', afterInsert, base);
    expect(afterDelete).toEqual([
      { start: 6, end: 7, color: '#dc2626' },
      { start: 7, end: 11, color: '#2563eb' },
    ]);

    // Typing with explicit activeTypingColor inserts green span at end
    const afterTypedColor = shiftTextColorSpansOnEdit(
      text,
      `${text}!!`,
      afterDelete,
      base,
      '#16a34a'
    );
    expect(afterTypedColor).toEqual([
      { start: 6, end: 7, color: '#dc2626' },
      { start: 7, end: 11, color: '#2563eb' },
      { start: 12, end: 14, color: '#16a34a' },
    ]);
    expect(getColorAtTextOffset(14, base, afterTypedColor, 14)).toBe('#16a34a');

    // Wrapped line ranges preserve exact offsets so multi-line canvas rendering slices colors cleanly
    const multiText = 'hello world again';
    const multiSpans = applyColorToTextRange(multiText, undefined, base, 6, 17, '#dc2626');
    const segs = getTextColorSegments(multiText, base, multiSpans);
    const wrapped = wrapTextRangesToWidth(multiText, 110, monoMeasure);
    expect(wrapped).toEqual([
      { start: 0, end: 11, text: 'hello world' },
      { start: 12, end: 17, text: 'again' },
    ]);
    expect(sliceSegmentsForRange(segs, wrapped[0].start, wrapped[0].end)).toEqual([
      { text: 'hello ', color: base },
      { text: 'world', color: '#dc2626' },
    ]);
    expect(sliceSegmentsForRange(segs, wrapped[1].start, wrapped[1].end)).toEqual([
      { text: 'again', color: '#dc2626' },
    ]);
  });
});
