import {
  WORKSHEET_FONT_FAMILY,
  WORKSHEET_FONT_WEIGHT,
} from '../constants';
import type {
  LineItem,
  PinNoteItem,
  Point,
  StampItem,
  StrokeItem,
  TextItem,
  WorkSnapshot,
  WorksheetPage,
} from '../types';
import {
  buildAnnotatedParagraphs,
  getAnnotationTargetKey,
  getDocumentTargetText,
} from './readingTextLogic';
import {
  buildCanvasFont,
  computeAutoMaxTextBoxWidth,
  getAlignedTextX,
  getTextColorSegments,
  normalizeTextLineHeight,
  sliceSegmentsForRange,
  wrapTextRangesToWidth,
} from './textLayout';

export type LockedAxis = 'x' | 'y';

/**
 * Constrains `target` relative to `anchor` so movement is strictly horizontal (`y = anchor.y`)
 * or strictly vertical (`x = anchor.x`). If `lockedAxis` is provided, keeps that axis fixed
 * so strokes cannot deviate or flip mid-gesture.
 */
export function constrainPointToAxis(
  anchor: Point,
  target: Point,
  lockedAxis?: LockedAxis | null
): { point: Point; axis: LockedAxis } {
  const axis: LockedAxis =
    lockedAxis ??
    (Math.abs(target.x - anchor.x) >= Math.abs(target.y - anchor.y)
      ? 'x'
      : 'y');

  if (axis === 'x') {
    return {
      point: { x: target.x, y: anchor.y },
      axis: 'x',
    };
  }
  return {
    point: { x: anchor.x, y: target.y },
    axis: 'y',
  };
}

/**
 * Clamps a point into the natural worksheet boundaries [0..naturalWidth, 0..naturalHeight].
 */
export function clampPointToWorksheet(
  pt: Point,
  naturalWidth: number,
  naturalHeight: number
): Point {
  return {
    x: Math.max(0, Math.min(naturalWidth, pt.x)),
    y: Math.max(0, Math.min(naturalHeight, pt.y)),
  };
}

/**
 * Converts client viewport pointer coordinates (mouse/touch/pen) into
 * natural worksheet image coordinates, independent of current zoom or scroll.
 */
export function clientToNaturalPoint(
  clientX: number,
  clientY: number,
  stageRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  naturalWidth: number,
  naturalHeight: number
): Point {
  if (stageRect.width <= 0 || stageRect.height <= 0) {
    return { x: 0, y: 0 };
  }
  const rawX = ((clientX - stageRect.left) / stageRect.width) * naturalWidth;
  const rawY = ((clientY - stageRect.top) / stageRect.height) * naturalHeight;
  return clampPointToWorksheet({ x: rawX, y: rawY }, naturalWidth, naturalHeight);
}

/**
 * Draws a single continuous stroke (colour marker, highlighter, or eraser) onto a 2D canvas.
 */
