import type {
  ReadingQuestionItem,
  ReadingTextDocument,
  TextAnnotationItem,
  WorksheetPage,
} from '../types';

export const TEXT_PAGE_CONTENT_TYPE = 'application/vnd.klaswell.text+json';
export const TEXT_PAGE_NATURAL_WIDTH = 1000;
export const TEXT_PAGE_NATURAL_HEIGHT = 1414;

const TRANSPARENT_1X1_DATA_URL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

let cachedPlaceholderImg: HTMLImageElement | null = null;

export function getPlaceholderImageElement(): HTMLImageElement {
  if (cachedPlaceholderImg) return cachedPlaceholderImg;
  if (typeof Image !== 'undefined') {
    const img = new Image(1, 1);
    img.src = TRANSPARENT_1X1_DATA_URL;
    cachedPlaceholderImg = img;
    return img;
  }
  return {} as HTMLImageElement;
}

export function normalizeReadingBody(raw: string): string {
  return raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function createTextWorksheetPage(params: {
  id?: string;
  sourcePageNumber: number;
  textDoc: ReadingTextDocument;
}): WorksheetPage {
  const normalizedDoc: ReadingTextDocument = {
    ...params.textDoc,
    title:
      params.textDoc.title.trim() ||
      (params.textDoc.kind === 'questions' ? 'Câu hỏi đọc hiểu' : 'Bài đọc'),
    body: normalizeReadingBody(params.textDoc.body),
    questions: params.textDoc.questions?.map((q, idx) => ({
      id: q.id || `q-${idx + 1}`,
      numberLabel: q.numberLabel.trim() || `Q${idx + 1}`,
      prompt: q.prompt.trim(),
    })),
  };

  const id =
    params.id ||
    `txt-page-${params.sourcePageNumber}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;

  return {
    id,
    name: normalizedDoc.title,
    url: TRANSPARENT_1X1_DATA_URL,
    naturalWidth: TEXT_PAGE_NATURAL_WIDTH,
    naturalHeight: TEXT_PAGE_NATURAL_HEIGHT,
    imageElement: getPlaceholderImageElement(),
    sourcePageNumber: params.sourcePageNumber,
    enginePreset: 'all',
    pageKind: 'text',
    textDoc: normalizedDoc,
  };
}

export function parseQuestionsFromLines(rawLines: string): ReadingQuestionItem[] {
  const lines = normalizeReadingBody(rawLines)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  return lines.map((line, index) => {
    const match = line.match(/^(?:Q|Câu\s*)?(\d+)[.):\-\s]+(.*)$/i);
    const num = match ? match[1] : String(index + 1);
    const prompt = match && match[2].trim() ? match[2].trim() : line;
    return {
      id: `q-${index + 1}-${Date.now().toString(36)}`,
      numberLabel: `Q${num}`,
      prompt,
    };
  });
}

/**
 * Trims leading/trailing newlines and pure-newline selections so annotations always
 * anchor to visible characters within paragraphs.
 */
export function trimSelectionOffsets(
  body: string,
  rawStart: number,
  rawEnd: number
): { start: number; end: number } | null {
  let start = Math.max(0, Math.min(body.length, Math.min(rawStart, rawEnd)));
  let end = Math.max(0, Math.min(body.length, Math.max(rawStart, rawEnd)));

  while (start < end && (body[start] === '\n' || body[start] === '\r')) {
    start += 1;
  }
  while (end > start && (body[end - 1] === '\n' || body[end - 1] === '\r')) {
    end -= 1;
  }
  if (end <= start) return null;
  if (body.slice(start, end).trim().length === 0) return null;
  return { start, end };
}

export interface AnnotatedTextSegment {
  start: number;
  end: number;
  text: string;
  highlight: TextAnnotationItem | null;
  underline: TextAnnotationItem | null;
  vocab: TextAnnotationItem | null;
  /** Annotations whose visible span finishes right at `end` (for rendering Q1 / vocab badges) */
  endingEvidence: TextAnnotationItem[];
  endingVocab: TextAnnotationItem[];
  allAnnotations: TextAnnotationItem[];
}

export interface AnnotatedParagraph {
  index: number;
  start: number;
  end: number;
  isEmpty: boolean;
  segments: AnnotatedTextSegment[];
}

/**
 * Splits `body` into paragraphs and exact non-overlapping character segments with all active
 * highlight, evidence-underline, and vocabulary-note annotations resolved.
 */
export function buildAnnotatedParagraphs(
  rawBody: string,
  annotations: TextAnnotationItem[]
): AnnotatedParagraph[] {
  const body = normalizeReadingBody(rawBody);
  const validAnnotations = annotations
    .map((ann) => {
      const trimmed = trimSelectionOffsets(body, ann.start, ann.end);
      if (!trimmed) return null;
      return {
        ...ann,
        start: trimmed.start,
        end: trimmed.end,
      };
    })
    .filter((a): a is TextAnnotationItem => a !== null);

  const paragraphs: AnnotatedParagraph[] = [];
  const rawLines = body.split('\n');
  let cursor = 0;

  for (let pIdx = 0; pIdx < rawLines.length; pIdx++) {
    const lineText = rawLines[pIdx];
    const paraStart = cursor;
    const paraEnd = cursor + lineText.length;
    cursor = paraEnd + 1; // Advance past '\n'

    if (lineText.length === 0) {
      paragraphs.push({
        index: pIdx,
        start: paraStart,
        end: paraEnd,
        isEmpty: true,
        segments: [],
      });
      continue;
    }

    const boundarySet = new Set<number>([paraStart, paraEnd]);
    for (const ann of validAnnotations) {
      if (ann.end <= paraStart || ann.start >= paraEnd) continue;
      boundarySet.add(Math.max(paraStart, ann.start));
      boundarySet.add(Math.min(paraEnd, ann.end));
    }

    const sortedPoints = Array.from(boundarySet).sort((a, b) => a - b);
    const segments: AnnotatedTextSegment[] = [];

    for (let i = 0; i < sortedPoints.length - 1; i++) {
      const segStart = sortedPoints[i];
      const segEnd = sortedPoints[i + 1];
      if (segEnd <= segStart) continue;

      const covering = validAnnotations.filter(
        (ann) => ann.start <= segStart && ann.end >= segEnd
      );

      let highlight: TextAnnotationItem | null = null;
      let underline: TextAnnotationItem | null = null;
      let vocab: TextAnnotationItem | null = null;

      for (const ann of covering) {
        if (ann.kind === 'highlight') highlight = ann;
        else if (ann.kind === 'underline') underline = ann;
        else if (ann.kind === 'vocab') vocab = ann;
      }

      const endingEvidence = covering.filter(
        (ann) =>
          Boolean(ann.evidenceLabel?.trim()) &&
          Math.min(paraEnd, ann.end) === segEnd &&
          ann.end <= paraEnd
      );

      const endingVocab = covering.filter(
        (ann) =>
          ann.kind === 'vocab' &&
          Math.min(paraEnd, ann.end) === segEnd &&
          ann.end <= paraEnd
      );

      segments.push({
        start: segStart,
        end: segEnd,
        text: body.slice(segStart, segEnd),
        highlight,
        underline,
        vocab,
        endingEvidence,
        endingVocab,
        allAnnotations: covering,
      });
    }

    paragraphs.push({
      index: pIdx,
      start: paraStart,
      end: paraEnd,
      isEmpty: false,
      segments,
    });
  }

  return paragraphs;
}

/**
 * Returns the normalized annotation target key ('body' or 'question:<id>').
 */
export function getAnnotationTargetKey(
  ann: Pick<TextAnnotationItem, 'targetId'>
): string {
  return ann.targetId && ann.targetId.trim() ? ann.targetId : 'body';
}

/**
 * Resolves the source text string corresponding to `targetId` inside a `ReadingTextDocument`.
 */
export function getDocumentTargetText(
  doc: ReadingTextDocument,
  targetId?: string
): string {
  const key = targetId && targetId.trim() ? targetId : 'body';
  if (key.startsWith('question:')) {
    const qId = key.slice('question:'.length);
    const match = doc.questions?.find((q) => q.id === qId);
    return match?.prompt ?? '';
  }
  return doc.body;
}

/**
 * Upserts a text annotation cleanly: if an annotation with the same `targetId` + `kind` already
 * has the exact same `[start, end]` range (or matches `incoming.id`), updates it in-place rather
 * than stacking duplicates.
 */
export function upsertTextAnnotation(
  existing: TextAnnotationItem[],
  incoming: TextAnnotationItem
): TextAnnotationItem[] {
  const incomingTarget = getAnnotationTargetKey(incoming);
  const sameIdIndex = existing.findIndex((a) => a.id === incoming.id);
  if (sameIdIndex >= 0) {
    return existing.map((item, idx) =>
      idx === sameIdIndex ? incoming : item
    );
  }
  const sameSlotIndex = existing.findIndex(
    (a) =>
      getAnnotationTargetKey(a) === incomingTarget &&
      a.kind === incoming.kind &&
      a.start === incoming.start &&
      a.end === incoming.end
  );
  if (sameSlotIndex >= 0) {
    return existing.map((item, idx) =>
      idx === sameSlotIndex ? { ...incoming, id: item.id } : item
    );
  }
  return [...existing, incoming];
}

/**
 * Maps a DOM Selection `Range` inside `containerEl` back to exact global `[start, end]`
 * character offsets in `textDoc.body`, ignoring badge elements marked `data-ignore-offset="true"`.
 */
export function resolveDomRangeToBodyOffsets(
  containerEl: HTMLElement,
  range: Range
): { start: number; end: number } | null {
  if (range.collapsed) return null;
  if (
    !containerEl.contains(range.commonAncestorContainer) &&
    range.commonAncestorContainer !== containerEl
  ) {
    return null;
  }

  const walker = document.createTreeWalker(containerEl, NodeFilter.SHOW_TEXT);
  let minOffset = Number.POSITIVE_INFINITY;
  let maxOffset = -1;

  let currentNode = walker.nextNode();
  while (currentNode) {
    const textNode = currentNode as Text;
    const parentEl = textNode.parentElement;
    if (
      parentEl &&
      !parentEl.closest('[data-ignore-offset="true"]')
    ) {
      const spanEl = parentEl.closest<HTMLElement>('[data-char-start]');
      if (spanEl && range.intersectsNode(textNode)) {
        const baseStart = Number.parseInt(
          spanEl.dataset.charStart || '0',
          10
        );
        const nodeLen = textNode.nodeValue?.length ?? 0;

        let localStart = 0;
        let localEnd = nodeLen;

        if (range.startContainer === textNode) {
          localStart = range.startOffset;
        } else {
          try {
            if (range.comparePoint(textNode, 0) < 0) {
              // Range starts after index 0 of this textNode
              for (let i = 0; i <= nodeLen; i++) {
                if (range.comparePoint(textNode, i) >= 0) {
                  localStart = i;
                  break;
                }
              }
            }
          } catch {
            localStart = 0;
          }
        }

        if (range.endContainer === textNode) {
          localEnd = range.endOffset;
        } else {
          try {
            if (range.comparePoint(textNode, nodeLen) > 0) {
              // Range ends before nodeLen of this textNode
              for (let i = nodeLen; i >= 0; i--) {
                if (range.comparePoint(textNode, i) <= 0) {
                  localEnd = i;
                  break;
                }
              }
            }
          } catch {
            localEnd = nodeLen;
          }
        }

        if (localEnd > localStart) {
          minOffset = Math.min(minOffset, baseStart + localStart);
          maxOffset = Math.max(maxOffset, baseStart + localEnd);
        }
      }
    }
    currentNode = walker.nextNode();
  }

  if (!Number.isFinite(minOffset) || maxOffset <= minOffset) {
    return null;
  }
  return { start: minOffset, end: maxOffset };
}

export const SAMPLE_READING_PASSAGE = {
  title: 'Reading: The Rainforest Explorer',
  body: `Last summer, Dr. Maya Lin travelled deep into the Amazon rainforest with a small team of young scientists. Every morning before sunrise, they climbed forty metres up into the tall canopy to listen to rare tropical birds and record the changing temperature of the leaves.\n\nOn their fourth day, Maya noticed a bright blue frog resting inside a giant bromeliad plant. Unlike common tree frogs, this tiny creature stayed completely silent during heavy rain and used its vivid colour to warn predators to stay away.\n\nAlthough living in the humid jungle was exhausting, Maya wrote in her diary that protecting these hidden habitats is essential because thousands of undiscovered species still depend on the ancient trees.`,
  questionsTitle: 'Questions: Reading Comprehension',
  questionsIntro:
    'Read the passage on the left carefully. Highlight keywords, underline evidence (Q1–Q3) in the text, and write your answers below:',
  questionsRaw: `1. Why did Dr. Maya Lin and her team climb into the canopy before sunrise?\n2. How was the bright blue frog different from common tree frogs?\n3. According to Maya's diary, why is protecting these rainforest habitats essential?`,
};
