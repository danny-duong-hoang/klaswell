import { useCallback, useRef, useState } from 'react';
import type {
  LineItem,
  PinNoteItem,
  StampItem,
  StrokeItem,
  TextAnnotationItem,
  TextItem,
  WorkSnapshot,
} from '../types';
import { upsertTextAnnotation } from '../utils/readingTextLogic';

export interface PageHistoryEntry {
  past: WorkSnapshot[];
  present: WorkSnapshot;
  future: WorkSnapshot[];
}

export const EMPTY_WORK_SNAPSHOT: WorkSnapshot = {
  strokes: [],
  lines: [],
  stamps: [],
  texts: [],
  textAnnotations: [],
  pinNotes: [],
  questionAnswers: {},
};

export interface RemoteMergeOptions {
  /** TextItem id currently open for typing in a textarea locally */
  activeTextId?: string | null;
  /** True when local user has un-uploaded edits in flight (debounce timer active) */
  hasPendingLocalSync?: boolean;
  /** Snapshot that was last known to be synced with server before incoming remote update */
  lastSyncedSnapshot?: WorkSnapshot | null;
}

function mergeByIdPreservingUnseenLocal<T extends { id: string }>(
  remoteItems: T[],
  localItems: T[],
  lastSyncedItems?: T[],
  forceKeepId?: string | null
): T[] {
  const remoteIds = new Set(remoteItems.map((i) => i.id));
  const syncedIds = new Set((lastSyncedItems ?? []).map((i) => i.id));
  const result = remoteItems.map((item) => {
    if (forceKeepId && item.id === forceKeepId) {
      return localItems.find((l) => l.id === forceKeepId) ?? item;
    }
    return item;
  });

  for (const localItem of localItems) {
    if (remoteIds.has(localItem.id)) continue;
    // Keep if it's currently being edited, OR if it was created locally and hasn't synced yet
    if (
      (forceKeepId && localItem.id === forceKeepId) ||
      !syncedIds.has(localItem.id)
    ) {
      result.push(localItem);
    }
  }
  return result;
}

/**
 * Merges an incoming server/peer WorkSnapshot with the current local WorkSnapshot
 * without wiping an actively-edited TextItem or uncommitted local additions made
 * during network/server latency.
 */
export function mergeRemoteSnapshotProtectingLocal(
  localPresent: WorkSnapshot,
  remoteSnapshot: WorkSnapshot,
  options?: RemoteMergeOptions
): WorkSnapshot {
  const local = normalizeWorkSnapshot(localPresent);
  const remote = normalizeWorkSnapshot(remoteSnapshot);
  const activeTextId = options?.activeTextId ?? null;
  const hasPendingLocalSync = Boolean(options?.hasPendingLocalSync);

  if (!activeTextId && !hasPendingLocalSync) {
    return remote;
  }

  const lastSynced = options?.lastSyncedSnapshot
    ? normalizeWorkSnapshot(options.lastSyncedSnapshot)
    : null;

  const mergedTexts = hasPendingLocalSync
    ? mergeByIdPreservingUnseenLocal(
        remote.texts,
        local.texts,
        lastSynced?.texts,
        activeTextId
      )
    : (() => {
        if (!activeTextId) return remote.texts;
        const localActive = local.texts.find((t) => t.id === activeTextId);
        if (!localActive) return remote.texts;
        const existsInRemote = remote.texts.some((t) => t.id === activeTextId);
        if (existsInRemote) {
          return remote.texts.map((t) =>
            t.id === activeTextId ? localActive : t
          );
        }
        return [...remote.texts, localActive];
      })();

  if (!hasPendingLocalSync) {
    return {
      ...remote,
      texts: mergedTexts,
    };
  }

  const mergedAnswers: Record<string, string> = {
    ...(remote.questionAnswers ?? {}),
  };
  for (const [qId, localVal] of Object.entries(local.questionAnswers ?? {})) {
    const syncedVal = lastSynced?.questionAnswers?.[qId] ?? '';
    const remoteVal = remote.questionAnswers?.[qId] ?? '';
    if (localVal !== syncedVal && remoteVal === syncedVal) {
      mergedAnswers[qId] = localVal;
    }
  }

  return {
    strokes: mergeByIdPreservingUnseenLocal(
      remote.strokes,
      local.strokes,
      lastSynced?.strokes
    ),
    lines: mergeByIdPreservingUnseenLocal(
      remote.lines,
      local.lines,
      lastSynced?.lines
    ),
    stamps: mergeByIdPreservingUnseenLocal(
      remote.stamps,
      local.stamps,
      lastSynced?.stamps
    ),
    texts: mergedTexts,
    textAnnotations: mergeByIdPreservingUnseenLocal(
      remote.textAnnotations ?? [],
      local.textAnnotations ?? [],
      lastSynced?.textAnnotations
    ),
    pinNotes: mergeByIdPreservingUnseenLocal(
      remote.pinNotes ?? [],
      local.pinNotes ?? [],
      lastSynced?.pinNotes
    ),
    questionAnswers: mergedAnswers,
  };
}

