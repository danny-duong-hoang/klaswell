export type ToolType =
  | 'colour'
  | 'highlighter'
  | 'line'
  | 'text'
  | 'letter'
  | 'tick'
  | 'cross'
  | 'circle'
  | 'note'
  | 'eraser'
  | 'pan';

export type EnginePresetId =
  | 'all'
  | 'draw-lines'
  | 'write-fill'
  | 'tick-circle'
  | 'colour-write';

export interface EnginePresetDefinition {
  id: EnginePresetId;
  /** Vietnamese title for teacher setup */
  teacherLabel: string;
  /** Short badge shown on toolbar */
  badgeLabel: string;
  /** Vietnamese hint explaining which exam parts match this engine */
  examHint: string;
  /** Ordered subset of tools shown to the student when this engine is active */
  tools: ToolType[];
  /** Default active tool when switching to a page using this engine */
  defaultTool: ToolType;
}

export interface ColourOption {
  id: string;
  label: string;
  /** Hex colour used for semi-transparent marker strokes */
  strokeHex: string;
  /** Opacity used when colouring so original black outlines remain clearly visible */
  opacity: number;
  /** Solid hex used for UI swatch button */
  swatchHex: string;
  /** Crisp, high-contrast hex used when writing text, lines, or stamps */
  textHex: string;
}

export interface Point {
  /** X coordinate in natural worksheet image pixels [0..naturalWidth] */
  x: number;
  /** Y coordinate in natural worksheet image pixels [0..naturalHeight] */
  y: number;
}

export interface StrokeItem {
  id: string;
  tool: 'colour' | 'highlighter' | 'eraser';
  color: string;
  opacity: number;
  /** Stroke thickness in natural worksheet image pixels */
  lineWidth: number;
  points: Point[];
}

export interface LineItem {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  /** Line thickness in natural worksheet image pixels */
  strokeWidth: number;
}

export type StampKind = 'tick' | 'cross' | 'circle';

export interface StampItem {
  id: string;
  kind: StampKind;
  /** Center X in natural worksheet image pixels */
  cx: number;
  /** Center Y in natural worksheet image pixels */
  cy: number;
  /** Horizontal radius in natural worksheet image pixels */
  rx: number;
  /** Vertical radius in natural worksheet image pixels */
  ry: number;
  color: string;
  /** Stroke thickness in natural worksheet image pixels */
  strokeWidth: number;
}

export type TextAlign = 'left' | 'center' | 'right';

export interface TextColorSpan {
  /** Inclusive UTF-16 start index inside TextItem.text */
  start: number;
  /** Exclusive UTF-16 end index inside TextItem.text */
  end: number;
  /** Solid ink colour hex for this slice */
  color: string;
}

export interface TextItem {
  id: string;
  /** Left anchor X (or center X if isLetterBox) in natural worksheet image pixels */
  x: number;
  /** Top anchor Y in natural worksheet image pixels */
  y: number;
  text: string;
  /** Font size in natural worksheet image pixels */
  fontSize: number;
  /** Solid ink colour hex */
  color: string;
  /** Single uppercase letter mode for small square answer boxes (Listening Part 3) */
  isLetterBox?: boolean;
  /** Fixed wrap box width in natural worksheet pixels; omitted = auto-grow up to right page edge */
  boxWidth?: number;
  /** Horizontal alignment inside fixed boxWidth */
  align?: TextAlign;
  /** Italic formatting */
  italic?: boolean;
  /** Underline formatting */
  underline?: boolean;
  /** Line height multiplier (defaults to WORKSHEET_LINE_HEIGHT = 1.25) */
  lineHeight?: number;
  /** Optional inline substring colour overrides */
  colorSpans?: TextColorSpan[];
}

export type TextAnnotationKind = 'highlight' | 'underline' | 'vocab';

export interface TextAnnotationItem {
  id: string;
  /** Target text surface: omitted/'body' for passage/intro text, or 'question:<questionId>' for a question prompt */
  targetId?: string;
  /** Character start offset [0..targetText.length) */
  start: number;
  /** Character end offset (start < end <= targetText.length) */
  end: number;
  kind: TextAnnotationKind;
  /** Hex colour for highlight fill or underline/vocab accent */
  color: string;
  /** Optional evidence label such as "Q1", "Q2" */
  evidenceLabel?: string;
  /** Optional vocabulary meaning / note */
  note?: string;
}

export interface ReadingQuestionItem {
  id: string;
  numberLabel: string;
  prompt: string;
}

export interface ReadingTextDocument {
  kind: 'passage' | 'questions';
  title: string;
  body: string;
  questions?: ReadingQuestionItem[];
}

