import { describe, expect, it } from 'vitest';
import {
  PEER_GRADING_TOOLS,
  PEER_NOTES_ONLY_TOOLS,
  buildRoundRobinAssignments,
  getPeerDisplayLabel,
  getStudentPeerAccess,
  sanitizePeerAssignments,
} from '../utils/peerClassroomLogic';
import type { ParticipantInfo, RoomControls } from '../types';

const BASE_CONTROLS: RoomControls = {
  collaborationMode: 'individual',
  drawingLocked: false,
  pageLock: false,
  followTeacher: true,
  syncAudio: true,
  activeLeftIndex: 0,
  activeRightIndex: 1,
  isSplitView: false,
  spotlightBoardKey: null,
  allowedPageIds: null,
  peerViewEnabled: false,
  peerViewAllowNotes: false,
  peerGradingEnabled: false,
  peerGradingAnonymous: false,
  peerGradingAssignments: {},
};

const STUDENTS: ParticipantInfo[] = [
  {
    id: 's1',
    name: 'An',
    role: 'student',
    online: true,
    currentPageIndex: 0,
    submittedAt: null,
    updatedAt: 1,
  },
  {
    id: 's2',
    name: 'Bình',
    role: 'student',
    online: true,
    currentPageIndex: 0,
    submittedAt: null,
    updatedAt: 1,
  },
  {
    id: 's3',
    name: 'Chi',
    role: 'student',
    online: true,
    currentPageIndex: 0,
    submittedAt: null,
    updatedAt: 1,
  },
];

describe('Peer View & Peer Grading logic', () => {
  it('builds round-robin derangement pairings with no self-grading', () => {
    expect(buildRoundRobinAssignments(['s1'])).toEqual({});
    expect(buildRoundRobinAssignments(['s1', 's2', 's3'])).toEqual({
      s1: 's2',
      s2: 's3',
      s3: 's1',
    });
  });

  it('sanitizes invalid, empty, or self-targeting peer assignments', () => {
    expect(
      sanitizePeerAssignments(
        { s1: 's1', s2: 's3', s3: 'unknown', bad: 123 },
        ['s1', 's2', 's3']
      )
    ).toEqual({ s2: 's3' });
  });

  it('grants read-only or notes-only permissions in Peer View without Clear All', () => {
    const readOnlyAccess = getStudentPeerAccess({
      role: 'student',
      selfParticipantId: 's1',
      viewedBoardKey: 's2',
      controls: { ...BASE_CONTROLS, peerViewEnabled: true, peerViewAllowNotes: false },
    });
    expect(readOnlyAccess.activePeerMode).toBe('peer-view');
    expect(readOnlyAccess.isViewingPeerBoard).toBe(true);
    expect(readOnlyAccess.isReadOnly).toBe(true);
    expect(readOnlyAccess.notesOnlyMode).toBe(false);
    expect(readOnlyAccess.hideClearAll).toBe(true);
    expect(readOnlyAccess.allowedToolsOverride).toEqual(['pan']);

    const notesAccess = getStudentPeerAccess({
      role: 'student',
      selfParticipantId: 's1',
      viewedBoardKey: 's2',
      controls: { ...BASE_CONTROLS, peerViewEnabled: true, peerViewAllowNotes: true },
    });
    expect(notesAccess.isReadOnly).toBe(false);
    expect(notesAccess.notesOnlyMode).toBe(true);
    expect(notesAccess.allowedToolsOverride).toEqual(PEER_NOTES_ONLY_TOOLS);
  });

  it('grants safe grading tools for assigned peer only and hides Clear All', () => {
    const gradingAccess = getStudentPeerAccess({
      role: 'student',
      selfParticipantId: 's1',
      viewedBoardKey: 's2',
      controls: {
        ...BASE_CONTROLS,
        peerGradingEnabled: true,
        peerGradingAssignments: { s1: 's2' },
      },
    });
    expect(gradingAccess.activePeerMode).toBe('peer-grading');
    expect(gradingAccess.isViewingPeerBoard).toBe(true);
    expect(gradingAccess.isReadOnly).toBe(false);
    expect(gradingAccess.hideClearAll).toBe(true);
    expect(gradingAccess.allowedToolsOverride).toEqual(PEER_GRADING_TOOLS);

    // Viewing an unassigned student falls back to read-only
    const unassigned = getStudentPeerAccess({
      role: 'student',
      selfParticipantId: 's1',
      viewedBoardKey: 's3',
      controls: {
        ...BASE_CONTROLS,
        peerGradingEnabled: true,
        peerGradingAssignments: { s1: 's2' },
      },
    });
    expect(unassigned.isReadOnly).toBe(true);
  });

  it('masks classmate names when anonymous mode is enabled for students only', () => {
    expect(getPeerDisplayLabel('s2', STUDENTS, false, 'student')).toBe('Bình');
    expect(getPeerDisplayLabel('s2', STUDENTS, true, 'student')).toBe('Bài #2');
    expect(getPeerDisplayLabel('s2', STUDENTS, true, 'teacher')).toBe('Bình');
  });

  it('enforces per-student drawing lock while leaving other students unrestricted', () => {
    const controlsWithIndividualLock = {
      ...BASE_CONTROLS,
      drawingLockedByStudent: { s1: true },
    };

    const lockedStudent = getStudentPeerAccess({
      role: 'student',
      selfParticipantId: 's1',
      viewedBoardKey: 's1',
      controls: controlsWithIndividualLock,
    });
    expect(lockedStudent.isReadOnly).toBe(true);
    expect(lockedStudent.isViewingPeerBoard).toBe(false);

    const unlockedStudent = getStudentPeerAccess({
      role: 'student',
      selfParticipantId: 's2',
      viewedBoardKey: 's2',
      controls: controlsWithIndividualLock,
    });
    expect(unlockedStudent.isReadOnly).toBe(false);
    expect(unlockedStudent.isViewingPeerBoard).toBe(false);
  });
});
