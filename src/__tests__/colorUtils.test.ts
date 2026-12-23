import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CUSTOM_COLOUR_OPACITY,
  EXTENDED_COLOUR_SUGGESTIONS,
  MAX_CUSTOM_COLOUR_OPACITY,
  MAX_RECENT_CUSTOM_COLOURS,
  MIN_CUSTOM_COLOUR_OPACITY,
  buildCustomColourOption,
  computeReadableTextHex,
  getRelativeLuminance,
  hexToRgb,
  hsvToHex,
  isCustomColourOption,
  isVeryDarkColor,
  normalizeHex,
  pushRecentCustomColour,
  rgbToHsv,
} from '../utils/colorUtils';

describe('colorUtils', () => {
  it('normalizes 3-digit and 6-digit hex strings and rejects invalid input', () => {
    expect(normalizeHex('#F0A')).toBe('#ff00aa');
    expect(normalizeHex('14b8a6')).toBe('#14b8a6');
    expect(normalizeHex(' #AABBCC ')).toBe('#aabbcc');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('not-a-color')).toBeNull();
  });

  it('converts between hex, rgb, and hsv consistently', () => {
    const rgb = hexToRgb('#14b8a6');
    expect(rgb).toEqual({ r: 20, g: 184, b: 166 });

    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    const roundTrip = hsvToHex(hsv.h, hsv.s, hsv.v);
    const rtRgb = hexToRgb(roundTrip);
    expect(Math.abs(rtRgb.r - rgb.r)).toBeLessThanOrEqual(3);
    expect(Math.abs(rtRgb.g - rgb.g)).toBeLessThanOrEqual(3);
    expect(Math.abs(rtRgb.b - rgb.b)).toBeLessThanOrEqual(3);
  });

  it('detects very dark colours and darkens overly light textHex for white paper contrast', () => {
    expect(isVeryDarkColor('#0f172a')).toBe(true);
    expect(isVeryDarkColor('#000000')).toBe(true);
    expect(isVeryDarkColor('#facc15')).toBe(false);

    const pastelTextHex = computeReadableTextHex('#fef08a');
    expect(getRelativeLuminance(pastelTextHex)).toBeLessThan(0.5);

    expect(computeReadableTextHex('#14b8a6')).toBe('#14b8a6');
  });

  it('builds valid custom ColourOption with clamped opacity', () => {
    const optDefault = buildCustomColourOption('#38bdf8');
    expect(isCustomColourOption(optDefault)).toBe(true);
    expect(optDefault.swatchHex).toBe('#38bdf8');
    expect(optDefault.strokeHex).toBe('#38bdf8');
    expect(optDefault.opacity).toBe(DEFAULT_CUSTOM_COLOUR_OPACITY);

    const optLow = buildCustomColourOption('#38bdf8', 0.01);
    expect(optLow.opacity).toBe(MIN_CUSTOM_COLOUR_OPACITY);

    const optHigh = buildCustomColourOption('#38bdf8', 1.5);
    expect(optHigh.opacity).toBe(MAX_CUSTOM_COLOUR_OPACITY);
  });

  it('deduplicates and caps recent custom colours list', () => {
    let list = EXTENDED_COLOUR_SUGGESTIONS.slice(0, 8).map((s) =>
      buildCustomColourOption(s.hex, DEFAULT_CUSTOM_COLOUR_OPACITY, s.label)
    );
    let recent: ReturnType<typeof buildCustomColourOption>[] = [];
    for (const item of list) {
      recent = pushRecentCustomColour(recent, item);
    }
    expect(recent).toHaveLength(MAX_RECENT_CUSTOM_COLOURS);
    expect(recent[0].swatchHex).toBe(list[7].swatchHex);

    // Re-selecting an existing colour moves it to the front without duplicating
    const reselected = list[4];
    recent = pushRecentCustomColour(recent, reselected);
    expect(recent).toHaveLength(MAX_RECENT_CUSTOM_COLOURS);
    expect(recent[0].swatchHex).toBe(reselected.swatchHex);
  });
});