export interface PinNoteItem {
  id: string;
  /** Anchor X coordinate in natural worksheet image pixels [0..naturalWidth] */
  x: number;
  /** Anchor Y coordinate in natural worksheet image pixels [0..naturalHeight] */
  y: number;
  /** Vocabulary meaning / explanation / note body */
  note: string;
  /** Optional keyword or short phrase the pin refers to */
  term?: string;
  /** Optional evidence label such as "Q1".."Q5" */
  evidenceLabel?: string;
  /** Hex colour accent for the pin badge */
  color: string;
}

export interface WorkSnapshot {
  strokes: StrokeItem[];
  lines: LineItem[];
  stamps: StampItem[];
  texts: TextItem[];
  /** Live interactive text annotations (highlights, evidence underlines, vocab notes) */
  textAnnotations?: TextAnnotationItem[];
  /** Sticky pin notes attached onto raster PDF / image worksheets */
  pinNotes?: PinNoteItem[];
  /** Student/teacher typed answers keyed by ReadingQuestionItem.id */
  questionAnswers?: Record<string, string>;
}

export interface WorksheetAsset {
  name: string;
  url: string;
  naturalWidth: number;
  naturalHeight: number;
  imageElement: HTMLImageElement;
}

export interface WorksheetPage extends WorksheetAsset {
  id: string;
  /** Original 1-based page number from PDF or upload sequence */
  sourcePageNumber: number;
  /** Original 0-based room index reported by live server (used when student receives filtered pages) */
  remoteSortOrder?: number;
  /** Suggested task engine preset assigned to this page */
  enginePreset: EnginePresetId;
  /** Page type: 'image' (default raster PDF/image) or 'text' (interactive reading/questions) */
  pageKind?: 'image' | 'text';
  /** Structured text document when pageKind === 'text' */
  textDoc?: ReadingTextDocument;
}

export interface AudioAsset {
  name: string;
  url: string;
  /** Original uploaded File/Blob when loaded locally so it can be uploaded to a Live Classroom */
  blob?: Blob;
}

export type LiveRole = 'teacher' | 'student';
export type CollaborationMode = 'individual' | 'shared';

export interface RemotePageMeta {
  id: string;
  name: string;
  naturalWidth: number;
  naturalHeight: number;
  sourcePageNumber: number;
  enginePreset: EnginePresetId;
  contentType: string;
  sortOrder: number;
}

export interface RoomAudioMeta {
  name: string;
  contentType: string;
  totalBytes: number;
  chunkCount: number;
}

export interface RoomControls {
  collaborationMode: CollaborationMode;
  drawingLocked: boolean;
  /** Per-student drawing lock map (studentParticipantId -> true) */
  drawingLockedByStudent?: Record<string, boolean>;
  pageLock: boolean;
  followTeacher: boolean;
  syncAudio: boolean;
  activeLeftIndex: number;
  activeRightIndex: number;
  isSplitView: boolean;
  spotlightBoardKey: string | null;
  /** Optional list of WorksheetPage IDs students are allowed to see (null/undefined = all pages) */
  allowedPageIds?: string[] | null;
  /** Allow students to view classmates' boards (for reference & side-by-side comparison) */
  peerViewEnabled?: boolean;
  /** When peerViewEnabled is on, allow students to attach Pin Notes on classmates' boards without altering original strokes/answers */
  peerViewAllowNotes?: boolean;
  /** Enable 1-1 peer grading assignments */
  peerGradingEnabled?: boolean;
  /** Mask classmate names as Bài #1, Bài #2 during peer grading */
  peerGradingAnonymous?: boolean;
  /** Map of reviewer participantId -> target student participantId */
  peerGradingAssignments?: Record<string, string>;
  /** Class-wide student worksheet tool restriction (null/undefined = follow page engine preset) */
  allowedTools?: ToolType[] | null;
  /** Per-student worksheet tool overrides (overrides class-wide allowedTools for specific students) */
  allowedToolsByStudent?: Record<string, ToolType[]>;
  /** Allow Undo/Redo when student worksheet tools are restricted (default false) */
  allowHistoryOnRestrictedTools?: boolean;
  /** Allow Clear All when student worksheet tools are restricted (default false) */
  allowClearOnRestrictedTools?: boolean;
  /** Optional synchronized classroom timer (countdown / stopwatch) */
  timer?: ClassroomTimerState;
  /** Optional timestamp bookmarks for Listening audio navigation */
  audioBookmarks?: AudioBookmark[];
}

export interface AudioBookmark {
  id: string;
  /** Timestamp in seconds */
  timeSec: number;
  label: string;
}

export type TimerMode = 'countdown' | 'countup';

export interface ClassroomTimerState {
  visible: boolean;
  mode: TimerMode;
  running: boolean;
  /** Target duration in milliseconds for countdown mode */
  durationMs: number;
  /** Accumulated elapsed milliseconds prior to current running segment */
  accumulatedMs: number;
  /** Reference epoch ms when current run started, or null if paused */
  startedAt: number | null;
  /** Automatically set drawingLocked = true when countdown reaches 00:00 */
  autoLockOnExpire: boolean;
  /** Run identifier so expiry chime/auto-lock triggers once per run */
  runId: number;
}

