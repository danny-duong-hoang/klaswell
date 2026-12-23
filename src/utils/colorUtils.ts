import type { ColourOption } from '../types';

export const RECENT_COLOURS_STORAGE_KEY = 'klaswell_recent_custom_colours_v1';
export const DEFAULT_CUSTOM_COLOUR_OPACITY = 0.48;
export const MIN_CUSTOM_COLOUR_OPACITY = 0.15;
export const MAX_CUSTOM_COLOUR_OPACITY = 0.95;
export const MAX_RECENT_CUSTOM_COLOURS = 6;

export interface SuggestedColourSwatch {
  hex: string;
  label: string;
}

/**
 * Curated extended shades commonly needed for picture colouring exercises
 * (skin tones, pastels, teal, navy, lime, crimson, etc.) that complement
 * the 10-colour quick palette.
 */
export const EXTENDED_COLOUR_SUGGESTIONS: SuggestedColourSwatch[] = [
  { hex: '#fcd5b5', label: 'Kem / Da' },
  { hex: '#fdba74', label: 'Cam đào' },
  { hex: '#bef264', label: 'Xanh cốm' },
  { hex: '#6ee7b7', label: 'Bạc hà' },
  { hex: '#14b8a6', label: 'Xanh ngọc' },
  { hex: '#38bdf8', label: 'Da trời' },
  { hex: '#1e3a8a', label: 'Xanh navy' },
  { hex: '#c084fc', label: 'Tím nhạt' },
  { hex: '#f43f5e', label: 'Hồng sen' },
  { hex: '#991b1b', label: 'Đỏ đô' },
  { hex: '#d97706', label: 'Vàng đất' },
  { hex: '#cbd5e1', label: 'Xám bạc' },
];

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  /** Hue in [0, 360) */
  h: number;
  /** Saturation in [0, 100] */
  s: number;
  /** Value (brightness) in [0, 100] */
  v: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Normalizes a hex string (#RGB or #RRGGBB, with or without '#') into lowercase '#rrggbb'.
 * Returns null if invalid.
 */
export function normalizeHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    const expanded = raw
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    return `#${raw.toLowerCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHex(hex) ?? '#3b82f6';
  const num = parseInt(normalized.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHexByte = (n: number) =>
    clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta > 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : (delta / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h) % 360,
    s: Math.round(s),
    v: Math.round(v),
  };
}

export function hsvToRgb(h: number, s: number, v: number): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const val = clamp(v, 0, 100) / 100;

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hue < 60) {
    r1 = c;
    g1 = x;
  } else if (hue < 120) {
    r1 = x;
    g1 = c;
  } else if (hue < 180) {
    g1 = c;
    b1 = x;
  } else if (hue < 240) {
    g1 = x;
    b1 = c;
  } else if (hue < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

/**
 * Computes WCAG relative luminance in [0, 1].
 */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function isVeryDarkColor(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.08;
}

/**
 * Ensures text/line/stamp strokes remain readable against white worksheet paper
 * by darkening very light/pastel custom shades while keeping saturated colours crisp.
 */
export function computeReadableTextHex(hex: string): string {
  const clean = normalizeHex(hex) ?? '#1d4ed8';
  const lum = getRelativeLuminance(clean);
  if (lum <= 0.56) {
    return clean;
  }
  const { r, g, b } = hexToRgb(clean);
  const hsv = rgbToHsv(r, g, b);
  const darkenedV = Math.min(hsv.v, lum > 0.8 ? 46 : 58);
  const boostedS = hsv.s > 8 ? Math.min(100, Math.round(hsv.s * 1.15)) : hsv.s;
  return hsvToHex(hsv.h, boostedS, darkenedV);
}

export function isCustomColourOption(colour: Pick<ColourOption, 'id'>): boolean {
  return colour.id.startsWith('custom-');
}

/**
 * Builds a complete ColourOption from an arbitrary hex colour and optional marker opacity.
 */
export function buildCustomColourOption(
  hex: string,
  opacity: number = DEFAULT_CUSTOM_COLOUR_OPACITY,
  label?: string
): ColourOption {
  const cleanHex = normalizeHex(hex) ?? '#3b82f6';
  const clampedOpacity = Math.round(
    clamp(opacity, MIN_CUSTOM_COLOUR_OPACITY, MAX_CUSTOM_COLOUR_OPACITY) * 100
  ) / 100;
  const opacityPercent = Math.round(clampedOpacity * 100);

  return {
    id: `custom-${cleanHex.slice(1)}-${opacityPercent}`,
    label: label?.trim() || cleanHex.toUpperCase(),
    strokeHex: cleanHex,
    opacity: clampedOpacity,
    swatchHex: cleanHex,
    textHex: computeReadableTextHex(cleanHex),
  };
}

export function pushRecentCustomColour(
  existing: ColourOption[],
  colour: ColourOption,
  maxItems: number = MAX_RECENT_CUSTOM_COLOURS
): ColourOption[] {
  const targetHex = (normalizeHex(colour.swatchHex) ?? colour.swatchHex).toLowerCase();
  const normalizedColour: ColourOption = {
    ...colour,
    swatchHex: targetHex,
    strokeHex: (normalizeHex(colour.strokeHex) ?? targetHex).toLowerCase(),
  };
  const filtered = existing.filter(
    (item) =>
      (normalizeHex(item.swatchHex) ?? item.swatchHex).toLowerCase() !==
      targetHex
  );
  return [normalizedColour, ...filtered].slice(0, maxItems);
}

export function loadRecentCustomColours(): ColourOption[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_COLOURS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ColourOption[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.swatchHex === 'string' &&
        normalizeHex(item.swatchHex)
      ) {
        const opacity =
          typeof item.opacity === 'number'
            ? item.opacity
            : DEFAULT_CUSTOM_COLOUR_OPACITY;
        const label = typeof item.label === 'string' ? item.label : undefined;
        valid.push(buildCustomColourOption(item.swatchHex, opacity, label));
      }
      if (valid.length >= MAX_RECENT_CUSTOM_COLOURS) break;
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveRecentCustomColours(colours: ColourOption[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      RECENT_COLOURS_STORAGE_KEY,
      JSON.stringify(colours.slice(0, MAX_RECENT_CUSTOM_COLOURS))
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}