export function normalizeWorkSnapshot(
  raw?: Partial<WorkSnapshot> | null
): WorkSnapshot {
  if (!raw) return EMPTY_WORK_SNAPSHOT;
  return {
    strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
    lines: Array.isArray(raw.lines) ? raw.lines : [],
    stamps: Array.isArray(raw.stamps) ? raw.stamps : [],
    texts: Array.isArray(raw.texts) ? raw.texts : [],
    textAnnotations: Array.isArray(raw.textAnnotations)
      ? raw.textAnnotations
      : [],
    pinNotes: Array.isArray(raw.pinNotes) ? raw.pinNotes : [],
    questionAnswers:
      raw.questionAnswers && typeof raw.questionAnswers === 'object'
        ? raw.questionAnswers
        : {},
  };
}

const DEFAULT_PAGE_HISTORY: PageHistoryEntry = {
  past: [],
  present: EMPTY_WORK_SNAPSHOT,
  future: [],
};

function snapshotsEqual(a: WorkSnapshot, b: WorkSnapshot): boolean {
  if (
    a.strokes.length !== b.strokes.length ||
    a.lines.length !== b.lines.length ||
    a.stamps.length !== b.stamps.length ||
    a.texts.length !== b.texts.length
  ) {
    return false;
  }
  for (let i = 0; i < a.strokes.length; i++) {
    if (a.strokes[i] !== b.strokes[i]) return false;
  }
  for (let i = 0; i < a.lines.length; i++) {
    const la = a.lines[i];
    const lb = b.lines[i];
    if (
      la.id !== lb.id ||
      la.x1 !== lb.x1 ||
      la.y1 !== lb.y1 ||
      la.x2 !== lb.x2 ||
      la.y2 !== lb.y2 ||
      la.color !== lb.color ||
      la.strokeWidth !== lb.strokeWidth
    ) {
      return false;
    }
  }
  for (let i = 0; i < a.stamps.length; i++) {
    const sa = a.stamps[i];
    const sb = b.stamps[i];
    if (
      sa.id !== sb.id ||
      sa.kind !== sb.kind ||
      sa.cx !== sb.cx ||
      sa.cy !== sb.cy ||
      sa.rx !== sb.rx ||
      sa.ry !== sb.ry ||
      sa.color !== sb.color ||
      sa.strokeWidth !== sb.strokeWidth
    ) {
      return false;
    }
  }
  for (let i = 0; i < a.texts.length; i++) {
    const ta = a.texts[i];
    const tb = b.texts[i];
    const spansA = ta.colorSpans ?? [];
    const spansB = tb.colorSpans ?? [];
    if (
      ta.id !== tb.id ||
      ta.x !== tb.x ||
      ta.y !== tb.y ||
      ta.text !== tb.text ||
      ta.fontSize !== tb.fontSize ||
      ta.color !== tb.color ||
      Boolean(ta.isLetterBox) !== Boolean(tb.isLetterBox) ||
      (ta.boxWidth ?? null) !== (tb.boxWidth ?? null) ||
      (ta.align ?? 'left') !== (tb.align ?? 'left') ||
      Boolean(ta.italic) !== Boolean(tb.italic) ||
      Boolean(ta.underline) !== Boolean(tb.underline) ||
      (ta.lineHeight ?? null) !== (tb.lineHeight ?? null) ||
      spansA.length !== spansB.length
    ) {
      return false;
    }
    for (let s = 0; s < spansA.length; s++) {
      if (
        spansA[s].start !== spansB[s].start ||
        spansA[s].end !== spansB[s].end ||
        spansA[s].color !== spansB[s].color
      ) {
        return false;
      }
    }
  }
  const annA = a.textAnnotations ?? [];
  const annB = b.textAnnotations ?? [];
  if (annA.length !== annB.length) return false;
  for (let i = 0; i < annA.length; i++) {
    const aa = annA[i];
    const ab = annB[i];
    if (
      aa.id !== ab.id ||
      (aa.targetId ?? 'body') !== (ab.targetId ?? 'body') ||
      aa.start !== ab.start ||
      aa.end !== ab.end ||
      aa.kind !== ab.kind ||
      aa.color !== ab.color ||
      (aa.evidenceLabel ?? '') !== (ab.evidenceLabel ?? '') ||
      (aa.note ?? '') !== (ab.note ?? '')
    ) {
      return false;
    }
  }
  const pinsA = a.pinNotes ?? [];
  const pinsB = b.pinNotes ?? [];
  if (pinsA.length !== pinsB.length) return false;
  for (let i = 0; i < pinsA.length; i++) {
    const pa = pinsA[i];
    const pb = pinsB[i];
    if (
      pa.id !== pb.id ||
      pa.x !== pb.x ||
      pa.y !== pb.y ||
      pa.note !== pb.note ||
      (pa.term ?? '') !== (pb.term ?? '') ||
      (pa.evidenceLabel ?? '') !== (pb.evidenceLabel ?? '') ||
      pa.color !== pb.color
    ) {
      return false;
    }
  }
  const ansA = a.questionAnswers ?? {};
  const ansB = b.questionAnswers ?? {};
  const keysA = Object.keys(ansA);
  const keysB = Object.keys(ansB);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if ((ansA[k] ?? '') !== (ansB[k] ?? '')) return false;
  }
  return true;
}

