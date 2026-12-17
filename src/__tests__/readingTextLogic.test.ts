import { describe, expect, it } from 'vitest';
import {
  TEXT_PAGE_NATURAL_HEIGHT,
  TEXT_PAGE_NATURAL_WIDTH,
  buildAnnotatedParagraphs,
  createTextWorksheetPage,
  getAnnotationTargetKey,
  getDocumentTargetText,
  parseQuestionsFromLines,
  trimSelectionOffsets,
  upsertTextAnnotation,
} from '../utils/readingTextLogic';
import type { TextAnnotationItem } from '../types';

describe('Interactive Reading & Text Annotation logic', () => {
  it('parses numbered and unnumbered question lines cleanly', () => {
    const parsed = parseQuestionsFromLines(
      '1. When did the festival begin?\nQ2) What did Maya buy?\nCâu 3: Why did they return home?\nPlain fourth prompt'
    );
    expect(parsed).toHaveLength(4);
    expect(parsed.map((q) => q.numberLabel)).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
    expect(parsed.map((q) => q.prompt)).toEqual([
      'When did the festival begin?',
      'What did Maya buy?',
      'Why did they return home?',
      'Plain fourth prompt',
    ]);
  });

  it('creates normalized text worksheet pages with expected dimensions and metadata', () => {
    const page = createTextWorksheetPage({
      sourcePageNumber: 2,
      textDoc: {
        kind: 'passage',
        title: '  Green Park Morning  ',
        body: 'Line one.\r\nLine two.',
      },
    });
    expect(page.pageKind).toBe('text');
    expect(page.name).toBe('Green Park Morning');
    expect(page.naturalWidth).toBe(TEXT_PAGE_NATURAL_WIDTH);
    expect(page.naturalHeight).toBe(TEXT_PAGE_NATURAL_HEIGHT);
    expect(page.textDoc?.body).toBe('Line one.\nLine two.');
  });

  it('trims newline boundaries and rejects whitespace-only selections', () => {
    const body = 'Alpha\n\nBeta gamma';
    expect(trimSelectionOffsets(body, 5, 11)).toEqual({ start: 7, end: 11 });
    expect(trimSelectionOffsets(body, 11, 7)).toEqual({ start: 7, end: 11 });
    expect(trimSelectionOffsets(body, 5, 7)).toBeNull();
    expect(trimSelectionOffsets('   \n  ', 0, 5)).toBeNull();
  });

  it('splits paragraphs into overlapping segments and places ending badges accurately', () => {
    const body = 'Early morning light warmed the old library.\nStudents read quietly.';
    const annotations: TextAnnotationItem[] = [
      {
        id: 'ann-hl',
        kind: 'highlight',
        start: 6,
        end: 19, // "morning light"
        color: '#fde047',
      },
      {
        id: 'ann-ev',
        kind: 'underline',
        start: 14,
        end: 42, // "light warmed the old library"
        color: '#dc2626',
        evidenceLabel: 'Q1',
      },
      {
        id: 'ann-voc',
        kind: 'vocab',
        start: 44,
        end: 52, // "Students"
        color: '#7c3aed',
        note: 'Learners at school',
      },
    ];

    const paragraphs = buildAnnotatedParagraphs(body, annotations);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].segments.map((s) => s.text)).toEqual([
      'Early ',
      'morning ',
      'light',
      ' warmed the old library',
      '.',
    ]);

    const overlapSeg = paragraphs[0].segments[2];
    expect(overlapSeg.highlight?.id).toBe('ann-hl');
    expect(overlapSeg.underline?.id).toBe('ann-ev');

    const evidenceEndSeg = paragraphs[0].segments[3];
    expect(evidenceEndSeg.endingEvidence.map((a) => a.id)).toEqual(['ann-ev']);

    const vocabSeg = paragraphs[1].segments[0];
    expect(vocabSeg.text).toBe('Students');
    expect(vocabSeg.vocab?.note).toBe('Learners at school');
    expect(vocabSeg.endingVocab.map((a) => a.id)).toEqual(['ann-voc']);
  });

  it('upserts identical kind + range in-place instead of duplicating', () => {
    const initial: TextAnnotationItem[] = [
      {
        id: 'ann-1',
        kind: 'highlight',
        start: 0,
        end: 5,
        color: '#fde047',
      },
    ];

    const updatedSameSlot = upsertTextAnnotation(initial, {
      id: 'ann-new',
      kind: 'highlight',
      start: 0,
      end: 5,
      color: '#86efac',
    });
    expect(updatedSameSlot).toHaveLength(1);
    expect(updatedSameSlot[0].id).toBe('ann-1');
    expect(updatedSameSlot[0].color).toBe('#86efac');

    const addedDiffKind = upsertTextAnnotation(updatedSameSlot, {
      id: 'ann-2',
      kind: 'underline',
      start: 0,
      end: 5,
      color: '#dc2626',
      evidenceLabel: 'Q1',
    });
    expect(addedDiffKind).toHaveLength(2);
  });

  it('scopes annotations separately across body and individual question prompts', () => {
    const doc = {
      kind: 'questions' as const,
      title: 'Questions',
      body: 'Read carefully.',
      questions: [
        { id: 'q-1', numberLabel: 'Q1', prompt: 'Why did Maya climb early?' },
        { id: 'q-2', numberLabel: 'Q2', prompt: 'What did she observe?' },
      ],
    };
    expect(getDocumentTargetText(doc, 'body')).toBe('Read carefully.');
    expect(getDocumentTargetText(doc, 'question:q-1')).toBe(
      'Why did Maya climb early?'
    );
    expect(getAnnotationTargetKey({ targetId: undefined })).toBe('body');
    expect(getAnnotationTargetKey({ targetId: 'question:q-1' })).toBe(
      'question:q-1'
    );

    const bodyNote: TextAnnotationItem = {
      id: 'a-body',
      kind: 'highlight',
      start: 0,
      end: 4,
      color: '#facc15',
    };
    const qNote: TextAnnotationItem = {
      id: 'a-q1',
      targetId: 'question:q-1',
      kind: 'highlight',
      start: 0,
      end: 4,
      color: '#facc15',
    };
    const both = upsertTextAnnotation([bodyNote], qNote);
    expect(both).toHaveLength(2);

    const editedById = upsertTextAnnotation(both, {
      ...qNote,
      color: '#4ade80',
    });
    expect(editedById).toHaveLength(2);
    expect(editedById.find((a) => a.id === 'a-q1')?.color).toBe('#4ade80');
  });
});