export function drawSingleStroke(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeItem
): void {
  const { points, lineWidth, tool, color, opacity } = stroke;
  if (points.length === 0) return;

  ctx.save();
  ctx.lineCap = tool === 'highlighter' ? 'butt' : 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineWidth;

  if (tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.fillStyle = 'rgba(0,0,0,1)';
    ctx.lineCap = 'round';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
  }

  if (points.length === 1) {
    ctx.beginPath();
    if (tool === 'highlighter') {
      ctx.fillRect(
        points[0].x - lineWidth / 2,
        points[0].y - lineWidth / 2,
        lineWidth,
        lineWidth
      );
    } else {
      ctx.arc(points[0].x, points[0].y, lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
  } else {
    for (let i = 1; i < points.length - 1; i++) {
      const midX = (points[i].x + points[i + 1].x) / 2;
      const midY = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  ctx.stroke();
  ctx.restore();
}

/**
 * Clears and re-renders a complete ordered list of strokes onto a stroke-only canvas layer.
 */
export function renderStrokesLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: StrokeItem[]
): void {
  ctx.clearRect(0, 0, width, height);
  for (const stroke of strokes) {
    drawSingleStroke(ctx, stroke);
  }
}

/**
 * Renders vector Straight Lines (Draw Lines engine) onto a 2D canvas, matching SVG geometry 1:1.
 */
export function drawLinesToCanvas(
  ctx: CanvasRenderingContext2D,
  lines: LineItem[]
): void {
  for (const line of lines) {
    ctx.save();
    ctx.strokeStyle = line.color;
    ctx.fillStyle = line.color;
    ctx.lineWidth = line.strokeWidth;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(line.x1, line.y1);
    ctx.lineTo(line.x2, line.y2);
    ctx.stroke();

    // Subtle endpoint anchor dots matching the SVG line display
    const dotRadius = line.strokeWidth * 0.85;
    ctx.beginPath();
    ctx.arc(line.x1, line.y1, dotRadius, 0, Math.PI * 2);
    ctx.arc(line.x2, line.y2, dotRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

/**
 * Returns the 3 polyline points of a checkmark (✓) for shared SVG & Canvas 2D rendering.
 */
export function getTickPoints(stamp: Pick<StampItem, 'cx' | 'cy' | 'rx' | 'ry'>): [Point, Point, Point] {
  const { cx, cy, rx, ry } = stamp;
  return [
    { x: cx - rx * 0.72, y: cy + ry * 0.06 },
    { x: cx - rx * 0.16, y: cy + ry * 0.64 },
    { x: cx + rx * 0.80, y: cy - ry * 0.68 },
  ];
}

/**
 * Renders vector Stamps (Tick ✓, Cross ✗, Circle ◯) onto a 2D canvas, matching SVG geometry 1:1.
 */
export function drawStampsToCanvas(
  ctx: CanvasRenderingContext2D,
  stamps: StampItem[]
): void {
  for (const stamp of stamps) {
    ctx.save();
    ctx.strokeStyle = stamp.color;
    ctx.lineWidth = stamp.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stamp.kind === 'tick') {
      const [p1, p2, p3] = getTickPoints(stamp);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.stroke();
    } else if (stamp.kind === 'cross') {
      const dx = stamp.rx * 0.65;
      const dy = stamp.ry * 0.65;
      ctx.beginPath();
      ctx.moveTo(stamp.cx - dx, stamp.cy - dy);
      ctx.lineTo(stamp.cx + dx, stamp.cy + dy);
      ctx.moveTo(stamp.cx + dx, stamp.cy - dy);
      ctx.lineTo(stamp.cx - dx, stamp.cy + dy);
      ctx.stroke();
    } else if (stamp.kind === 'circle') {
      ctx.beginPath();
      ctx.ellipse(
        stamp.cx,
        stamp.cy,
        Math.max(2, stamp.rx),
        Math.max(2, stamp.ry),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    ctx.restore();
  }
}

/**
 * Renders all student text items & letter boxes onto a 2D canvas using CSS line-box metrics.
 */
export function drawTextItemsToCanvas(
  ctx: CanvasRenderingContext2D,
  texts: TextItem[],
  naturalWidth?: number
): void {
  for (const item of texts) {
    const trimmedCheck = item.text.trim();
    if (!trimmedCheck) continue;

    ctx.save();
    ctx.font = buildCanvasFont(
      item.fontSize,
      WORKSHEET_FONT_WEIGHT,
      WORKSHEET_FONT_FAMILY,
      !item.isLetterBox && item.italic
    );
    ctx.fillStyle = item.color;
    const align = item.isLetterBox
      ? 'center'
      : item.boxWidth != null
        ? (item.align ?? 'left')
        : 'left';
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';

    const effectiveLineHeight = normalizeTextLineHeight(item.lineHeight);
    const lineHeightPx = item.fontSize * effectiveLineHeight;
    const metrics = ctx.measureText('Hg');
    const ascent = metrics.fontBoundingBoxAscent ?? item.fontSize * 0.8;
    const descent = metrics.fontBoundingBoxDescent ?? item.fontSize * 0.2;
    const halfLeading = (lineHeightPx - (ascent + descent)) / 2;

    const wrapWidth = item.isLetterBox
      ? Number.POSITIVE_INFINITY
      : item.boxWidth != null
        ? item.boxWidth
        : naturalWidth
          ? computeAutoMaxTextBoxWidth(item.x, naturalWidth)
          : Number.POSITIVE_INFINITY;

    const lineRanges = wrapTextRangesToWidth(
      item.text,
      wrapWidth,
      (s) => ctx.measureText(s).width
    );
    const segments = getTextColorSegments(
      item.text,
      item.color,
      item.colorSpans
    );

    const drawX = item.isLetterBox
      ? item.x
      : getAlignedTextX(item.x, item.boxWidth, align);

    ctx.textAlign = 'left';

    lineRanges.forEach((lineRange, index) => {
      const baselineY = item.y + index * lineHeightPx + halfLeading + ascent;
      const lineW = ctx.measureText(lineRange.text).width;
      const lineStartX =
        align === 'center'
          ? drawX - lineW / 2
          : align === 'right'
            ? drawX - lineW
            : drawX;

      const lineSegs = sliceSegmentsForRange(
        segments,
        lineRange.start,
        lineRange.end
      );
      let drawnPrefix = '';
      for (const seg of lineSegs) {
        const segX = lineStartX + ctx.measureText(drawnPrefix).width;
        const nextPrefix = drawnPrefix + seg.text;
        const segEndX = lineStartX + ctx.measureText(nextPrefix).width;

        ctx.fillStyle = seg.color;
        ctx.fillText(seg.text, segX, baselineY);

        if (!item.isLetterBox && item.underline && seg.text.length > 0) {
          const underlineY = baselineY + Math.max(2, item.fontSize * 0.14);
          ctx.strokeStyle = seg.color;
          ctx.lineWidth = Math.max(1.5, item.fontSize * 0.075);
          ctx.beginPath();
          ctx.moveTo(segX, underlineY);
          ctx.lineTo(segEndX, underlineY);
          ctx.stroke();
        }

        drawnPrefix = nextPrefix;
      }
    });

    ctx.restore();
  }
}

function drawPinNotesToCanvas(
  ctx: CanvasRenderingContext2D,
  naturalWidth: number,
  naturalHeight: number,
  pinNotes: PinNoteItem[]
): void {
  if (pinNotes.length === 0) return;
  const scaleFactor = Math.max(0.85, Math.min(2.2, Math.max(naturalWidth, naturalHeight) / 1000));
  const pillH = Math.round(28 * scaleFactor);
  const fontPx = Math.round(14 * scaleFactor);

  pinNotes.forEach((pin, idx) => {
    const label = pin.evidenceLabel?.trim() || `#${idx + 1}`;
    ctx.save();
    ctx.font = `800 ${fontPx}px ${WORKSHEET_FONT_FAMILY}`;
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(pillH, Math.round(textW + 18 * scaleFactor));
    const cx = Math.max(pillW / 2 + 4, Math.min(naturalWidth - pillW / 2 - 4, pin.x));
    const cy = Math.max(pillH + 4, Math.min(naturalHeight - 4, pin.y));
    const left = cx - pillW / 2;
    const top = cy - pillH;

    ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
    ctx.shadowBlur = 8 * scaleFactor;
    ctx.shadowOffsetY = 2 * scaleFactor;
    ctx.fillStyle = pin.color || '#7c3aed';
    ctx.beginPath();
    ctx.roundRect(left, top, pillW, pillH, 999);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(2, 2.5 * scaleFactor);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, top + pillH / 2 + 1);
    ctx.restore();
  });
}

/**
 * Composites a complete worksheet page (base image + strokes/highlighter/eraser + lines + stamps + texts + pin badges)
 * onto an offscreen full-resolution HTMLCanvasElement.
 */
export function renderCompositePageCanvas(
  imageElement: HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
  snapshot: WorkSnapshot
): HTMLCanvasElement {
  const strokeCanvas = document.createElement('canvas');
  strokeCanvas.width = naturalWidth;
  strokeCanvas.height = naturalHeight;
  const strokeCtx = strokeCanvas.getContext('2d');
  if (!strokeCtx) {
    throw new Error('Could not create 2D context for stroke layer.');
  }
  renderStrokesLayer(strokeCtx, naturalWidth, naturalHeight, snapshot.strokes);

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = naturalWidth;
  exportCanvas.height = naturalHeight;
  const exportCtx = exportCanvas.getContext('2d');
  if (!exportCtx) {
    throw new Error('Could not create 2D context for page export.');
  }

  // 1. Original worksheet image at exact 1:1 natural dimensions
  exportCtx.drawImage(imageElement, 0, 0, naturalWidth, naturalHeight);

  // 2. Student colouring, highlighter & erased stroke layer
  exportCtx.drawImage(strokeCanvas, 0, 0, naturalWidth, naturalHeight);

  // 3. Vector straight lines (Draw Lines engine)
  drawLinesToCanvas(exportCtx, snapshot.lines);

  // 4. Vector stamps (Tick ✓, Cross ✗, Circle ◯)
  drawStampsToCanvas(exportCtx, snapshot.stamps);

  // 5. Student text items & single-letter boxes
  const nonEmptyTexts = snapshot.texts.filter((t) => t.text.trim().length > 0);
  drawTextItemsToCanvas(exportCtx, nonEmptyTexts, naturalWidth);

  // 6. Pin Note markers on raster PDF / image
  const pinNotes = snapshot.pinNotes ?? [];
  drawPinNotesToCanvas(exportCtx, naturalWidth, naturalHeight, pinNotes);

  if (pinNotes.length === 0) {
    return exportCanvas;
  }

  // Append a crisp Pin Notes legend strip at bottom when exporting
  const padX = Math.max(24, Math.round(naturalWidth * 0.04));
  const scaleFactor = Math.max(0.9, Math.min(2, naturalWidth / 1000));
  const titleFontPx = Math.round(18 * scaleFactor);
  const bodyFontPx = Math.round(15 * scaleFactor);
  const lineH = Math.round(24 * scaleFactor);

  exportCtx.font = `500 ${bodyFontPx}px ${WORKSHEET_FONT_FAMILY}`;
  const wrappedEntries: { label: string; color: string; lines: string[] }[] =
    pinNotes.map((pin, idx) => {
      const tag = pin.evidenceLabel?.trim() || `#${idx + 1}`;
      const prefix = pin.term ? `${pin.term}: ` : '';
      return {
        label: tag,
        color: pin.color || '#7c3aed',
        lines: wrapWordsToWidth(
          exportCtx,
          `[${tag}] ${prefix}${pin.note}`,
          naturalWidth - padX * 2
        ),
      };
    });

  const totalFooterLines = wrappedEntries.reduce((acc, e) => acc + e.lines.length, 0);
  const footerHeight = Math.round(
    36 * scaleFactor + titleFontPx + totalFooterLines * lineH + 24 * scaleFactor
  );

  const combinedCanvas = document.createElement('canvas');
  combinedCanvas.width = naturalWidth;
  combinedCanvas.height = naturalHeight + footerHeight;
  const combCtx = combinedCanvas.getContext('2d');
  if (!combCtx) return exportCanvas;

  combCtx.fillStyle = '#ffffff';
  combCtx.fillRect(0, 0, combinedCanvas.width, combinedCanvas.height);
  combCtx.drawImage(exportCanvas, 0, 0);

  let cursorY = naturalHeight + Math.round(18 * scaleFactor);
  combCtx.strokeStyle = '#cbd5e1';
  combCtx.lineWidth = 2;
  combCtx.beginPath();
  combCtx.moveTo(padX, cursorY);
  combCtx.lineTo(naturalWidth - padX, cursorY);
  combCtx.stroke();

  cursorY += Math.round(28 * scaleFactor);
  combCtx.font = `800 ${titleFontPx}px ${WORKSHEET_FONT_FAMILY}`;
  combCtx.fillStyle = '#0f172a';
  combCtx.fillText('Ghi chú đính kèm (Pin Notes):', padX, cursorY);
  cursorY += lineH;

  combCtx.font = `600 ${bodyFontPx}px ${WORKSHEET_FONT_FAMILY}`;
  for (const entry of wrappedEntries) {
    combCtx.fillStyle = '#334155';
    for (const line of entry.lines) {
      combCtx.fillText(line, padX, cursorY);
      cursorY += lineH;
    }
  }

  return combinedCanvas;
}

function wrapWordsToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Renders an interactive Reading / Questions Text page (with highlights, evidence underlines,
 * vocabulary notes, and typed question answers) onto an A4-proportioned export canvas.
 */
export function renderTextPageToCanvas(
  page: WorksheetPage,
  snapshot: WorkSnapshot
): HTMLCanvasElement {
  const doc = page.textDoc ?? {
    kind: 'passage' as const,
    title: page.name,
    body: '',
  };
  const width = page.naturalWidth || 1000;
  const annotations = snapshot.textAnnotations ?? [];
  const answers = snapshot.questionAnswers ?? {};
  const bodyAnnotations = annotations.filter(
    (a) => getAnnotationTargetKey(a) === 'body'
  );
  const paragraphs = buildAnnotatedParagraphs(doc.body, bodyAnnotations);

  // Estimate height dynamically so long passages or Q&A lists never clip
  const estimatedBodyLines = Math.max(
    18,
    Math.ceil(doc.body.length / 65) + paragraphs.length * 1.3
  );
  const questionsCount = doc.questions?.length ?? 0;
  const vocabNotes = annotations.filter(
    (a) => a.kind === 'vocab' && a.note?.trim()
  );
  const dynamicHeight = Math.max(
    page.naturalHeight || 1414,
    240 +
      Math.ceil(estimatedBodyLines * 34) +
      questionsCount * 150 +
      vocabNotes.length * 42
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = dynamicHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create 2D context for text page export.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, dynamicHeight);

  const padX = 64;
  const maxWidth = width - padX * 2;
  let cursorY = 64;

  // Header badge + Title
  ctx.font = `700 14px ${WORKSHEET_FONT_FAMILY}`;
  ctx.fillStyle = '#2563eb';
  ctx.fillText(
    doc.kind === 'questions' ? 'READING QUESTIONS' : 'READING PASSAGE',
    padX,
    cursorY
  );
  cursorY += 34;

  ctx.font = `800 28px ${WORKSHEET_FONT_FAMILY}`;
  ctx.fillStyle = '#0f172a';
  for (const titleLine of wrapWordsToWidth(ctx, doc.title, maxWidth)) {
    ctx.fillText(titleLine, padX, cursorY);
    cursorY += 36;
  }

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, cursorY + 4);
  ctx.lineTo(width - padX, cursorY + 4);
  ctx.stroke();
  cursorY += 36;

  const drawAnnotatedParagraphBlock = (
    targetParagraphs: ReturnType<typeof buildAnnotatedParagraphs>,
    startX: number,
    maxLineRight: number,
    fontSpec: string,
    lineStep: number,
    paraGapAfter: number
  ) => {
    ctx.font = fontSpec;
    for (const para of targetParagraphs) {
      if (para.isEmpty) {
        cursorY += 16;
        continue;
      }
      let cursorX = startX;

      for (const seg of para.segments) {
        const tokens = seg.text.split(/(\s+)/).filter((t) => t.length > 0);
        for (const token of tokens) {
          const isSpace = /^\s+$/.test(token);
          const tokenWidth = ctx.measureText(token).width;
          if (!isSpace && cursorX + tokenWidth > maxLineRight && cursorX > startX) {
            cursorX = startX;
            cursorY += lineStep;
          }
          if (isSpace && cursorX === startX) {
            continue;
          }

          if (seg.highlight) {
            ctx.save();
            ctx.globalAlpha = 0.34;
            ctx.fillStyle = seg.highlight.color;
            ctx.fillRect(cursorX, cursorY - 19, tokenWidth, 25);
            ctx.restore();
          }

          if (seg.underline) {
            ctx.save();
            ctx.strokeStyle = seg.underline.color;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(cursorX, cursorY + 4);
            ctx.lineTo(cursorX + tokenWidth, cursorY + 4);
            ctx.stroke();
            ctx.restore();
          }

          if (seg.vocab) {
            ctx.save();
            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = seg.vocab.color;
            ctx.lineWidth = 2;
            const vocabLineY = seg.underline ? cursorY + 9 : cursorY + 6;
            ctx.beginPath();
            ctx.moveTo(cursorX, vocabLineY);
            ctx.lineTo(cursorX + tokenWidth, vocabLineY);
            ctx.stroke();
            ctx.restore();
          }

          ctx.fillStyle = '#0f172a';
          ctx.font = fontSpec;
          ctx.fillText(token, cursorX, cursorY);
          cursorX += tokenWidth;
        }

        for (const ev of seg.endingEvidence) {
          const label = `[${ev.evidenceLabel}]`;
          ctx.save();
          ctx.font = `700 13px ${WORKSHEET_FONT_FAMILY}`;
          const lw = ctx.measureText(label).width + 6;
          if (cursorX + lw > maxLineRight) {
            cursorX = startX;
            cursorY += lineStep;
          }
          ctx.fillStyle = ev.color;
          ctx.fillText(label, cursorX + 2, cursorY - 4);
          cursorX += lw;
          ctx.restore();
        }
      }

      cursorY += lineStep + paraGapAfter;
    }
  };

  // Body paragraphs with token-level highlights, underlines & badges
  drawAnnotatedParagraphBlock(
    paragraphs,
    padX,
    width - padX,
    `500 20px ${WORKSHEET_FONT_FAMILY}`,
    34,
    10
  );

  // Questions & Student Answers section
  if (doc.questions && doc.questions.length > 0) {
    cursorY += 16;
    for (const q of doc.questions) {
      const qTargetId = `question:${q.id}`;
      const qAnnotations = annotations.filter(
        (a) => getAnnotationTargetKey(a) === qTargetId
      );
      ctx.font = `700 19px ${WORKSHEET_FONT_FAMILY}`;
      ctx.fillStyle = '#1d4ed8';
      const prefix = `${q.numberLabel}. `;
      ctx.fillText(prefix, padX, cursorY);
      const prefixW = ctx.measureText(prefix).width;

      const qParagraphs = buildAnnotatedParagraphs(q.prompt, qAnnotations);
      drawAnnotatedParagraphBlock(
        qParagraphs,
        padX + prefixW,
        width - padX,
        `700 19px ${WORKSHEET_FONT_FAMILY}`,
        28,
        4
      );

      const ansText = (answers[q.id] ?? '').trim() || '(Chưa trả lời)';
      ctx.font = `600 18px ${WORKSHEET_FONT_FAMILY}`;
      const ansLines = wrapWordsToWidth(ctx, ansText, maxWidth - 28);
      const boxHeight = Math.max(48, ansLines.length * 26 + 18);

      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.fillRect(padX, cursorY - 12, maxWidth, boxHeight);
      ctx.strokeRect(padX, cursorY - 12, maxWidth, boxHeight);

      ctx.fillStyle = (answers[q.id] ?? '').trim() ? '#1d4ed8' : '#94a3b8';
      ansLines.forEach((al, idx) => {
        ctx.fillText(al, padX + 14, cursorY + 12 + idx * 26);
      });
      cursorY += boxHeight + 24;
    }
  }

  // Vocabulary Notes glossary footer
  if (vocabNotes.length > 0) {
    cursorY += 18;
    ctx.font = `800 18px ${WORKSHEET_FONT_FAMILY}`;
    ctx.fillStyle = '#1e293b';
    ctx.fillText('Ghi chú từ vựng (Vocabulary Notes):', padX, cursorY);
    cursorY += 28;

    ctx.font = `500 16px ${WORKSHEET_FONT_FAMILY}`;
    for (const v of vocabNotes) {
      const targetKey = getAnnotationTargetKey(v);
      const srcText = getDocumentTargetText(doc, targetKey);
      const word = srcText.slice(v.start, v.end).replace(/\s+/g, ' ').trim();
      const prefix = targetKey.startsWith('question:')
        ? `[${doc.questions?.find((q) => q.id === targetKey.slice('question:'.length))?.numberLabel ?? 'Câu hỏi'}] `
        : '';
      const entryLines = wrapWordsToWidth(
        ctx,
        `• ${prefix}${word}: ${v.note}`,
        maxWidth
      );
      ctx.fillStyle = '#334155';
      for (const el of entryLines) {
        ctx.fillText(el, padX + 8, cursorY);
        cursorY += 24;
      }
    }
  }

  return canvas;
}

export function renderAnyWorksheetPageCanvas(
  page: WorksheetPage,
  snapshot: WorkSnapshot
): HTMLCanvasElement {
  if (page.pageKind === 'text') {
    return renderTextPageToCanvas(page, snapshot);
  }
  return renderCompositePageCanvas(
    page.imageElement,
    page.naturalWidth,
    page.naturalHeight,
    snapshot
  );
}

export async function exportPageToPngBlob(
  page: WorksheetPage,
  snapshot: WorkSnapshot
): Promise<Blob> {
  const exportCanvas = renderAnyWorksheetPageCanvas(page, snapshot);
  return new Promise<Blob>((resolve, reject) => {
    exportCanvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to generate PNG image.'));
      }
    }, 'image/png');
  });
}

/**
 * Exports a single worksheet page to a full-resolution PNG Blob.
 */
export async function exportWorksheetToPngBlob(
  imageElement: HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
  snapshot: WorkSnapshot
): Promise<Blob> {
  const exportCanvas = renderCompositePageCanvas(
    imageElement,
    naturalWidth,
    naturalHeight,
    snapshot
  );

  return new Promise<Blob>((resolve, reject) => {
    exportCanvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to generate PNG image.'));
      }
    }, 'image/png');
  });
}