function stripEmptyTexts(snapshot: WorkSnapshot, keepId?: string | null): WorkSnapshot {
  const filtered = snapshot.texts.filter(
    (t) => t.id === keepId || t.text.trim().length > 0
  );
  if (filtered.length === snapshot.texts.length) return snapshot;
  return {
    ...snapshot,
    texts: filtered,
  };
}

export function snapshotHasWork(snapshot: WorkSnapshot): boolean {
  return (
    snapshot.strokes.length > 0 ||
    snapshot.lines.length > 0 ||
    snapshot.stamps.length > 0 ||
    snapshot.texts.some((t) => t.text.trim().length > 0) ||
    (snapshot.textAnnotations?.length ?? 0) > 0 ||
    (snapshot.pinNotes?.length ?? 0) > 0 ||
    Object.values(snapshot.questionAnswers ?? {}).some(
      (val) => val.trim().length > 0
    )
  );
}

export function useWorkHistory() {
  const [boardState, setBoardState] = useState<{
    boardKey: string;
    byPage: Record<string, PageHistoryEntry>;
  }>({ boardKey: 'local', byPage: {} });
  const historiesByPage = boardState.byPage;
  const historyBoardKey = boardState.boardKey;

  // Gesture bases keyed by pageId for interactive drags (text, lines, stamps) and live typing
  const gestureBasesRef = useRef<Record<string, WorkSnapshot | null>>({});

  const getPageSnapshot = useCallback(
    (pageId: string | null | undefined): WorkSnapshot => {
      if (!pageId) return EMPTY_WORK_SNAPSHOT;
      return historiesByPage[pageId]?.present ?? EMPTY_WORK_SNAPSHOT;
    },
    [historiesByPage]
  );

  const updatePageEntry = useCallback(
    (
      pageId: string,
      updater: (entry: PageHistoryEntry) => PageHistoryEntry
    ) => {
      setBoardState((prev) => {
        const current = prev.byPage[pageId] ?? DEFAULT_PAGE_HISTORY;
        const next = updater(current);
        if (next === current) return prev;
        return {
          ...prev,
          byPage: {
            ...prev.byPage,
            [pageId]: next,
          },
        };
      });
    },
    []
  );

  const flushPendingGesture = useCallback(
    (pageId: string) => {
      updatePageEntry(pageId, (prev) => {
        const base = gestureBasesRef.current[pageId] ?? null;
        gestureBasesRef.current[pageId] = null;
        const cleanedPresent = stripEmptyTexts(prev.present, null);

        if (!base) {
          if (cleanedPresent === prev.present) return prev;
          return { ...prev, present: cleanedPresent };
        }
        const cleanedBase = stripEmptyTexts(base, null);
        if (snapshotsEqual(cleanedBase, cleanedPresent)) {
          return { ...prev, present: cleanedPresent };
        }
        return {
          past: [...prev.past, cleanedBase],
          present: cleanedPresent,
          future: [],
        };
      });
    },
    [updatePageEntry]
  );

  const beginGesture = useCallback(
    (pageId: string) => {
      updatePageEntry(pageId, (prev) => {
        if (!gestureBasesRef.current[pageId]) {
          gestureBasesRef.current[pageId] = stripEmptyTexts(prev.present, null);
        }
        return prev;
      });
    },
    [updatePageEntry]
  );

  const commitDiscreteChange = useCallback(
    (pageId: string, buildNext: (cleanCurrent: WorkSnapshot) => WorkSnapshot) => {
      updatePageEntry(pageId, (prev) => {
        const base = gestureBasesRef.current[pageId]
          ? stripEmptyTexts(gestureBasesRef.current[pageId]!, null)
          : stripEmptyTexts(prev.present, null);
        gestureBasesRef.current[pageId] = null;
        const currentCleaned = stripEmptyTexts(prev.present, null);
        const pastWithGesture = !snapshotsEqual(base, currentCleaned)
          ? [...prev.past, base]
          : prev.past;

        const nextPresent = buildNext(currentCleaned);
        if (snapshotsEqual(currentCleaned, nextPresent)) {
          return { ...prev, past: pastWithGesture, present: currentCleaned };
        }
        return {
          past: [...pastWithGesture, currentCleaned],
          present: nextPresent,
          future: [],
        };
      });
    },
    [updatePageEntry]
  );

  // Strokes (Colour, Highlighter, Eraser)
  const addStroke = useCallback(
    (pageId: string, stroke: StrokeItem) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        strokes: [...curr.strokes, stroke],
      }));
    },
    [commitDiscreteChange]
  );

  // Straight Lines
  const addLine = useCallback(
    (pageId: string, line: LineItem) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        lines: [...curr.lines, line],
      }));
    },
    [commitDiscreteChange]
  );

  const updateLineLive = useCallback(
    (pageId: string, lineId: string, updater: (line: LineItem) => LineItem) => {
      updatePageEntry(pageId, (prev) => {
        if (!gestureBasesRef.current[pageId]) {
          gestureBasesRef.current[pageId] = stripEmptyTexts(prev.present, null);
        }
        return {
          ...prev,
          present: {
            ...prev.present,
            lines: prev.present.lines.map((l) => (l.id === lineId ? updater(l) : l)),
          },
        };
      });
    },
    [updatePageEntry]
  );

  const commitLineChange = useCallback(
    (pageId: string, lineId: string, updater: (line: LineItem) => LineItem) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        lines: curr.lines.map((l) => (l.id === lineId ? updater(l) : l)),
      }));
    },
    [commitDiscreteChange]
  );

  const deleteLine = useCallback(
    (pageId: string, lineId: string) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        lines: curr.lines.filter((l) => l.id !== lineId),
      }));
    },
    [commitDiscreteChange]
  );

  // Stamps (Tick ✓, Cross ✗, Circle ◯)
  const addStamp = useCallback(
    (pageId: string, stamp: StampItem) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        stamps: [...curr.stamps, stamp],
      }));
    },
    [commitDiscreteChange]
  );

  const updateStampLive = useCallback(
    (pageId: string, stampId: string, updater: (stamp: StampItem) => StampItem) => {
      updatePageEntry(pageId, (prev) => {
        if (!gestureBasesRef.current[pageId]) {
          gestureBasesRef.current[pageId] = stripEmptyTexts(prev.present, null);
        }
        return {
          ...prev,
          present: {
            ...prev.present,
            stamps: prev.present.stamps.map((s) =>
              s.id === stampId ? updater(s) : s
            ),
          },
        };
      });
    },
    [updatePageEntry]
  );

  const commitStampChange = useCallback(
    (pageId: string, stampId: string, updater: (stamp: StampItem) => StampItem) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        stamps: curr.stamps.map((s) => (s.id === stampId ? updater(s) : s)),
      }));
    },
    [commitDiscreteChange]
  );

  const deleteStamp = useCallback(
    (pageId: string, stampId: string) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        stamps: curr.stamps.filter((s) => s.id !== stampId),
      }));
    },
    [commitDiscreteChange]
  );

  // Texts & Letter Boxes
  const createTextDraft = useCallback(
    (pageId: string, newItem: TextItem) => {
      updatePageEntry(pageId, (prev) => {
        const cleanedPresent = stripEmptyTexts(prev.present, null);
        if (!gestureBasesRef.current[pageId]) {
          gestureBasesRef.current[pageId] = cleanedPresent;
        }
        return {
          ...prev,
          present: {
            ...cleanedPresent,
            texts: [...cleanedPresent.texts, newItem],
          },
        };
      });
    },
    [updatePageEntry]
  );

  const updateTextLive = useCallback(
    (pageId: string, textId: string, updater: (item: TextItem) => TextItem) => {
      updatePageEntry(pageId, (prev) => {
        if (!gestureBasesRef.current[pageId]) {
          gestureBasesRef.current[pageId] = stripEmptyTexts(prev.present, textId);
        }
        return {
          ...prev,
          present: {
            ...prev.present,
            texts: prev.present.texts.map((t) => (t.id === textId ? updater(t) : t)),
          },
        };
      });
    },
    [updatePageEntry]
  );

  const commitTextChange = useCallback(
    (pageId: string, textId: string, updater: (item: TextItem) => TextItem) => {
      updatePageEntry(pageId, (prev) => {
        const cleanedPresent = stripEmptyTexts(prev.present, textId);
        const base = gestureBasesRef.current[pageId]
          ? stripEmptyTexts(gestureBasesRef.current[pageId]!, null)
          : stripEmptyTexts(prev.present, null);
        gestureBasesRef.current[pageId] = null;

        const nextTexts = cleanedPresent.texts
          .map((t) => (t.id === textId ? updater(t) : t))
          .filter((t) => t.text.trim().length > 0);
        const nextPresent: WorkSnapshot = {
          ...cleanedPresent,
          texts: nextTexts,
        };

        if (snapshotsEqual(base, nextPresent)) {
          return { ...prev, present: nextPresent };
        }
        return {
          past: [...prev.past, base],
          present: nextPresent,
          future: [],
        };
      });
    },
    [updatePageEntry]
  );

  const deleteText = useCallback(
    (pageId: string, textId: string) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        texts: curr.texts.filter((t) => t.id !== textId),
      }));
    },
    [commitDiscreteChange]
  );

  const undoPage = useCallback(
    (pageId: string) => {
      updatePageEntry(pageId, (prev) => {
        const past = prev.past;
        const present = stripEmptyTexts(prev.present, null);
        const future = prev.future;

        const pendingBase = gestureBasesRef.current[pageId] ?? null;
        if (pendingBase) {
          const base = stripEmptyTexts(pendingBase, null);
          gestureBasesRef.current[pageId] = null;
          if (!snapshotsEqual(base, present)) {
            return {
              past,
              present: base,
              future: [present, ...future],
            };
          }
        }

        if (past.length === 0) {
          return { past, present, future };
        }

        const previous = past[past.length - 1];
        return {
          past: past.slice(0, -1),
          present: previous,
          future: [present, ...future],
        };
      });
    },
    [updatePageEntry]
  );

  const redoPage = useCallback(
    (pageId: string) => {
      updatePageEntry(pageId, (prev) => {
        gestureBasesRef.current[pageId] = null;
        if (prev.future.length === 0) return prev;
        const next = prev.future[0];
        return {
          past: [...prev.past, stripEmptyTexts(prev.present, null)],
          present: next,
          future: prev.future.slice(1),
        };
      });
    },
    [updatePageEntry]
  );

  const clearPage = useCallback(
    (pageId: string) => {
      updatePageEntry(pageId, (prev) => {
        gestureBasesRef.current[pageId] = null;
        const currentCleaned = stripEmptyTexts(prev.present, null);
        if (!snapshotHasWork(currentCleaned)) {
          return { ...prev, present: EMPTY_WORK_SNAPSHOT };
        }
        return {
          past: [...prev.past, currentCleaned],
          present: EMPTY_WORK_SNAPSHOT,
          future: [],
        };
      });
    },
    [updatePageEntry]
  );

  const resetAllPages = useCallback((boardKey = 'local') => {
    gestureBasesRef.current = {};
    setBoardState({ boardKey, byPage: {} });
  }, []);

  const replaceAllPageSnapshots = useCallback(
    (snapshotsByPage: Record<string, WorkSnapshot>, boardKey = 'local') => {
      gestureBasesRef.current = {};
      const next: Record<string, PageHistoryEntry> = {};
      for (const [pageId, snapshot] of Object.entries(snapshotsByPage)) {
        next[pageId] = {
          past: [],
          present: normalizeWorkSnapshot(snapshot),
          future: [],
        };
      }
      setBoardState({ boardKey, byPage: next });
    },
    []
  );

  const applyRemotePageSnapshot = useCallback(
    (pageId: string, snapshot: WorkSnapshot, options?: RemoteMergeOptions) => {
      updatePageEntry(pageId, (prev) => {
        const merged = mergeRemoteSnapshotProtectingLocal(
          prev.present,
          snapshot,
          {
            ...options,
            hasPendingLocalSync:
              Boolean(options?.hasPendingLocalSync) ||
              Boolean(gestureBasesRef.current[pageId]),
          }
        );
        if (snapshotsEqual(prev.present, merged)) return prev;
        return {
          ...prev,
          present: merged,
        };
      });
    },
    [updatePageEntry]
  );

  const upsertPageTextAnnotation = useCallback(
    (pageId: string, annotation: TextAnnotationItem) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        textAnnotations: upsertTextAnnotation(
          curr.textAnnotations ?? [],
          annotation
        ),
      }));
    },
    [commitDiscreteChange]
  );

  const deletePageTextAnnotation = useCallback(
    (pageId: string, annotationId: string) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        textAnnotations: (curr.textAnnotations ?? []).filter(
          (a) => a.id !== annotationId
        ),
      }));
    },
    [commitDiscreteChange]
  );

  const upsertPagePinNote = useCallback(
    (pageId: string, pinNote: PinNoteItem) => {
      commitDiscreteChange(pageId, (curr) => {
        const existing = curr.pinNotes ?? [];
        const idx = existing.findIndex((p) => p.id === pinNote.id);
        const nextPins =
          idx >= 0
            ? existing.map((item, i) => (i === idx ? pinNote : item))
            : [...existing, pinNote];
        return {
          ...curr,
          pinNotes: nextPins,
        };
      });
    },
    [commitDiscreteChange]
  );

  const updatePagePinNoteLive = useCallback(
    (pageId: string, noteId: string, updater: (prev: PinNoteItem) => PinNoteItem) => {
      updatePageEntry(pageId, (prev) => {
        if (!gestureBasesRef.current[pageId]) {
          gestureBasesRef.current[pageId] = stripEmptyTexts(prev.present, null);
        }
        return {
          ...prev,
          present: {
            ...prev.present,
            pinNotes: (prev.present.pinNotes ?? []).map((p) =>
              p.id === noteId ? updater(p) : p
            ),
          },
        };
      });
    },
    [updatePageEntry]
  );

  const deletePagePinNote = useCallback(
    (pageId: string, noteId: string) => {
      commitDiscreteChange(pageId, (curr) => ({
        ...curr,
        pinNotes: (curr.pinNotes ?? []).filter((p) => p.id !== noteId),
      }));
    },
    [commitDiscreteChange]
  );

  const updatePageQuestionAnswerLive = useCallback(
    (pageId: string, questionId: string, value: string) => {
      updatePageEntry(pageId, (prev) => {
        if (!gestureBasesRef.current[pageId]) {
          gestureBasesRef.current[pageId] = stripEmptyTexts(prev.present, null);
        }
        return {
          ...prev,
          present: {
            ...prev.present,
            questionAnswers: {
              ...(prev.present.questionAnswers ?? {}),
              [questionId]: value,
            },
          },
        };
      });
    },
    [updatePageEntry]
  );

  const canUndoPage = useCallback(
    (pageId: string | null | undefined): boolean => {
      if (!pageId) return false;
      const entry = historiesByPage[pageId];
      if (!entry) return false;
      const base = gestureBasesRef.current[pageId];
      const hasDirtyGesture =
        base != null &&
        !snapshotsEqual(
          stripEmptyTexts(base, null),
          stripEmptyTexts(entry.present, null)
        );
      return entry.past.length > 0 || hasDirtyGesture;
    },
    [historiesByPage]
  );

  const canRedoPage = useCallback(
    (pageId: string | null | undefined): boolean => {
      if (!pageId) return false;
      return (historiesByPage[pageId]?.future.length ?? 0) > 0;
    },
    [historiesByPage]
  );

  const pageHasWork = useCallback(
    (pageId: string | null | undefined): boolean => {
      if (!pageId) return false;
      const entry = historiesByPage[pageId];
      return entry ? snapshotHasWork(entry.present) : false;
    },
    [historiesByPage]
  );

  const anyPageHasWork = Object.values(historiesByPage).some((entry) =>
    snapshotHasWork(entry.present)
  );

  return {
    historyBoardKey,
    historiesByPage,
    getPageSnapshot,
    canUndoPage,
    canRedoPage,
    pageHasWork,
    anyPageHasWork,
    beginGesture,
    flushPendingGesture,
    addStroke,
    addLine,
    updateLineLive,
    commitLineChange,
    deleteLine,
    addStamp,
    updateStampLive,
    commitStampChange,
    deleteStamp,
    createTextDraft,
    updateTextLive,
    commitTextChange,
    deleteText,
    upsertPageTextAnnotation,
    deletePageTextAnnotation,
    upsertPagePinNote,
    updatePagePinNoteLive,
    deletePagePinNote,
    updatePageQuestionAnswerLive,
    undoPage,
    redoPage,
    clearPage,
    resetAllPages,
    replaceAllPageSnapshots,
    applyRemotePageSnapshot,
  };
}
