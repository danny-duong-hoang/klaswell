import type { TextAlign, TextColorSpan } from '../types';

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

export interface TextColorSegment {
  start: number;
  end: number;
  text: string;
  color: string;
}

export interface WrappedTextRange {
  start: number;
  end: number;
  text: string;
}

/**
 * Normalizes inline colour spans so they stay in bounds, sorted, non-overlapping,
 * and merged where adjacent colours match. Spans matching `baseColor` are omitted.
 */
export function normalizeTextColorSpans(
  spans: TextColorSpan[] | undefined,
  textLength: number,
  baseColor: string
): TextColorSpan[] | undefined {
  if (!spans || spans.length === 0 || textLength <= 0) {
    return undefined;
  }

  const baseNorm = baseColor.trim().toLowerCase();
  const valid = spans
    .filter(
      (s) =>
        s &&
        typeof s.start === 'number' &&
        typeof s.end === 'number' &&
        Number.isFinite(s.start) &&
        Number.isFinite(s.end) &&
        typeof s.color === 'string' &&
        s.color.trim().length > 0
    )
    .map((s) => ({
      start: Math.max(0, Math.min(textLength, Math.trunc(s.start))),
      end: Math.max(0, Math.min(textLength, Math.trunc(s.end))),
      color: s.color.trim(),
    }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  if (valid.length === 0) return undefined;

  // Flatten overlaps in input order (later spans overwrite earlier parts if any)
  const resolved: TextColorSpan[] = [];
  for (const next of valid) {
    const updated: TextColorSpan[] = [];
    for (const existing of resolved) {
      if (existing.end <= next.start || existing.start >= next.end) {
        updated.push(existing);
        continue;
      }
      if (existing.start < next.start) {
        updated.push({
          start: existing.start,
          end: next.start,
          color: existing.color,
        });
      }
      if (existing.end > next.end) {
        updated.push({
          start: next.end,
          end: existing.end,
          color: existing.color,
        });
      }
    }
    updated.push(next);
    resolved.length = 0;
    resolved.push(...updated.sort((a, b) => a.start - b.start));
  }

  const merged: TextColorSpan[] = [];
  for (const span of resolved) {
    if (span.color.toLowerCase() === baseNorm) continue;
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.end === span.start &&
      prev.color.toLowerCase() === span.color.toLowerCase()
    ) {
      prev.end = span.end;
    } else {
      merged.push({ ...span });
    }
  }

  return merged.length > 0 ? merged : undefined;
}

/**
 * Resolves the effective colour at a UTF-16 character index (or right before cursor).
 */
export function getColorAtTextOffset(
  textLength: number,
  baseColor: string,
  colorSpans: TextColorSpan[] | undefined,
  offset: number
): string {
  const normalized = normalizeTextColorSpans(colorSpans, textLength, baseColor);
  if (!normalized || textLength <= 0) return baseColor;
  const clamped = Math.max(0, Math.min(textLength, offset));
  const probeIdx = clamped > 0 ? clamped - 1 : 0;
  const match = normalized.find(
    (s) => probeIdx >= s.start && probeIdx < s.end
  );
  return match?.color ?? baseColor;
}

/**
 * Applies a colour override to `[rangeStart, rangeEnd)` inside `text`,
 * splitting any intersecting spans and keeping everything else intact.
 */
export function applyColorToTextRange(
  text: string,
  prevSpans: TextColorSpan[] | undefined,
  baseColor: string,
  rangeStart: number,
  rangeEnd: number,
  nextColor: string
): TextColorSpan[] | undefined {
  const start = Math.max(0, Math.min(text.length, Math.trunc(rangeStart)));
  const end = Math.max(0, Math.min(text.length, Math.trunc(rangeEnd)));
  if (end <= start) {
    return normalizeTextColorSpans(prevSpans, text.length, baseColor);
  }

  const normalizedPrev =
    normalizeTextColorSpans(prevSpans, text.length, baseColor) ?? [];
  const nextList: TextColorSpan[] = [];

  for (const span of normalizedPrev) {
    if (span.end <= start || span.start >= end) {
      nextList.push(span);
      continue;
    }
    if (span.start < start) {
      nextList.push({ start: span.start, end: start, color: span.color });
    }
    if (span.end > end) {
      nextList.push({ start: end, end: span.end, color: span.color });
    }
  }

  nextList.push({ start, end, color: nextColor });
  return normalizeTextColorSpans(nextList, text.length, baseColor);
}

/**
 * Shifts and preserves inline colour spans across arbitrary text edits
 * (typing, deletion, selection replacement, paste, IME composition).
 */
export function shiftTextColorSpansOnEdit(
  prevText: string,
  nextText: string,
  prevSpans: TextColorSpan[] | undefined,
  baseColor: string,
  insertedColor?: string | null
): TextColorSpan[] | undefined {
  if (nextText.length === 0) return undefined;
  if (prevText === nextText) {
    return normalizeTextColorSpans(prevSpans, nextText.length, baseColor);
  }

  const normalizedPrev =
    normalizeTextColorSpans(prevSpans, prevText.length, baseColor) ?? [];
  if (normalizedPrev.length === 0 && !insertedColor) {
    return undefined;
  }

  let prefixLen = 0;
  const minLen = Math.min(prevText.length, nextText.length);
  while (prefixLen < minLen && prevText[prefixLen] === nextText[prefixLen]) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    prevText[prevText.length - 1 - suffixLen] ===
      nextText[nextText.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const prevDelEnd = prevText.length - suffixLen;
  const delta = nextText.length - prevText.length;
  const insertedEnd = nextText.length - suffixLen;

  const shifted: TextColorSpan[] = [];

  for (const span of normalizedPrev) {
    if (span.end <= prefixLen) {
      shifted.push(span);
      continue;
    }
    if (span.start >= prevDelEnd) {
      shifted.push({
        start: span.start + delta,
        end: span.end + delta,
        color: span.color,
      });
      continue;
    }
    if (span.start < prefixLen) {
      shifted.push({
        start: span.start,
        end: prefixLen,
        color: span.color,
      });
    }
    if (span.end > prevDelEnd) {
      shifted.push({
        start: prevDelEnd + delta,
        end: span.end + delta,
        color: span.color,
      });
    }
  }

  if (insertedEnd > prefixLen) {
    const resolvedInsertedColor =
      insertedColor ??
      (prefixLen < prevDelEnd
        ? getColorAtTextOffset(
            prevText.length,
            baseColor,
            normalizedPrev,
            prefixLen + 1
          )
        : prefixLen > 0
          ? getColorAtTextOffset(
              prevText.length,
              baseColor,
              normalizedPrev,
              prefixLen
            )
          : baseColor);
    if (resolvedInsertedColor.toLowerCase() !== baseColor.toLowerCase()) {
      shifted.push({
        start: prefixLen,
        end: insertedEnd,
        color: resolvedInsertedColor,
      });
    }
  }

  return normalizeTextColorSpans(shifted, nextText.length, baseColor);
}

/**
 * Splits `text` into contiguous non-overlapping colour segments covering `[0, text.length)`.
 */
export function getTextColorSegments(
  text: string,
  baseColor: string,
  colorSpans?: TextColorSpan[]
): TextColorSegment[] {
  if (text.length === 0) return [];
  const normalized = normalizeTextColorSpans(colorSpans, text.length, baseColor);
  if (!normalized) {
    return [{ start: 0, end: text.length, text, color: baseColor }];
  }

  const segments: TextColorSegment[] = [];
  let cursor = 0;
  for (const span of normalized) {
    if (span.start > cursor) {
      segments.push({
        start: cursor,
        end: span.start,
        text: text.slice(cursor, span.start),
        color: baseColor,
      });
    }
    segments.push({
      start: span.start,
      end: span.end,
      text: text.slice(span.start, span.end),
      color: span.color,
    });
    cursor = span.end;
  }
  if (cursor < text.length) {
    segments.push({
      start: cursor,
      end: text.length,
      text: text.slice(cursor),
      color: baseColor,
    });
  }
  return segments;
}

/**
 * Slices precomputed colour segments to an arbitrary `[rangeStart, rangeEnd)` line slice.
 */
export function sliceSegmentsForRange(
  segments: TextColorSegment[],
  rangeStart: number,
  rangeEnd: number
): Array<{ text: string; color: string }> {
  if (rangeEnd <= rangeStart) return [];
  const sliced: Array<{ text: string; color: string }> = [];
  for (const seg of segments) {
    if (seg.end <= rangeStart) continue;
    if (seg.start >= rangeEnd) break;
    const s = Math.max(seg.start, rangeStart);
    const e = Math.min(seg.end, rangeEnd);
    if (e > s) {
      sliced.push({
        text: seg.text.slice(s - seg.start, e - seg.start),
        color: seg.color,
      });
    }
  }
  return sliced;
}

/**
 * Wraps multi-line text while preserving exact `[start, end)` UTF-16 ranges into the source string.
 */
export function wrapTextRangesToWidth(
  text: string,
  maxWidth: number,
  measureWidth: (candidate: string) => number
): WrappedTextRange[] {
  const output: WrappedTextRange[] = [];
  let paraStart = 0;

  while (paraStart <= text.length) {
    const nlIdx = text.indexOf('\n', paraStart);
    const paraEnd = nlIdx === -1 ? text.length : nlIdx;
    const paragraph = text.slice(paraStart, paraEnd);

    if (!Number.isFinite(maxWidth) || maxWidth <= 0) {
      output.push({ start: paraStart, end: paraEnd, text: paragraph });
    } else if (paragraph.length === 0) {
      output.push({ start: paraStart, end: paraStart, text: '' });
    } else {
      const tokenRegex = /\S+|\s+/g;
      let match: RegExpExecArray | null;
      let currentLine = '';
      let lineStart = paraStart;

      while ((match = tokenRegex.exec(paragraph)) !== null) {
        const token = match[0];
        const tokenStart = paraStart + match.index;
        const isWhitespace = /^\s+$/.test(token);

        if (currentLine.length === 0 && isWhitespace) {
          if (measureWidth(token) <= maxWidth) {
            currentLine = token;
            lineStart = tokenStart;
          }
          continue;
        }

        const candidate = currentLine + token;
        if (measureWidth(candidate) <= maxWidth) {
          if (currentLine.length === 0) {
            lineStart = tokenStart;
          }
          currentLine = candidate;
          continue;
        }

        if (isWhitespace) {
          output.push({
            start: lineStart,
            end: lineStart + currentLine.length,
            text: currentLine,
          });
          currentLine = '';
          continue;
        }

        const trimmed = currentLine.trimEnd();
        if (trimmed.length > 0) {
          output.push({
            start: lineStart,
            end: lineStart + trimmed.length,
            text: trimmed,
          });
          currentLine = '';
        }

        if (measureWidth(token) <= maxWidth) {
          currentLine = token;
          lineStart = tokenStart;
        } else {
          const broken = breakLongToken(token, maxWidth, measureWidth);
          let chunkCursor = tokenStart;
          for (let i = 0; i < broken.length - 1; i++) {
            const chunk = broken[i];
            output.push({
              start: chunkCursor,
              end: chunkCursor + chunk.length,
              text: chunk,
            });
            chunkCursor += chunk.length;
          }
          const lastChunk = broken[broken.length - 1] ?? '';
          currentLine = lastChunk;
          lineStart = chunkCursor;
        }
      }

      output.push({
        start: lineStart,
        end: lineStart + currentLine.length,
        text: currentLine,
      });
    }

    if (nlIdx === -1) break;
    paraStart = nlIdx + 1;
  }

  return output;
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
  return wrapTextRangesToWidth(text, maxWidth, measureWidth).map(
    (entry) => entry.text
  );
}