/**
 * Exports all pages of a multi-page worksheet booklet (with all student work composited)
 * into a single multi-page PDF Blob preserving each page's exact orientation & aspect ratio.
 */
export async function exportAllPagesToPdfBlob(
  pages: WorksheetPage[],
  getSnapshot: (pageId: string) => WorkSnapshot
): Promise<Blob> {
  if (pages.length === 0) {
    throw new Error('No pages to export.');
  }

  const { jsPDF } = await import('jspdf');
  const first = pages[0];
  const firstCanvas = renderAnyWorksheetPageCanvas(
    first,
    getSnapshot(first.id)
  );
  const firstOrientation =
    firstCanvas.width > firstCanvas.height ? 'landscape' : 'portrait';

  const pdf = new jsPDF({
    orientation: firstOrientation,
    unit: 'px',
    format: [firstCanvas.width, firstCanvas.height],
    hotfixes: ['px_scaling'],
    compress: true,
  });

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const canvas =
      i === 0
        ? firstCanvas
        : renderAnyWorksheetPageCanvas(page, getSnapshot(page.id));
    if (i > 0) {
      const orientation =
        canvas.width > canvas.height ? 'landscape' : 'portrait';
      pdf.addPage([canvas.width, canvas.height], orientation);
    }

    // High-quality JPEG keeps 20+ page exam PDFs compact (~4-8MB instead of 80MB) while staying razor sharp
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(
      dataUrl,
      'JPEG',
      0,
      0,
      canvas.width,
      canvas.height,
      undefined,
      'FAST'
    );
  }

  return pdf.output('blob');
}