export interface AudioPlaybackState {
  isPlaying: boolean;
  currentTime: number;
  updatedAt: number;
  playbackRate?: number;
  loopStartSec?: number | null;
  loopEndSec?: number | null;
}

export interface ParticipantInfo {
  id: string;
  name: string;
  role: LiveRole;
  online: boolean;
  currentPageIndex: number;
  submittedAt: number | null;
  handRaisedAt?: number | null;
  trophiesCount?: number;
  audioBlocked?: boolean;
  updatedAt: number;
}

export interface RoomSummary {
  code: string;
  title: string;
  teacherName: string;
  assetsVersion: number;
  controls: RoomControls;
  audioPlayback: AudioPlaybackState;
  pages: RemotePageMeta[];
  audio: RoomAudioMeta | null;
  createdAt: number;
}

export interface TrophyAwardedEvent {
  teacherName: string;
  delta: number;
  students: Array<{
    id: string;
    name: string;
    trophiesCount: number;
  }>;
}

export interface DashboardStudentSummary {
  id: string;
  name: string;
  online: boolean;
  currentPageIndex: number;
  submittedAt: number | null;
  updatedAt: number;
}

export type AccountStatus = 'pending' | 'active' | 'disabled';

export interface TeacherAccount {
  id: string;
  username: string;
  displayName: string;
  status: AccountStatus;
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number | null;
}

export interface DashboardRoomItem {
  code: string;
  title: string;
  teacherName: string;
  ownerUserId?: string | null;
  ownerUsername?: string | null;
  collaborationMode: CollaborationMode;
  teacherOnline: boolean;
  onlineStudents: number;
  totalStudents: number;
  submittedStudents: number;
  pagesCount: number;
  hasAudio: boolean;
  audioName: string | null;
  drawingLocked: boolean;
  pageLock: boolean;
  createdAt: number;
  lastActiveAt: number;
  expiresAt: number;
  students: DashboardStudentSummary[];
}

export interface LaserPointerState {
  active: boolean;
  pageId: string | null;
  x: number;
  y: number;
}

export interface ViewPresenceItem {
  participantId: string;
  name: string;
  role: LiveRole;
  /** Board currently viewed: 'teacher' | 'shared' | <studentParticipantId> */
  boardKey: string;
  /** Global 0-based page index currently focused */
  pageIndex: number;
  /** Optional secondary 0-based global page index when 2 Pages split view is active */
  secondaryPageIndex: number | null;
  updatedAt: number;
}

export interface RemoteCursorItem {
  participantId: string;
  name: string;
  role: LiveRole;
  boardKey: string;
  pageId: string;
  /** X coordinate in natural worksheet pixels */
  x: number;
  y: number;
  active: boolean;
  updatedAt: number;
}

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  /** 0 = keep open until user closes; > 0 = auto-dismiss after N seconds */
  durationSec: number;
  createdAt: number;
}

export interface AppSettings {
  /** Place colour palette and brush/text size controls in a vertical sidebar to maximize worksheet height */
  verticalPalette: boolean;
  /** Keep the main student toolbar buttons on a single compact horizontal line */
  singleLineRibbon: boolean;
  /** Use a compact 1-line colour & size bar (small dots without tall labels) */
  compactPalette: boolean;
  /** Collapse the palette bar into a compact pill that expands on hover */
  collapsiblePalette: boolean;
  /** Enable Ctrl + Mouse Wheel Up/Down over the canvas to Zoom In / Zoom Out */
  ctrlWheelZoom: boolean;
  /** Hold Spacebar to temporarily activate Move (Pan) mode on the canvas */
  spacebarPan: boolean;
  /** Hold Shift to lock Line, Highlight, and Colour movement strictly horizontally or vertically */
  shiftAxisLock: boolean;
  /** Let teacher browse & grade student tabs freely across pages without pulling students' pages */
  silentStudentInspection: boolean;
  /** Show live remote cursors when multiple people view the same board/page */
  showLiveCursors: boolean;
  /** Auto-dismiss delay (in seconds) for floating toast notifications (0 = manual close) */
  toastDurationSec: number;
  /** Enable 2D/3D gamification animations, confetti, and student mascot */
  gamificationEffects: boolean;
}

export type GamificationEvent =
  | {
      kind: 'dice_roll';
      eventId: string;
      value: number; // 1..6
      triggeredBy: string;
      createdAt: number;
    }
  | {
      kind: 'wheel_spin';
      eventId: string;
      candidates: Array<{ id: string; name: string }>;
      winnerId: string;
      winnerName: string;
      triggeredBy: string;
      createdAt: number;
    }
  | {
      kind: 'show_podium';
      eventId: string;
      triggeredBy: string;
      createdAt: number;
    }
  | {
      kind: 'close_game';
      eventId: string;
      createdAt: number;
    };
