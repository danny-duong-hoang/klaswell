import type { ParticipantInfo, WorkSnapshot, WorksheetPage } from '../types';
import { normalizeWorkSnapshot, snapshotHasWork } from '../hooks/useWorkHistory';

export interface StudentProgressSummary {
  student: ParticipantInfo;
  workedPageIds: Set<string>;
  workedCount: number;
}

/**
 * Computes per-student worked-page summaries across all worksheet pages.
 */
export function buildStudentProgressSummaries(
  students: ParticipantInfo[],
  pages: Pick<WorksheetPage, 'id'>[],
  getBoardSnapshots: (boardKey: string) => Record<string, WorkSnapshot>,
  collaborationMode: 'individual' | 'shared'
): StudentProgressSummary[] {
  return students.map((student) => {
    const boardKey = collaborationMode === 'shared' ? 'shared' : student.id;
    const snapshots = getBoardSnapshots(boardKey);
    const workedPageIds = new Set<string>();
    for (const page of pages) {
      const norm = normalizeWorkSnapshot(snapshots[page.id]);
      if (snapshotHasWork(norm)) {
        workedPageIds.add(page.id);
      }
    }
    return {
      student,
      workedPageIds,
      workedCount: workedPageIds.size,
    };
  });
}

/**
 * Selects up to `limit` default student IDs for the parallel grid view,
 * prioritizing currently viewed student and online students first.
 */
export function selectDefaultGridStudentIds(
  students: ParticipantInfo[],
  activeBoardKey: string,
  limit = 4
): string[] {
  if (students.length === 0 || limit <= 0) return [];
  const sorted = [...students].sort((a, b) => {
    if (a.id === activeBoardKey && b.id !== activeBoardKey) return -1;
    if (b.id === activeBoardKey && a.id !== activeBoardKey) return 1;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return 0;
  });
  return sorted.slice(0, limit).map((s) => s.id);
}
