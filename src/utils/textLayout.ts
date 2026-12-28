import type { TextAlign } from '../types';

export const MIN_TEXT_BOX_WIDTH = 64;
export const DEFAULT_TEXT_LINE_HEIGHT = 1.25;
export const MIN_TEXT_LINE_HEIGHT = 0.8;
export const MAX_TEXT_LINE_HEIGHT = 3.0;
export const TEXT_LINE_HEIGHT_PRESETS = [1.0, 1.15, 1.25, 1.5, 1.75, 2.0] as const;

/**
 * Clamps and normalizes a text box line-height multiplier into [0.8, 3.0],
 * defaulting to 1.25 when unset or invalid.
 */
export function normalizeTextLineHeight(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return DEFAULT_TEXT_LINE_HEIGHT;
  }
  const clamped = Math.max(
    MIN_TEXT_LINE_HEIGHT,
    Math.min(MAX_TEXT_LINE_HEIGHT, raw)
  );
  return Math.round(clamped * 100) / 100;
}

/**
 * Maximum safe natural width when a text box has not been manually resized,
 * ensuring long lines wrap cleanly before overflowing the worksheet's right edge.
 */
export function computeAutoMaxTextBoxWidth(
  x: number,
  naturalWidth: number,
  rightMargin = 16
): number {
  return Math.max(MIN_TEXT_BOX_WIDTH, Math.round(naturalWidth - x - rightMargin));
}

/**
 * Clamps a user-resized text box width so it never shrinks below minWidth
 * or extends past the right edge of the worksheet.
 */
export function clampTextBoxWidth(
  candidateWidth: number,
  x: number,
  naturalWidth: number,
  minWidth = MIN_TEXT_BOX_WIDTH
): number {
  const maxWidth = Math.max(minWidth, Math.round(naturalWidth - x - 8));
  return Math.max(minWidth, Math.min(maxWidth, Math.round(candidateWidth)));
}

/**
 * Computes the horizontal anchor coordinate for Canvas fillText based on boxWidth & alignment.
 */
export function getAlignedTextX(
  x: number,
  boxWidth: number | undefined,
  align: TextAlign | undefined
): number {
  if (boxWidth == null) return x;
  if (align === 'center') return x + boxWidth / 2;
  if (align === 'right') return x + boxWidth;
  return x;
}

/**
 * Builds a CSS/Canvas font string supporting italic formatting.
 */
export function buildCanvasFont(
  fontSize: number,
  fontWeight: number,
  fontFamily: string,
  italic?: boolean
): string {
  return `${italic ? 'italic ' : ''}${fontWeight} ${fontSize}px ${fontFamily}`;
}

function breakLongToken(
  token: string,
  maxWidth: number,
  measureWidth: (text: string) => number
): string[] {
  if (!token) return [''];
  const chunks: string[] = [];
  let current = '';
  for (const ch of token) {
    const next = current + ch;
    if (current.length > 0 && measureWidth(next) > maxWidth) {
      chunks.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

/**
 * Wraps multi-line text to a maximum width while preserving explicit newlines and
 * breaking overly long single words, closely matching CSS `white-space: pre-wrap; overflow-wrap: break-word`.
 */
export function wrapTextToWidth(
  text: string,
  maxWidth: number,
  measureWidth: (candidate: string) => number
): string[] {
  const rawParagraphs = text.split('\n');
  if (!Number.isFinite(maxWidth) || maxWidth <= 0) {
    return rawParagraphs;
  }

  const output: string[] = [];

  for (const paragraph of rawParagraphs) {
    if (paragraph.length === 0) {
      output.push('');
      continue;
    }

    // Tokenize into alternating non-space words and whitespace runs so leading/internal spacing is preserved
    const tokens = paragraph.match(/\S+|\s+/g) ?? [paragraph];
    let currentLine = '';

    for (const token of tokens) {
      const isWhitespace = /^\s+$/.test(token);
      if (currentLine.length === 0 && isWhitespace) {
        // Keep intentional leading spaces on the very first line unless they exceed maxWidth
        if (measureWidth(token) <= maxWidth) {
          currentLine = token;
        }
        continue;
      }

      const candidate = currentLine + token;
      if (measureWidth(candidate) <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (isWhitespace) {
        // Line break consumes overflowing spaces just like CSS pre-wrap
        output.push(currentLine);
        currentLine = '';
        continue;
      }

      if (currentLine.trimEnd().length > 0) {
        output.push(currentLine.trimEnd());
        currentLine = '';
      }

      if (measureWidth(token) <= maxWidth) {
        currentLine = token;
      } else {
        const broken = breakLongToken(token, maxWidth, measureWidth);
        for (let i = 0; i < broken.length - 1; i++) {
          output.push(broken[i]);
        }
        currentLine = broken[broken.length - 1] ?? '';
      }
    }

    output.push(currentLine);
  }

  return output;
}
