import {
  WORKSHEET_FONT_FAMILY,
  WORKSHEET_FONT_WEIGHT,
  WORKSHEET_LINE_HEIGHT,
} from '../constants';
import type {
  LineItem,
  Point,
  StampItem,
  StrokeItem,
  TextItem,
  WorkSnapshot,
  WorksheetPage,
} from '../types';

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
  texts: TextItem[]
): void {
  for (const item of texts) {
    const trimmedCheck = item.text.trim();
    if (!trimmedCheck) continue;

    ctx.save();
    ctx.font = `${WORKSHEET_FONT_WEIGHT} ${item.fontSize}px ${WORKSHEET_FONT_FAMILY}`;
    ctx.fillStyle = item.color;
    ctx.textAlign = item.isLetterBox ? 'center' : 'left';
    ctx.textBaseline = 'alphabetic';

    const lineHeightPx = item.fontSize * WORKSHEET_LINE_HEIGHT;
    const metrics = ctx.measureText('Hg');
    const ascent = metrics.fontBoundingBoxAscent ?? item.fontSize * 0.8;
    const descent = metrics.fontBoundingBoxDescent ?? item.fontSize * 0.2;
    const halfLeading = (lineHeightPx - (ascent + descent)) / 2;

    const lines = item.text.split('\n');
    lines.forEach((line, index) => {
      const baselineY = item.y + index * lineHeightPx + halfLeading + ascent;
      ctx.fillText(line, item.x, baselineY);
    });

    ctx.restore();
  }
}

/**
 * Composites a complete worksheet page (base image + strokes/highlighter/eraser + lines + stamps + texts)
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
  drawTextItemsToCanvas(exportCtx, nonEmptyTexts);

  return exportCanvas;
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
  const firstOrientation =
    first.naturalWidth > first.naturalHeight ? 'landscape' : 'portrait';

  const pdf = new jsPDF({
    orientation: firstOrientation,
    unit: 'px',
    format: [first.naturalWidth, first.naturalHeight],
    hotfixes: ['px_scaling'],
    compress: true,
  });

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (i > 0) {
      const orientation =
        page.naturalWidth > page.naturalHeight ? 'landscape' : 'portrait';
      pdf.addPage([page.naturalWidth, page.naturalHeight], orientation);
    }

    const canvas = renderCompositePageCanvas(
      page.imageElement,
      page.naturalWidth,
      page.naturalHeight,
      getSnapshot(page.id)
    );
    // High-quality JPEG keeps 20+ page exam PDFs compact (~4-8MB instead of 80MB) while staying razor sharp
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(
      dataUrl,
      'JPEG',
      0,
      0,
      page.naturalWidth,
      page.naturalHeight,
      undefined,
      'FAST'
    );
  }

  return pdf.output('blob');
}
