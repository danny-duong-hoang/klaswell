import { DurableObject } from 'cloudflare:workers';

export type CollaborationMode = 'individual' | 'shared';

export interface RoomPageMeta {
  id: string;
  name: string;
  naturalWidth: number;
  naturalHeight: number;
  sourcePageNumber: number;
  enginePreset: string;
  contentType: string;
  sortOrder: number;
}

export interface RoomAudioMeta {
  name: string;
  contentType: string;
  totalBytes: number;
  chunkCount: number;
}

export interface ClassroomTimerState {
  visible: boolean;
  mode: 'countdown' | 'countup';
  running: boolean;
  durationMs: number;
  accumulatedMs: number;
  startedAt: number | null;
  autoLockOnExpire: boolean;
  runId: number;
}

export interface RoomControls {
  collaborationMode: CollaborationMode;
  drawingLocked: boolean;
  drawingLockedByStudent?: Record<string, boolean>;
  pageLock: boolean;
  followTeacher: boolean;
  syncAudio: boolean;
  activeLeftIndex: number;
  activeRightIndex: number;
  isSplitView: boolean;
  spotlightBoardKey: string | null;
  allowedPageIds?: string[] | null;
  peerViewEnabled?: boolean;
  peerViewAllowNotes?: boolean;
  peerGradingEnabled?: boolean;
  peerGradingAnonymous?: boolean;
  peerGradingAssignments?: Record<string, string>;
  allowedTools?: string[] | null;
  allowedToolsByStudent?: Record<string, string[]>;
  allowHistoryOnRestrictedTools?: boolean;
  allowClearOnRestrictedTools?: boolean;
  timer?: ClassroomTimerState;
  audioBookmarks?: AudioBookmark[];
}

export interface AudioBookmark {
  id: string;
  timeSec: number;
  label: string;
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
  role: 'teacher' | 'student';
  online: boolean;
  currentPageIndex: number;
  submittedAt: number | null;
  handRaisedAt: number | null;
  trophiesCount: number;
  audioBlocked?: boolean;
  updatedAt: number;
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

type WorkerEnv = Env & {
  ADMIN_PASSWORD?: string;
  AUTH_SECRET?: string;
};

interface SocketAttachment {
  role: 'teacher' | 'student';
  participantId: string;
  name: string;
  viewBoardKey?: string;
  viewPageIndex?: number;
  viewSecondaryPageIndex?: number | null;
  viewUpdatedAt?: number;
  audioBlocked?: boolean;
}

interface ViewPresenceItem {
  participantId: string;
  name: string;
  role: 'teacher' | 'student';
  boardKey: string;
  pageIndex: number;
  secondaryPageIndex: number | null;
  updatedAt: number;
}

type RoomMetaRow = {
  code: string;
  title: string;
  teacher_name: string;
  teacher_token_hash: string;
  owner_user_id?: string | null;
  assets_version: number;
  controls_json: string;
  audio_playback_json: string;
  created_at: number;
};

const DEFAULT_TIMER_STATE: ClassroomTimerState = {
  visible: false,
  mode: 'countdown',
  running: false,
  durationMs: 5 * 60 * 1000,
  accumulatedMs: 0,
  startedAt: null,
  autoLockOnExpire: false,
  runId: 0,
};

const DEFAULT_CONTROLS: RoomControls = {
  collaborationMode: 'individual',
  drawingLocked: false,
  drawingLockedByStudent: {},
  pageLock: true,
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
  allowedTools: null,
  allowedToolsByStudent: {},
  allowHistoryOnRestrictedTools: false,
  allowClearOnRestrictedTools: false,
  timer: DEFAULT_TIMER_STATE,
  audioBookmarks: [],
};

const DEFAULT_AUDIO_PLAYBACK: AudioPlaybackState = {
  isPlaying: false,
  currentTime: 0,
  updatedAt: 0,
  playbackRate: 1,
  loopStartSec: null,
  loopEndSec: null,
};

const ROOM_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours inactivity cleanup
const MAX_PAGE_BYTES = 7_500_000; // Under 8 MB SQLite row limit
const MAX_CHUNK_BYTES = 4_500_000;
const REGISTRY_DO_NAME = '__KLASWELL_REGISTRY__';
const USER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PBKDF2_ITERATIONS = 100_000;
const USERNAME_REGEX = /^[a-z0-9_.-]{3,32}$/;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function toBase64Url(input: Uint8Array | string): string {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): Uint8Array | null {
  try {
    const padded = encoded
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(encoded.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function hashPasswordPBKDF2(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(
    new Uint8Array(derived)
  )}`;
}

async function verifyPasswordPBKDF2(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 500_000) {
    return false;
  }
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (!saltHex || !expectedHex) return false;
  const salt = hexToBytes(saltHex);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const candidateHex = bytesToHex(new Uint8Array(derived));
  return constantTimeEqual(candidateHex, expectedHex);
}

interface AuthTokenPayload {
  sub: string;
  un: string;
  tv: number;
  iat: number;
  exp: number;
}

async function signAuthToken(
  payload: AuthTokenPayload,
  secret: string
): Promise<string> {
  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyAuthToken(
  token: string,
  secret: string
): Promise<AuthTokenPayload | null> {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const expectedSig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signingInput)
  );
  const expectedSigB64 = toBase64Url(new Uint8Array(expectedSig));
  if (!constantTimeEqual(sigB64, expectedSigB64)) return null;

  const payloadBytes = fromBase64Url(payloadB64);
  if (!payloadBytes) return null;
  try {
    const parsed = JSON.parse(
      new TextDecoder().decode(payloadBytes)
    ) as AuthTokenPayload;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.tv !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, PATCH, DELETE, OPTIONS'
  );
  headers.set(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Teacher-Token, X-Admin-Password, Range'
  );
  headers.set(
    'Access-Control-Expose-Headers',
    'Content-Length, Content-Range, Accept-Ranges'
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(data: unknown, status = 200): Response {
  return withCors(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
  );
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor;
        cursor += 1;
        results[idx] = await mapper(items[idx], idx);
      }
    })
  );
  return results;
}

export class ClassroomRoom extends DurableObject<Env> {
  private sql: SqlStorage;
  private lastCursorAtByParticipant = new Map<string, number>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.ensureSchema();
    });
  }

  private ensureColumn(table: string, column: string, definition: string): void {
    const cols = this.sql
      .exec<{ name: string }>(`PRAGMA table_info(${table})`)
      .toArray();
    if (!cols.some((c) => c.name === column)) {
      this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  private ensureSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        code TEXT NOT NULL,
        title TEXT NOT NULL,
        teacher_name TEXT NOT NULL,
        teacher_token_hash TEXT NOT NULL,
        owner_user_id TEXT,
        assets_version INTEGER NOT NULL DEFAULT 1,
        controls_json TEXT NOT NULL,
        audio_playback_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pages (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        natural_width INTEGER NOT NULL,
        natural_height INTEGER NOT NULL,
        source_page_number INTEGER NOT NULL,
        engine_preset TEXT NOT NULL,
        content_type TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        image_data BLOB NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audio_meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT NOT NULL,
        content_type TEXT NOT NULL,
        total_bytes INTEGER NOT NULL,
        chunk_count INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audio_chunks (
        chunk_index INTEGER PRIMARY KEY,
        data BLOB NOT NULL
      );

      CREATE TABLE IF NOT EXISTS participants (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        current_page_index INTEGER NOT NULL DEFAULT 0,
        submitted_at INTEGER,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS boards (
        board_key TEXT NOT NULL,
        page_id TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (board_key, page_id)
      );

      CREATE TABLE IF NOT EXISTS teacher_sessions (
        token_hash TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS registry_rooms (
        code TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        owner_user_id TEXT
      );

      CREATE TABLE IF NOT EXISTS registry_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        token_version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_login_at INTEGER
      );
    `);

    this.ensureColumn('room_meta', 'owner_user_id', 'TEXT');
    this.ensureColumn('registry_rooms', 'owner_user_id', 'TEXT');
    this.ensureColumn('participants', 'hand_raised_at', 'INTEGER');
    this.ensureColumn(
      'participants',
      'trophies_count',
      'INTEGER NOT NULL DEFAULT 0'
    );
  }

  private async destroyRoomStorage(
    closeReason: string,
    notifyPayload?: unknown
  ): Promise<void> {
    const currentCode = this.getRoomMeta()?.code ?? null;
    const encoded = notifyPayload ? JSON.stringify(notifyPayload) : null;
    for (const ws of this.ctx.getWebSockets()) {
      try {
        if (encoded) {
          ws.send(encoded);
        }
        ws.close(1000, closeReason);
      } catch {
        // Ignore already-closed sockets
      }
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();

    if (currentCode) {
      try {
        const registry = this.env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
        await registry.registryUnregisterRoom(currentCode);
      } catch {
        // Ignore registry cleanup errors
      }
    }
  }

  async alarm(): Promise<void> {
    // Clean up expired classroom data after inactivity TTL
    await this.destroyRoomStorage('Room expired');
  }

  private async touchExpiry(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
  }

  private getRoomMeta(): RoomMetaRow | null {
    try {
      const rows = this.sql
        .exec<RoomMetaRow>('SELECT * FROM room_meta WHERE id = 1')
        .toArray();
      return rows[0] ?? null;
    } catch {
      return null;
    }
  }

  private async verifyTeacherToken(
    meta: RoomMetaRow,
    token: string | null
  ): Promise<boolean> {
    if (!token) return false;
    const candidateHash = await sha256Hex(token);
    if (constantTimeEqual(candidateHash, meta.teacher_token_hash)) {
      return true;
    }
    const sessionRow = this.sql
      .exec<{ token_hash: string }>(
        'SELECT token_hash FROM teacher_sessions WHERE token_hash = ? LIMIT 1',
        candidateHash
      )
      .toArray()[0];
    return Boolean(sessionRow);
  }

  private listPagesMeta(): RoomPageMeta[] {
    const rows = this.sql
      .exec<{
        id: string;
        name: string;
        natural_width: number;
        natural_height: number;
        source_page_number: number;
        engine_preset: string;
        content_type: string;
        sort_order: number;
      }>(
        `SELECT id, name, natural_width, natural_height, source_page_number, engine_preset, content_type, sort_order
         FROM pages
         ORDER BY sort_order ASC, source_page_number ASC`
      )
      .toArray();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      naturalWidth: r.natural_width,
      naturalHeight: r.natural_height,
      sourcePageNumber: r.source_page_number,
      enginePreset: r.engine_preset,
      contentType: r.content_type,
      sortOrder: r.sort_order,
    }));
  }

  private getAudioMeta(): RoomAudioMeta | null {
    const rows = this.sql
      .exec<{
        name: string;
        content_type: string;
        total_bytes: number;
        chunk_count: number;
      }>('SELECT name, content_type, total_bytes, chunk_count FROM audio_meta WHERE id = 1')
      .toArray();
    const row = rows[0];
    if (!row) return null;
    return {
      name: row.name,
      contentType: row.content_type,
      totalBytes: row.total_bytes,
      chunkCount: row.chunk_count,
    };
  }

  private getControls(meta: RoomMetaRow): RoomControls {
    try {
      return {
        ...DEFAULT_CONTROLS,
        ...(JSON.parse(meta.controls_json) as Partial<RoomControls>),
      };
    } catch {
      return { ...DEFAULT_CONTROLS };
    }
  }

  private getAudioPlayback(meta: RoomMetaRow): AudioPlaybackState {
    try {
      return {
        ...DEFAULT_AUDIO_PLAYBACK,
        ...(JSON.parse(meta.audio_playback_json) as Partial<AudioPlaybackState>),
      };
    } catch {
      return { ...DEFAULT_AUDIO_PLAYBACK };
    }
  }

  private getOnlineParticipantIds(exceptWs?: WebSocket): Set<string> {
    const online = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exceptWs) continue;
      if (typeof ws.readyState === 'number' && ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.participantId) {
        online.add(att.participantId);
      }
    }
    return online;
  }

  private listParticipants(exceptWs?: WebSocket): ParticipantInfo[] {
    const onlineSet = this.getOnlineParticipantIds(exceptWs);
    const audioBlockedIds = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exceptWs) continue;
      if (typeof ws.readyState === 'number' && ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.role === 'student' && att.audioBlocked && att.participantId) {
        audioBlockedIds.add(att.participantId);
      }
    }
    const rows = this.sql
      .exec<{
        id: string;
        name: string;
        role: 'teacher' | 'student';
        current_page_index: number;
        submitted_at: number | null;
        hand_raised_at: number | null;
        trophies_count: number;
        updated_at: number;
      }>(
        `SELECT id, name, role, current_page_index, submitted_at, hand_raised_at, trophies_count, updated_at
         FROM participants
         ORDER BY CASE WHEN role = 'teacher' THEN 0 ELSE 1 END, updated_at DESC`
      )
      .toArray();

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      online: onlineSet.has(r.id),
      currentPageIndex: r.current_page_index,
      submittedAt: r.submitted_at,
      handRaisedAt: r.hand_raised_at ?? null,
      trophiesCount: typeof r.trophies_count === 'number' ? r.trophies_count : 0,
      audioBlocked: audioBlockedIds.has(r.id),
      updatedAt: r.updated_at,
    }));
  }

  private getAllStudentBoardKeys(): string[] {
    return this.sql
      .exec<{ id: string }>("SELECT id FROM participants WHERE role = 'student'")
      .toArray()
      .map((r) => r.id);
  }

  private getStudentVisibleBoardKeys(
    participantId: string,
    controls: RoomControls
  ): string[] {
    const keys = new Set<string>(['shared', participantId]);
    if (controls.spotlightBoardKey) {
      keys.add(controls.spotlightBoardKey);
    }
    if (controls.peerViewEnabled) {
      for (const sid of this.getAllStudentBoardKeys()) {
        keys.add(sid);
      }
    } else if (
      controls.peerGradingEnabled &&
      controls.peerGradingAssignments?.[participantId]
    ) {
      keys.add(controls.peerGradingAssignments[participantId]);
    }
    return Array.from(keys);
  }

  private getBoardsMap(boardKeys?: string[]): Record<string, Record<string, unknown>> {
    let rows: Array<{
      board_key: string;
      page_id: string;
      snapshot_json: string;
    }>;

    if (!boardKeys) {
      rows = this.sql
        .exec<{ board_key: string; page_id: string; snapshot_json: string }>(
          'SELECT board_key, page_id, snapshot_json FROM boards'
        )
        .toArray();
    } else if (boardKeys.length === 0) {
      rows = [];
    } else {
      const placeholders = boardKeys.map(() => '?').join(',');
      rows = this.sql
        .exec<{ board_key: string; page_id: string; snapshot_json: string }>(
          `SELECT board_key, page_id, snapshot_json FROM boards WHERE board_key IN (${placeholders})`,
          ...boardKeys
        )
        .toArray();
    }

    const result: Record<string, Record<string, unknown>> = {};
    for (const r of rows) {
      if (!result[r.board_key]) {
        result[r.board_key] = {};
      }
      try {
        result[r.board_key][r.page_id] = JSON.parse(r.snapshot_json);
      } catch {
        // Skip malformed entry
      }
    }
    return result;
  }

  private listAllowedPagesForRole(
    meta: RoomMetaRow,
    role: 'teacher' | 'student',
    controlsOverride?: RoomControls
  ): RoomPageMeta[] {
    const allPages = this.listPagesMeta();
    if (role !== 'student') return allPages;
    const controls = controlsOverride ?? this.getControls(meta);
    if (!Array.isArray(controls.allowedPageIds)) return allPages;
    const allowedSet = new Set(controls.allowedPageIds);
    return allPages.filter((p) => allowedSet.has(p.id));
  }

  private buildRoomSummaryForRole(
    meta: RoomMetaRow,
    role: 'teacher' | 'student'
  ) {
    const controls = this.getControls(meta);
    return {
      code: meta.code,
      title: meta.title,
      teacherName: meta.teacher_name,
      assetsVersion: meta.assets_version,
      controls,
      audioPlayback: this.getAudioPlayback(meta),
      pages: this.listAllowedPagesForRole(meta, role, controls),
      audio: this.getAudioMeta(),
      createdAt: meta.created_at,
    };
  }

  private buildRoomSummary(meta: RoomMetaRow) {
    return this.buildRoomSummaryForRole(meta, 'teacher');
  }

  private broadcastAssetsUpdated(meta: RoomMetaRow): void {
    const teacherPayload = JSON.stringify({
      type: 'assets_updated',
      room: this.buildRoomSummaryForRole(meta, 'teacher'),
    });
    const studentPayload = JSON.stringify({
      type: 'assets_updated',
      room: this.buildRoomSummaryForRole(meta, 'student'),
    });
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      try {
        ws.send(att?.role === 'teacher' ? teacherPayload : studentPayload);
      } catch {
        // Ignore stale socket
      }
    }
  }

  private broadcastAll(payload: unknown, exceptWs?: WebSocket): void {
    const text = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exceptWs) continue;
      try {
        ws.send(text);
      } catch {
        // Ignore stale socket
      }
    }
  }

  private broadcastPresence(exceptWs?: WebSocket): void {
    this.broadcastAll(
      {
        type: 'presence_update',
        participants: this.listParticipants(exceptWs),
      },
      exceptWs
    );
  }

  private listViewPresence(exceptWs?: WebSocket): ViewPresenceItem[] {
    const byParticipant = new Map<string, ViewPresenceItem>();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exceptWs) continue;
      if (typeof ws.readyState === 'number' && ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att?.participantId || !att.viewBoardKey) continue;
      const item: ViewPresenceItem = {
        participantId: att.participantId,
        name: att.name,
        role: att.role,
        boardKey: att.viewBoardKey,
        pageIndex: att.viewPageIndex ?? 0,
        secondaryPageIndex: att.viewSecondaryPageIndex ?? null,
        updatedAt: att.viewUpdatedAt ?? 0,
      };
      const existing = byParticipant.get(att.participantId);
      if (!existing || item.updatedAt >= existing.updatedAt) {
        byParticipant.set(att.participantId, item);
      }
    }
    return Array.from(byParticipant.values());
  }

  private broadcastViewPresence(exceptWs?: WebSocket): void {
    this.broadcastAll(
      {
        type: 'view_presence',
        viewers: this.listViewPresence(exceptWs),
      },
      exceptWs
    );
  }

  async exists(): Promise<boolean> {
    return this.getRoomMeta() !== null;
  }

  async getDashboardItem(options: {
    teacherToken?: string | null;
    ownerUserId?: string | null;
    isAdmin?: boolean;
  }): Promise<DashboardRoomItem | null> {
    const meta = this.getRoomMeta();
    if (!meta) return null;

    if (!options.isAdmin) {
      const ownsRoom =
        Boolean(options.ownerUserId) &&
        Boolean(meta.owner_user_id) &&
        meta.owner_user_id === options.ownerUserId;
      if (!ownsRoom) {
        const ok = await this.verifyTeacherToken(
          meta,
          options.teacherToken ?? null
        );
        if (!ok) return null;
      }
    }

    const participants = this.listParticipants();
    const teacherOnline = participants.some(
      (p) => p.role === 'teacher' && p.online
    );
    const students = participants.filter((p) => p.role === 'student');
    const onlineStudents = students.filter((p) => p.online).length;
    const totalStudents = students.length;
    const submittedStudents = students.filter(
      (p) => p.submittedAt !== null
    ).length;

    const pagesCount =
      this.sql
        .exec<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM pages')
        .toArray()[0]?.cnt ?? 0;

    const audioMeta = this.getAudioMeta();
    const controls = this.getControls(meta);
    const scheduledAlarm = await this.ctx.storage.getAlarm();
    const expiresAt = scheduledAlarm ?? meta.created_at + ROOM_TTL_MS;
    const lastActiveAt = Math.max(meta.created_at, expiresAt - ROOM_TTL_MS);

    return {
      code: meta.code,
      title: meta.title,
      teacherName: meta.teacher_name,
      ownerUserId: meta.owner_user_id ?? null,
      collaborationMode: controls.collaborationMode,
      teacherOnline,
      onlineStudents,
      totalStudents,
      submittedStudents,
      pagesCount,
      hasAudio: Boolean(audioMeta),
      audioName: audioMeta?.name ?? null,
      drawingLocked: controls.drawingLocked,
      pageLock: controls.pageLock,
      createdAt: meta.created_at,
      lastActiveAt,
      expiresAt,
      students: students.map((s) => ({
        id: s.id,
        name: s.name,
        online: s.online,
        currentPageIndex: s.currentPageIndex,
        submittedAt: s.submittedAt,
        updatedAt: s.updatedAt,
      })),
    };
  }

  async issueOwnerTeacherToken(
    ownerUserId: string
  ): Promise<{ teacherToken: string; teacherName: string } | null> {
    this.ensureSchema();
    const meta = this.getRoomMeta();
    if (!meta || !meta.owner_user_id || meta.owner_user_id !== ownerUserId) {
      return null;
    }
    const token = generateSecureToken();
    const tokenHash = await sha256Hex(token);
    this.sql.exec(
      'INSERT OR REPLACE INTO teacher_sessions (token_hash, created_at) VALUES (?, ?)',
      tokenHash,
      Date.now()
    );
    return { teacherToken: token, teacherName: meta.teacher_name };
  }

  async deleteRoomByOwner(ownerUserId: string): Promise<boolean> {
    this.ensureSchema();
    const meta = this.getRoomMeta();
    if (!meta || !meta.owner_user_id || meta.owner_user_id !== ownerUserId) {
      return false;
    }
    await this.destroyRoomStorage('Room closed by teacher', {
      type: 'room_closed',
      reason: 'Giáo viên đã đóng và xóa lớp học.',
    });
    return true;
  }

  async forceCloseByAdmin(): Promise<boolean> {
    const meta = this.getRoomMeta();
    if (!meta) return false;
    await this.destroyRoomStorage('Room closed by teacher', {
      type: 'room_closed',
      reason: 'Quản trị viên đã đóng và xóa lớp học.',
    });
    return true;
  }

  async issueAdminTeacherToken(): Promise<{ teacherToken: string } | null> {
    this.ensureSchema();
    const meta = this.getRoomMeta();
    if (!meta) return null;
    const token = generateSecureToken();
    const tokenHash = await sha256Hex(token);
    this.sql.exec(
      'INSERT OR REPLACE INTO teacher_sessions (token_hash, created_at) VALUES (?, ?)',
      tokenHash,
      Date.now()
    );
    return { teacherToken: token };
  }

  // --- Registry singleton RPC methods (only called on REGISTRY_DO_NAME) ---

  async registryRegisterRoom(
    code: string,
    createdAt: number,
    ownerUserId?: string | null
  ): Promise<void> {
    this.ensureSchema();
    const clean = normalizeCode(code);
    if (!clean) return;
    const existing = this.sql
      .exec<{ owner_user_id: string | null }>(
        'SELECT owner_user_id FROM registry_rooms WHERE code = ? LIMIT 1',
        clean
      )
      .toArray()[0];
    const resolvedOwnerId =
      ownerUserId !== undefined
        ? ownerUserId
        : (existing?.owner_user_id ?? null);
    this.sql.exec(
      `INSERT OR REPLACE INTO registry_rooms (code, created_at, updated_at, owner_user_id)
       VALUES (?, ?, ?, ?)`,
      clean,
      createdAt,
      Date.now(),
      resolvedOwnerId
    );
  }

  async registryListRoomsByOwner(ownerUserId: string): Promise<string[]> {
    this.ensureSchema();
    return this.sql
      .exec<{ code: string }>(
        'SELECT code FROM registry_rooms WHERE owner_user_id = ? ORDER BY created_at DESC LIMIT 100',
        ownerUserId
      )
      .toArray()
      .map((r) => r.code);
  }

  private getOrCreateAuthSecret(envAuthSecret?: string): string {
    if (envAuthSecret && envAuthSecret.trim().length >= 16) {
      return envAuthSecret.trim();
    }
    const existing = this.getRegistryConfigValue('auth_hmac_secret');
    if (existing && existing.length >= 32) {
      return existing;
    }
    const secret = generateSecureToken() + generateSecureToken();
    this.sql.exec(
      `INSERT OR REPLACE INTO registry_config (key, value) VALUES ('auth_hmac_secret', ?)`,
      secret
    );
    return secret;
  }

  private mapUserRow(row: {
    id: string;
    username: string;
    display_name: string;
    status: string;
    created_at: number;
    updated_at: number;
    last_login_at: number | null;
  }): TeacherAccount {
    const status: AccountStatus =
      row.status === 'active' || row.status === 'disabled'
        ? row.status
        : 'pending';
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastLoginAt: row.last_login_at,
    };
  }

  async registryRegisterUser(params: {
    username: string;
    displayName?: string;
    password: string;
    inviteCode?: string;
    envAuthSecret?: string;
  }): Promise<
    | { ok: true; user: TeacherAccount; token: string }
    | { ok: false; error: string; statusCode?: number }
  > {
    this.ensureSchema();
    const username = (params.username ?? '').trim().toLowerCase();
    if (!USERNAME_REGEX.test(username)) {
      return {
        ok: false,
        statusCode: 400,
        error:
          'Tên đăng nhập dài 3–32 ký tự, chỉ gồm chữ thường, số, dấu chấm (.), gạch dưới (_) hoặc gạch ngang (-).',
      };
    }
    const password = params.password ?? '';
    if (password.length < 6 || password.length > 128) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Mật khẩu phải từ 6 đến 128 ký tự.',
      };
    }

    const existing = this.sql
      .exec<{ id: string }>(
        'SELECT id FROM users WHERE username = ? LIMIT 1',
        username
      )
      .toArray()[0];
    if (existing) {
      return {
        ok: false,
        statusCode: 409,
        error: 'Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác.',
      };
    }

    const displayName =
      (params.displayName ?? '').trim().slice(0, 60) || username;
    const configuredInvite = (
      this.getRegistryConfigValue('teacher_invite_code') ?? ''
    ).trim();
    const submittedInvite = (params.inviteCode ?? '').trim();

    let status: AccountStatus = 'pending';
    if (submittedInvite) {
      if (!configuredInvite) {
        return {
          ok: false,
          statusCode: 400,
          error:
            'Hệ thống hiện chưa thiết lập Mã mời. Bạn có thể bỏ trống Mã mời để đăng ký chờ Admin duyệt.',
        };
      }
      if (!constantTimeEqual(submittedInvite, configuredInvite)) {
        return {
          ok: false,
          statusCode: 400,
          error: 'Mã mời không chính xác.',
        };
      }
      status = 'active';
    }

    const now = Date.now();
    const id = crypto.randomUUID();
    const passwordHash = await hashPasswordPBKDF2(password);
    this.sql.exec(
      `INSERT INTO users (
        id, username, display_name, password_hash, status,
        token_version, created_at, updated_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      id,
      username,
      displayName,
      passwordHash,
      status,
      now,
      now,
      now
    );

    const secret = this.getOrCreateAuthSecret(params.envAuthSecret);
    const token = await signAuthToken(
      {
        sub: id,
        un: username,
        tv: 1,
        iat: now,
        exp: now + USER_SESSION_TTL_MS,
      },
      secret
    );

    const user: TeacherAccount = {
      id,
      username,
      displayName,
      status,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };

    return { ok: true, user, token };
  }

  async registryLoginUser(params: {
    username: string;
    password: string;
    envAuthSecret?: string;
  }): Promise<
    | { ok: true; user: TeacherAccount; token: string }
    | { ok: false; error: string; statusCode?: number }
  > {
    this.ensureSchema();
    const username = (params.username ?? '').trim().toLowerCase();
    const password = params.password ?? '';
    if (!username || !password) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.',
      };
    }

    const row = this.sql
      .exec<{
        id: string;
        username: string;
        display_name: string;
        password_hash: string;
        status: string;
        token_version: number;
        created_at: number;
        updated_at: number;
        last_login_at: number | null;
      }>(
        `SELECT id, username, display_name, password_hash, status,
                token_version, created_at, updated_at, last_login_at
         FROM users WHERE username = ? LIMIT 1`,
        username
      )
      .toArray()[0];

    if (!row || !(await verifyPasswordPBKDF2(password, row.password_hash))) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      };
    }

    const now = Date.now();
    this.sql.exec(
      'UPDATE users SET last_login_at = ? WHERE id = ?',
      now,
      row.id
    );

    const secret = this.getOrCreateAuthSecret(params.envAuthSecret);
    const token = await signAuthToken(
      {
        sub: row.id,
        un: row.username,
        tv: row.token_version,
        iat: now,
        exp: now + USER_SESSION_TTL_MS,
      },
      secret
    );

    const user = this.mapUserRow({ ...row, last_login_at: now });
    return { ok: true, user, token };
  }

  async registryVerifyUserToken(
    token: string | null,
    envAuthSecret?: string
  ): Promise<TeacherAccount | null> {
    this.ensureSchema();
    if (!token || !token.trim()) return null;
    const secret = this.getOrCreateAuthSecret(envAuthSecret);
    const payload = await verifyAuthToken(token, secret);
    if (!payload) return null;

    const row = this.sql
      .exec<{
        id: string;
        username: string;
        display_name: string;
        status: string;
        token_version: number;
        created_at: number;
        updated_at: number;
        last_login_at: number | null;
      }>(
        `SELECT id, username, display_name, status, token_version,
                created_at, updated_at, last_login_at
         FROM users WHERE id = ? LIMIT 1`,
        payload.sub
      )
      .toArray()[0];

    if (!row || row.token_version !== payload.tv) {
      return null;
    }
    return this.mapUserRow(row);
  }

  async registryRedeemInviteCode(params: {
    userId: string;
    inviteCode: string;
  }): Promise<
    | { ok: true; user: TeacherAccount }
    | { ok: false; error: string; statusCode?: number }
  > {
    this.ensureSchema();
    const configuredInvite = (
      this.getRegistryConfigValue('teacher_invite_code') ?? ''
    ).trim();
    const submittedInvite = (params.inviteCode ?? '').trim();

    if (!configuredInvite) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Hiện chưa có Mã mời kích hoạt nhanh. Vui lòng nhờ Admin duyệt trực tiếp.',
      };
    }
    if (!submittedInvite || !constantTimeEqual(submittedInvite, configuredInvite)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Mã mời không chính xác.',
      };
    }

    const row = this.sql
      .exec<{
        id: string;
        username: string;
        display_name: string;
        status: string;
        created_at: number;
        updated_at: number;
        last_login_at: number | null;
      }>(
        `SELECT id, username, display_name, status, created_at, updated_at, last_login_at
         FROM users WHERE id = ? LIMIT 1`,
        params.userId
      )
      .toArray()[0];

    if (!row) {
      return { ok: false, statusCode: 404, error: 'Không tìm thấy tài khoản.' };
    }
    if (row.status === 'disabled') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Tài khoản này đang bị khóa bởi Admin.',
      };
    }

    const now = Date.now();
    this.sql.exec(
      "UPDATE users SET status = 'active', updated_at = ? WHERE id = ?",
      now,
      row.id
    );
    return {
      ok: true,
      user: this.mapUserRow({ ...row, status: 'active', updated_at: now }),
    };
  }

  async registryUpdateOwnProfile(params: {
    userId: string;
    displayName?: string;
    currentPassword?: string;
    newPassword?: string;
    envAuthSecret?: string;
  }): Promise<
    | { ok: true; user: TeacherAccount; token?: string }
    | { ok: false; error: string; statusCode?: number }
  > {
    this.ensureSchema();
    const row = this.sql
      .exec<{
        id: string;
        username: string;
        display_name: string;
        password_hash: string;
        status: string;
        token_version: number;
        created_at: number;
        updated_at: number;
        last_login_at: number | null;
      }>(
        `SELECT id, username, display_name, password_hash, status,
                token_version, created_at, updated_at, last_login_at
         FROM users WHERE id = ? LIMIT 1`,
        params.userId
      )
      .toArray()[0];

    if (!row) {
      return { ok: false, statusCode: 404, error: 'Không tìm thấy tài khoản.' };
    }

    const nextDisplayName =
      typeof params.displayName === 'string' && params.displayName.trim()
        ? params.displayName.trim().slice(0, 60)
        : row.display_name;

    let nextHash = row.password_hash;
    let nextTokenVersion = row.token_version;
    let issuedToken: string | undefined;
    const now = Date.now();

    if (typeof params.newPassword === 'string' && params.newPassword.length > 0) {
      if (!params.currentPassword) {
        return {
          ok: false,
          statusCode: 400,
          error: 'Vui lòng nhập mật khẩu hiện tại để đổi mật khẩu.',
        };
      }
      const valid = await verifyPasswordPBKDF2(
        params.currentPassword,
        row.password_hash
      );
      if (!valid) {
        return {
          ok: false,
          statusCode: 401,
          error: 'Mật khẩu hiện tại không chính xác.',
        };
      }
      if (params.newPassword.length < 6 || params.newPassword.length > 128) {
        return {
          ok: false,
          statusCode: 400,
          error: 'Mật khẩu mới phải từ 6 đến 128 ký tự.',
        };
      }
      nextHash = await hashPasswordPBKDF2(params.newPassword);
      nextTokenVersion += 1;
      const secret = this.getOrCreateAuthSecret(params.envAuthSecret);
      issuedToken = await signAuthToken(
        {
          sub: row.id,
          un: row.username,
          tv: nextTokenVersion,
          iat: now,
          exp: now + USER_SESSION_TTL_MS,
        },
        secret
      );
    }

    this.sql.exec(
      `UPDATE users SET display_name = ?, password_hash = ?, token_version = ?, updated_at = ?
       WHERE id = ?`,
      nextDisplayName,
      nextHash,
      nextTokenVersion,
      now,
      row.id
    );

    const updatedUser = this.mapUserRow({
      ...row,
      display_name: nextDisplayName,
      updated_at: now,
    });
    return { ok: true, user: updatedUser, token: issuedToken };
  }

  async registryAdminListUsersAndInvite(): Promise<{
    users: TeacherAccount[];
    inviteCode: string | null;
  }> {
    this.ensureSchema();
    const rows = this.sql
      .exec<{
        id: string;
        username: string;
        display_name: string;
        status: string;
        created_at: number;
        updated_at: number;
        last_login_at: number | null;
      }>(
        `SELECT id, username, display_name, status, created_at, updated_at, last_login_at
         FROM users
         ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, created_at DESC`
      )
      .toArray();
    const inviteRaw = this.getRegistryConfigValue('teacher_invite_code');
    return {
      users: rows.map((r) => this.mapUserRow(r)),
      inviteCode: inviteRaw && inviteRaw.trim() ? inviteRaw.trim() : null,
    };
  }

  async registryAdminCreateUser(params: {
    username: string;
    displayName?: string;
    password: string;
    status?: AccountStatus;
  }): Promise<
    { ok: true; user: TeacherAccount } | { ok: false; error: string; statusCode?: number }
  > {
    this.ensureSchema();
    const username = (params.username ?? '').trim().toLowerCase();
    if (!USERNAME_REGEX.test(username)) {
      return {
        ok: false,
        statusCode: 400,
        error:
          'Tên đăng nhập dài 3–32 ký tự, chỉ gồm chữ thường, số, dấu chấm (.), gạch dưới (_) hoặc gạch ngang (-).',
      };
    }
    const password = params.password ?? '';
    if (password.length < 6 || password.length > 128) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Mật khẩu phải từ 6 đến 128 ký tự.',
      };
    }
    const existing = this.sql
      .exec<{ id: string }>(
        'SELECT id FROM users WHERE username = ? LIMIT 1',
        username
      )
      .toArray()[0];
    if (existing) {
      return {
        ok: false,
        statusCode: 409,
        error: 'Tên đăng nhập này đã tồn tại.',
      };
    }

    const displayName =
      (params.displayName ?? '').trim().slice(0, 60) || username;
    const status: AccountStatus =
      params.status === 'pending' || params.status === 'disabled'
        ? params.status
        : 'active';
    const now = Date.now();
    const id = crypto.randomUUID();
    const passwordHash = await hashPasswordPBKDF2(password);
    this.sql.exec(
      `INSERT INTO users (
        id, username, display_name, password_hash, status,
        token_version, created_at, updated_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
      id,
      username,
      displayName,
      passwordHash,
      status,
      now,
      now
    );

    return {
      ok: true,
      user: {
        id,
        username,
        displayName,
        status,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      },
    };
  }

  async registryAdminUpdateUser(params: {
    userId: string;
    status?: AccountStatus;
    displayName?: string;
    newPassword?: string;
  }): Promise<
    { ok: true; user: TeacherAccount } | { ok: false; error: string; statusCode?: number }
  > {
    this.ensureSchema();
    const row = this.sql
      .exec<{
        id: string;
        username: string;
        display_name: string;
        password_hash: string;
        status: string;
        token_version: number;
        created_at: number;
        updated_at: number;
        last_login_at: number | null;
      }>(
        `SELECT id, username, display_name, password_hash, status,
                token_version, created_at, updated_at, last_login_at
         FROM users WHERE id = ? LIMIT 1`,
        params.userId
      )
      .toArray()[0];

    if (!row) {
      return { ok: false, statusCode: 404, error: 'Không tìm thấy tài khoản.' };
    }

    const nextStatus: AccountStatus =
      params.status === 'active' ||
      params.status === 'pending' ||
      params.status === 'disabled'
        ? params.status
        : (row.status as AccountStatus);
    const nextDisplayName =
      typeof params.displayName === 'string' && params.displayName.trim()
        ? params.displayName.trim().slice(0, 60)
        : row.display_name;

    let nextHash = row.password_hash;
    let nextTokenVersion = row.token_version;
    if (typeof params.newPassword === 'string' && params.newPassword.length > 0) {
      if (params.newPassword.length < 6 || params.newPassword.length > 128) {
        return {
          ok: false,
          statusCode: 400,
          error: 'Mật khẩu mới phải từ 6 đến 128 ký tự.',
        };
      }
      nextHash = await hashPasswordPBKDF2(params.newPassword);
      nextTokenVersion += 1;
    }
    if (nextStatus === 'disabled' && row.status !== 'disabled') {
      nextTokenVersion += 1;
    }

    const now = Date.now();
    this.sql.exec(
      `UPDATE users SET status = ?, display_name = ?, password_hash = ?, token_version = ?, updated_at = ?
       WHERE id = ?`,
      nextStatus,
      nextDisplayName,
      nextHash,
      nextTokenVersion,
      now,
      row.id
    );

    return {
      ok: true,
      user: this.mapUserRow({
        ...row,
        status: nextStatus,
        display_name: nextDisplayName,
        updated_at: now,
      }),
    };
  }

  async registryAdminDeleteUser(userId: string): Promise<boolean> {
    this.ensureSchema();
    const existing = this.sql
      .exec<{ id: string }>('SELECT id FROM users WHERE id = ? LIMIT 1', userId)
      .toArray()[0];
    if (!existing) return false;
    this.sql.exec('DELETE FROM users WHERE id = ?', userId);
    return true;
  }

  async registryAdminSetInviteCode(
    inviteCode: string | null
  ): Promise<{ inviteCode: string | null }> {
    this.ensureSchema();
    const clean = (inviteCode ?? '').trim().slice(0, 40);
    if (!clean) {
      this.sql.exec(
        "DELETE FROM registry_config WHERE key = 'teacher_invite_code'"
      );
      return { inviteCode: null };
    }
    this.sql.exec(
      `INSERT OR REPLACE INTO registry_config (key, value) VALUES ('teacher_invite_code', ?)`,
      clean
    );
    return { inviteCode: clean };
  }

  async registryUnregisterRoom(code: string): Promise<void> {
    this.ensureSchema();
    const clean = normalizeCode(code);
    if (!clean) return;
    this.sql.exec('DELETE FROM registry_rooms WHERE code = ?', clean);
  }

  async registryListRoomCodes(): Promise<string[]> {
    this.ensureSchema();
    return this.sql
      .exec<{ code: string }>(
        'SELECT code FROM registry_rooms ORDER BY created_at DESC LIMIT 300'
      )
      .toArray()
      .map((r) => r.code);
  }

  private getRegistryConfigValue(key: string): string | null {
    const row = this.sql
      .exec<{ value: string }>(
        'SELECT value FROM registry_config WHERE key = ? LIMIT 1',
        key
      )
      .toArray()[0];
    return row?.value ?? null;
  }

  async registryGetAdminStatus(
    envAdminPassword?: string
  ): Promise<{ configured: boolean }> {
    this.ensureSchema();
    const customHash = this.getRegistryConfigValue('admin_password_hash');
    if (customHash) {
      return { configured: true };
    }
    if (envAdminPassword && envAdminPassword.trim().length > 0) {
      return { configured: true };
    }
    return { configured: false };
  }

  async registryVerifyAdminPassword(
    candidate: string | null,
    envAdminPassword?: string
  ): Promise<boolean> {
    this.ensureSchema();
    if (!candidate || !candidate.trim()) return false;

    const customHash = this.getRegistryConfigValue('admin_password_hash');
    const customSalt = this.getRegistryConfigValue('admin_password_salt');
    if (customHash && customSalt) {
      const candidateHash = await sha256Hex(`${customSalt}:${candidate}`);
      return constantTimeEqual(candidateHash, customHash);
    }

    if (envAdminPassword && envAdminPassword.trim().length > 0) {
      const expectedHash = await sha256Hex(envAdminPassword);
      const candidateHash = await sha256Hex(candidate);
      return constantTimeEqual(candidateHash, expectedHash);
    }

    return false;
  }

  async registrySetAdminPassword(params: {
    currentPassword?: string | null;
    newPassword: string;
    envAdminPassword?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    this.ensureSchema();
    const nextPwd = params.newPassword ?? '';
    if (nextPwd.trim().length < 4) {
      return {
        ok: false,
        error: 'Mật khẩu Admin phải có ít nhất 4 ký tự.',
      };
    }

    const status = await this.registryGetAdminStatus(params.envAdminPassword);
    if (status.configured) {
      const valid = await this.registryVerifyAdminPassword(
        params.currentPassword ?? null,
        params.envAdminPassword
      );
      if (!valid) {
        return {
          ok: false,
          error: 'Mật khẩu Admin hiện tại không chính xác.',
        };
      }
    }

    const salt = generateSecureToken();
    const hash = await sha256Hex(`${salt}:${nextPwd}`);
    this.sql.exec(
      `INSERT OR REPLACE INTO registry_config (key, value) VALUES ('admin_password_salt', ?)`,
      salt
    );
    this.sql.exec(
      `INSERT OR REPLACE INTO registry_config (key, value) VALUES ('admin_password_hash', ?)`,
      hash
    );
    return { ok: true };
  }

  async createRoom(params: {
    code: string;
    title: string;
    teacherName: string;
    teacherToken: string;
    ownerUserId?: string | null;
    collaborationMode?: CollaborationMode;
  }) {
    this.ensureSchema();
    const tokenHash = await sha256Hex(params.teacherToken);
    const controls: RoomControls = {
      ...DEFAULT_CONTROLS,
      collaborationMode: params.collaborationMode ?? 'individual',
    };
    const now = Date.now();

    this.sql.exec(
      `INSERT OR REPLACE INTO room_meta (
        id, code, title, teacher_name, teacher_token_hash, owner_user_id,
        assets_version, controls_json, audio_playback_json, created_at
      ) VALUES (1, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      params.code,
      params.title,
      params.teacherName,
      tokenHash,
      params.ownerUserId ?? null,
      JSON.stringify(controls),
      JSON.stringify(DEFAULT_AUDIO_PLAYBACK),
      now
    );

    this.sql.exec(
      `INSERT OR REPLACE INTO participants (id, name, role, current_page_index, submitted_at, updated_at)
       VALUES ('teacher', ?, 'teacher', 0, NULL, ?)`,
      params.teacherName,
      now
    );

    await this.touchExpiry();
    const meta = this.getRoomMeta()!;
    return this.buildRoomSummary(meta);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const meta = this.getRoomMeta();
    if (!meta) {
      return errorResponse('Không tìm thấy phòng học với mã lớp này.', 404);
    }

    await this.touchExpiry();
    const pathname = url.pathname;

    // WebSocket upgrade: /api/rooms/:code/ws
    if (pathname.endsWith('/ws')) {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return errorResponse('Expected WebSocket upgrade', 426);
      }

      const roleParam = url.searchParams.get('role') === 'teacher' ? 'teacher' : 'student';
      const token = url.searchParams.get('token');
      let participantId = url.searchParams.get('participantId')?.trim() || '';
      const name = (url.searchParams.get('name') || '').trim() || 'Student';

      if (roleParam === 'teacher') {
        const ok = await this.verifyTeacherToken(meta, token);
        if (!ok) {
          return errorResponse('Mã xác thực giáo viên không hợp lệ.', 403);
        }
        participantId = 'teacher';
        this.sql.exec(
          `INSERT OR REPLACE INTO participants (id, name, role, current_page_index, submitted_at, updated_at)
           VALUES ('teacher', ?, 'teacher', 0, NULL, ?)`,
          name || meta.teacher_name,
          Date.now()
        );
      } else {
        if (!participantId) {
          participantId = crypto.randomUUID();
        }
        const existing = this.sql
          .exec<{ submitted_at: number | null; current_page_index: number }>(
            'SELECT submitted_at, current_page_index FROM participants WHERE id = ?',
            participantId
          )
          .toArray()[0];

        this.sql.exec(
          `INSERT OR REPLACE INTO participants (id, name, role, current_page_index, submitted_at, updated_at)
           VALUES (?, ?, 'student', ?, ?, ?)`,
          participantId,
          name.slice(0, 60),
          existing?.current_page_index ?? 0,
          existing?.submitted_at ?? null,
          Date.now()
        );
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      this.ctx.acceptWebSocket(server);
      const attachment: SocketAttachment = {
        role: roleParam,
        participantId,
        name: name.slice(0, 60),
      };
      server.serializeAttachment(attachment);

      const controls = this.getControls(meta);
      const visibleBoardKeys =
        roleParam === 'teacher'
          ? undefined
          : this.getStudentVisibleBoardKeys(participantId, controls);

      const initialPayload = {
        type: 'room_state',
        selfParticipantId: participantId,
        selfRole: roleParam,
        serverTime: Date.now(),
        room: this.buildRoomSummaryForRole(meta, roleParam),
        participants: this.listParticipants(),
        viewers: this.listViewPresence(),
        boards: this.getBoardsMap(visibleBoardKeys),
      };

      server.send(JSON.stringify(initialPayload));
      this.broadcastPresence();

      return new Response(null, { status: 101, webSocket: client });
    }

    // DELETE /api/rooms/:code (teacher immediately closes and purges the classroom)
    if (request.method === 'DELETE' && /^\/api\/rooms\/[A-Z0-9]+$/i.test(pathname)) {
      const ok = await this.verifyTeacherToken(
        meta,
        request.headers.get('X-Teacher-Token')
      );
      if (!ok) {
        return errorResponse('Chỉ giáo viên mới có quyền đóng và xóa lớp học.', 403);
      }
      await this.destroyRoomStorage('Room closed by teacher', {
        type: 'room_closed',
        reason: 'Giáo viên đã đóng và xóa lớp học.',
      });
      return jsonResponse({ ok: true });
    }

    // GET /api/rooms/:code
    if (request.method === 'GET' && /^\/api\/rooms\/[A-Z0-9]+$/i.test(pathname)) {
      const isTeacher = await this.verifyTeacherToken(
        meta,
        request.headers.get('X-Teacher-Token')
      );
      return jsonResponse({
        room: this.buildRoomSummaryForRole(meta, isTeacher ? 'teacher' : 'student'),
        participants: this.listParticipants(),
      });
    }

    // POST /api/rooms/:code/join
    if (request.method === 'POST' && pathname.endsWith('/join')) {
      const body = (await request.json().catch(() => ({}))) as {
        name?: string;
        participantId?: string;
      };
      const cleanName = (body.name ?? '').trim().slice(0, 60);
      if (!cleanName) {
        return errorResponse('Vui lòng nhập tên học sinh để vào lớp.', 400);
      }
      const participantId =
        body.participantId && body.participantId.trim().length > 0
          ? body.participantId.trim()
          : crypto.randomUUID();
      const now = Date.now();
      const existing = this.sql
        .exec<{
          submitted_at: number | null;
          current_page_index: number;
          hand_raised_at: number | null;
          trophies_count: number;
        }>(
          'SELECT submitted_at, current_page_index, hand_raised_at, trophies_count FROM participants WHERE id = ?',
          participantId
        )
        .toArray()[0];

      this.sql.exec(
        `INSERT OR REPLACE INTO participants (id, name, role, current_page_index, submitted_at, hand_raised_at, trophies_count, updated_at)
         VALUES (?, ?, 'student', ?, ?, ?, ?, ?)`,
        participantId,
        cleanName,
        existing?.current_page_index ?? 0,
        existing?.submitted_at ?? null,
        existing?.hand_raised_at ?? null,
        existing?.trophies_count ?? 0,
        now
      );

      this.broadcastPresence();
      try {
        const registry = this.env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
        await registry.registryRegisterRoom(meta.code, meta.created_at);
      } catch {
        // Ignore registry sync error
      }
      return jsonResponse({
        participantId,
        name: cleanName,
        room: this.buildRoomSummaryForRole(meta, 'student'),
      });
    }

    // PUT /api/rooms/:code/pages/:pageId
    const pageUploadMatch = pathname.match(/\/pages\/([^/]+)$/);
    if (request.method === 'PUT' && pageUploadMatch) {
      const ok = await this.verifyTeacherToken(
        meta,
        request.headers.get('X-Teacher-Token')
      );
      if (!ok) return errorResponse('Chỉ giáo viên mới có quyền cập nhật trang đề.', 403);

      const pageId = decodeURIComponent(pageUploadMatch[1]);
      const contentType = request.headers.get('Content-Type') || 'image/jpeg';
      const buffer = await request.arrayBuffer();
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_PAGE_BYTES) {
        return errorResponse(
          'Ảnh trang vượt quá dung lượng cho phép (tối đa 7.5 MB mỗi trang).',
          413
        );
      }

      const name = url.searchParams.get('name') || `Trang ${pageId}`;
      const naturalWidth = Math.max(
        1,
        Number.parseInt(url.searchParams.get('width') || '1200', 10) || 1200
      );
      const naturalHeight = Math.max(
        1,
        Number.parseInt(url.searchParams.get('height') || '1600', 10) || 1600
      );
      const sourcePageNumber = Math.max(
        1,
        Number.parseInt(url.searchParams.get('sourcePageNumber') || '1', 10) || 1
      );
      const enginePreset = url.searchParams.get('enginePreset') || 'all';
      const sortOrder =
        Number.parseInt(url.searchParams.get('sortOrder') || '0', 10) || 0;

      this.sql.exec(
        `INSERT OR REPLACE INTO pages (
          id, name, natural_width, natural_height, source_page_number,
          engine_preset, content_type, sort_order, image_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        pageId,
        name,
        naturalWidth,
        naturalHeight,
        sourcePageNumber,
        enginePreset,
        contentType,
        sortOrder,
        new Uint8Array(buffer)
      );

      return jsonResponse({ ok: true, pageId });
    }

    // POST /api/rooms/:code/pages-commit
    if (request.method === 'POST' && pathname.endsWith('/pages-commit')) {
      const ok = await this.verifyTeacherToken(
        meta,
        request.headers.get('X-Teacher-Token')
      );
      if (!ok) return errorResponse('Chỉ giáo viên mới có quyền xác nhận trang đề.', 403);

      const body = (await request.json().catch(() => ({}))) as {
        pageIds?: string[];
        enginePresets?: Record<string, string>;
      };

      if (Array.isArray(body.pageIds)) {
        const keepSet = new Set(body.pageIds);
        const existingIds = this.sql
          .exec<{ id: string }>('SELECT id FROM pages')
          .toArray()
          .map((r) => r.id);

        for (const existingId of existingIds) {
          if (!keepSet.has(existingId)) {
            this.sql.exec('DELETE FROM pages WHERE id = ?', existingId);
          }
        }

        body.pageIds.forEach((pid, idx) => {
          const preset = body.enginePresets?.[pid];
          if (preset) {
            this.sql.exec(
              'UPDATE pages SET sort_order = ?, engine_preset = ? WHERE id = ?',
              idx,
              preset,
              pid
            );
          } else {
            this.sql.exec('UPDATE pages SET sort_order = ? WHERE id = ?', idx, pid);
          }
        });
      }

      this.sql.exec(
        'UPDATE room_meta SET assets_version = assets_version + 1 WHERE id = 1'
      );
      const updatedMeta = this.getRoomMeta()!;
      const summary = this.buildRoomSummary(updatedMeta);
      this.broadcastAssetsUpdated(updatedMeta);
      return jsonResponse({ ok: true, room: summary });
    }

    // GET /api/rooms/:code/pages/:pageId/image
    const pageImageMatch = pathname.match(/\/pages\/([^/]+)\/image$/);
    if (request.method === 'GET' && pageImageMatch) {
      const pageId = decodeURIComponent(pageImageMatch[1]);
      const controls = this.getControls(meta);
      const isRestricted = Array.isArray(controls.allowedPageIds);
      if (isRestricted && !controls.allowedPageIds!.includes(pageId)) {
        const token =
          request.headers.get('X-Teacher-Token') || url.searchParams.get('token');
        const ok = await this.verifyTeacherToken(meta, token);
        if (!ok) {
          return withCors(
            new Response(
              JSON.stringify({
                error: 'Trang này chưa được giáo viên mở cho học sinh.',
              }),
              {
                status: 403,
                headers: {
                  'Content-Type': 'application/json',
                  'Cache-Control': 'no-store',
                },
              }
            )
          );
        }
      }

      const row = this.sql
        .exec<{ content_type: string; image_data: ArrayBuffer }>(
          'SELECT content_type, image_data FROM pages WHERE id = ?',
          pageId
        )
        .toArray()[0];

      if (!row) {
        return errorResponse('Không tìm thấy trang đề.', 404);
      }

      const bytes = new Uint8Array(row.image_data);

      return withCors(
        new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': row.content_type || 'image/jpeg',
            'Cache-Control': isRestricted
              ? 'private, no-store'
              : 'public, max-age=3600',
          },
        })
      );
    }

    // PUT /api/rooms/:code/audio-chunk
    if (request.method === 'PUT' && pathname.endsWith('/audio-chunk')) {
      const ok = await this.verifyTeacherToken(
        meta,
        request.headers.get('X-Teacher-Token')
      );
      if (!ok) return errorResponse('Chỉ giáo viên mới có quyền tải audio lên lớp.', 403);

      const index = Number.parseInt(url.searchParams.get('index') || '0', 10);
      const total = Number.parseInt(url.searchParams.get('total') || '1', 10);
      const totalBytes = Number.parseInt(
        url.searchParams.get('totalBytes') || '0',
        10
      );
      const name = url.searchParams.get('name') || 'listening.mp3';
      const contentType = request.headers.get('Content-Type') || 'audio/mpeg';

      if (index < 0 || total <= 0 || index >= total) {
        return errorResponse('Thông số chunk audio không hợp lệ.', 400);
      }

      const buffer = await request.arrayBuffer();
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_CHUNK_BYTES) {
        return errorResponse('Kích thước chunk audio không hợp lệ.', 413);
      }

      if (index === 0) {
        this.sql.exec('DELETE FROM audio_chunks');
        this.sql.exec('DELETE FROM audio_meta');
      }

      this.sql.exec(
        'INSERT OR REPLACE INTO audio_chunks (chunk_index, data) VALUES (?, ?)',
        index,
        new Uint8Array(buffer)
      );

      if (index === total - 1) {
        this.sql.exec(
          `INSERT OR REPLACE INTO audio_meta (id, name, content_type, total_bytes, chunk_count)
           VALUES (1, ?, ?, ?, ?)`,
          name,
          contentType,
          totalBytes > 0 ? totalBytes : buffer.byteLength,
          total
        );
        this.sql.exec(
          'UPDATE room_meta SET assets_version = assets_version + 1 WHERE id = 1'
        );
        const updatedMeta = this.getRoomMeta()!;
        this.broadcastAssetsUpdated(updatedMeta);
      }

      return jsonResponse({ ok: true, index, total });
    }

    // DELETE /api/rooms/:code/audio
    if (request.method === 'DELETE' && pathname.endsWith('/audio')) {
      const ok = await this.verifyTeacherToken(
        meta,
        request.headers.get('X-Teacher-Token')
      );
      if (!ok) return errorResponse('Chỉ giáo viên mới có quyền xóa audio.', 403);

      this.sql.exec('DELETE FROM audio_chunks');
      this.sql.exec('DELETE FROM audio_meta');
      this.sql.exec(
        'UPDATE room_meta SET assets_version = assets_version + 1 WHERE id = 1'
      );
      const updatedMeta = this.getRoomMeta()!;
      const summary = this.buildRoomSummary(updatedMeta);
      this.broadcastAssetsUpdated(updatedMeta);
      return jsonResponse({ ok: true, room: summary });
    }

    // GET /api/rooms/:code/audio (with Range support for HTML5 audio seeking)
    if (request.method === 'GET' && pathname.endsWith('/audio')) {
      const audioMeta = this.getAudioMeta();
      if (!audioMeta) {
        return errorResponse('Phòng học chưa có file audio.', 404);
      }

      const chunkRows = this.sql
        .exec<{ chunk_index: number; data: ArrayBuffer }>(
          'SELECT chunk_index, data FROM audio_chunks ORDER BY chunk_index ASC'
        )
        .toArray();

      if (chunkRows.length === 0) {
        return errorResponse('Dữ liệu audio không tồn tại.', 404);
      }

      const chunks = chunkRows.map((r) => new Uint8Array(r.data));
      const fullLength = chunks.reduce((acc, c) => acc + c.byteLength, 0);
      const combined = new Uint8Array(fullLength);
      let offset = 0;
      for (const c of chunks) {
        combined.set(c, offset);
        offset += c.byteLength;
      }

      const rangeHeader = request.headers.get('Range');
      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
        if (match) {
          const start = Number.parseInt(match[1], 10);
          const end = match[2]
            ? Math.min(fullLength - 1, Number.parseInt(match[2], 10))
            : fullLength - 1;
          if (start >= 0 && start <= end && end < fullLength) {
            const slice = combined.subarray(start, end + 1);
            return withCors(
              new Response(slice, {
                status: 206,
                headers: {
                  'Content-Type': audioMeta.contentType || 'audio/mpeg',
                  'Content-Length': String(slice.byteLength),
                  'Content-Range': `bytes ${start}-${end}/${fullLength}`,
                  'Accept-Ranges': 'bytes',
                },
              })
            );
          }
        }
      }

      return withCors(
        new Response(combined, {
          status: 200,
          headers: {
            'Content-Type': audioMeta.contentType || 'audio/mpeg',
            'Content-Length': String(fullLength),
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=3600',
          },
        })
      );
    }

    return errorResponse('Endpoint không tồn tại.', 404);
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    if (typeof rawMessage !== 'string') return;

    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment) return;

    const meta = this.getRoomMeta();
    if (!meta) return;

    await this.touchExpiry();

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawMessage) as Record<string, unknown>;
    } catch {
      return;
    }

    const msgType = msg.type;

    if (msgType === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
      return;
    }

    if (msgType === 'board_update') {
      const boardKey = typeof msg.boardKey === 'string' ? msg.boardKey : '';
      const pageId = typeof msg.pageId === 'string' ? msg.pageId : '';
      const snapshot = msg.snapshot;
      if (!boardKey || !pageId || !snapshot || typeof snapshot !== 'object') {
        return;
      }

      const controls = this.getControls(meta);
      let effectiveSnapshot: Record<string, unknown> =
        snapshot as Record<string, unknown>;

      if (attachment.role === 'student') {
        const isLockedForStudent = Boolean(
          controls.drawingLocked ||
            controls.drawingLockedByStudent?.[attachment.participantId]
        );
        if (isLockedForStudent) {
          ws.send(
            JSON.stringify({
              type: 'action_rejected',
              reason: controls.drawingLocked
                ? 'Giáo viên đang tạm khóa thao tác vẽ.'
                : 'Giáo viên đang tạm khóa thao tác vẽ của bạn.',
            })
          );
          return;
        }
        const expectedOwnKey =
          controls.collaborationMode === 'shared'
            ? 'shared'
            : attachment.participantId;
        const assignedTarget = controls.peerGradingEnabled
          ? controls.peerGradingAssignments?.[attachment.participantId]
          : undefined;

        const isOwnWrite = boardKey === expectedOwnKey;
        const isAssignedPeerGradingWrite = Boolean(
          controls.peerGradingEnabled &&
            assignedTarget === boardKey &&
            boardKey !== 'teacher' &&
            boardKey !== 'shared'
        );
        const isPeerNotesOnlyWrite = Boolean(
          !isOwnWrite &&
            !isAssignedPeerGradingWrite &&
            controls.peerViewEnabled &&
            controls.peerViewAllowNotes &&
            boardKey !== 'teacher' &&
            boardKey !== 'shared'
        );

        if (!isOwnWrite && !isAssignedPeerGradingWrite && !isPeerNotesOnlyWrite) {
          return;
        }

        if (isPeerNotesOnlyWrite) {
          // Server-enforced protection: in Peer View notes-only mode, preserve the classmate's original work
          // and allow updating only pinNotes.
          const existingRow = this.sql
            .exec<{ snapshot_json: string }>(
              'SELECT snapshot_json FROM boards WHERE board_key = ? AND page_id = ?',
              boardKey,
              pageId
            )
            .toArray()[0];
          let existingSnap: Record<string, unknown> = {
            strokes: [],
            lines: [],
            stamps: [],
            texts: [],
            textAnnotations: [],
            pinNotes: [],
            questionAnswers: {},
          };
          if (existingRow) {
            try {
              existingSnap = JSON.parse(existingRow.snapshot_json) as Record<
                string,
                unknown
              >;
            } catch {
              // Keep safe empty base
            }
          }
          effectiveSnapshot = {
            ...existingSnap,
            pinNotes: Array.isArray(effectiveSnapshot.pinNotes)
              ? effectiveSnapshot.pinNotes
              : [],
          };
        }
      }

      const now = Date.now();
      this.sql.exec(
        `INSERT OR REPLACE INTO boards (board_key, page_id, snapshot_json, updated_at)
         VALUES (?, ?, ?, ?)`,
        boardKey,
        pageId,
        JSON.stringify(effectiveSnapshot),
        now
      );

      if (attachment.role === 'student') {
        this.sql.exec(
          'UPDATE participants SET updated_at = ? WHERE id = ?',
          now,
          attachment.participantId
        );
      }

      const outbound = JSON.stringify({
        type: 'board_update',
        boardKey,
        pageId,
        snapshot: effectiveSnapshot,
        senderId: attachment.participantId,
      });

      const isPublicBoard =
        boardKey === 'shared' ||
        boardKey === controls.spotlightBoardKey ||
        (Boolean(controls.peerViewEnabled) && boardKey !== 'teacher');

      for (const peer of this.ctx.getWebSockets()) {
        if (peer === ws) continue;
        const peerAtt = peer.deserializeAttachment() as SocketAttachment | null;
        if (!peerAtt) continue;
        const isPeerAssignedGrader =
          peerAtt.role === 'student' &&
          Boolean(controls.peerGradingEnabled) &&
          controls.peerGradingAssignments?.[peerAtt.participantId] === boardKey;
        if (
          isPublicBoard ||
          peerAtt.role === 'teacher' ||
          peerAtt.participantId === boardKey ||
          isPeerAssignedGrader
        ) {
          try {
            peer.send(outbound);
          } catch {
            // Ignore closed socket
          }
        }
      }
      return;
    }

    if (msgType === 'teacher_controls') {
      if (attachment.role !== 'teacher') return;

      const current = this.getControls(meta);
      const patch = (msg.controls ?? {}) as Partial<RoomControls>;
      const next: RoomControls = {
        collaborationMode:
          patch.collaborationMode === 'shared' || patch.collaborationMode === 'individual'
            ? patch.collaborationMode
            : current.collaborationMode,
        drawingLocked:
          typeof patch.drawingLocked === 'boolean'
            ? patch.drawingLocked
            : current.drawingLocked,
        drawingLockedByStudent:
          patch.drawingLockedByStudent &&
          typeof patch.drawingLockedByStudent === 'object' &&
          !Array.isArray(patch.drawingLockedByStudent)
            ? Object.fromEntries(
                Object.entries(
                  patch.drawingLockedByStudent as Record<string, unknown>
                )
                  .filter(([sid, locked]) => sid.trim().length > 0 && locked === true)
                  .map(([sid]) => [sid.trim(), true] as const)
              )
            : (current.drawingLockedByStudent ?? {}),
        pageLock:
          typeof patch.pageLock === 'boolean'
            ? patch.pageLock
            : current.pageLock,
        followTeacher:
          typeof patch.followTeacher === 'boolean'
            ? patch.followTeacher
            : current.followTeacher,
        syncAudio:
          typeof patch.syncAudio === 'boolean' ? patch.syncAudio : current.syncAudio,
        activeLeftIndex:
          typeof patch.activeLeftIndex === 'number'
            ? patch.activeLeftIndex
            : current.activeLeftIndex,
        activeRightIndex:
          typeof patch.activeRightIndex === 'number'
            ? patch.activeRightIndex
            : current.activeRightIndex,
        isSplitView:
          typeof patch.isSplitView === 'boolean'
            ? patch.isSplitView
            : current.isSplitView,
        spotlightBoardKey:
          patch.spotlightBoardKey === null || typeof patch.spotlightBoardKey === 'string'
            ? patch.spotlightBoardKey
            : current.spotlightBoardKey,
        allowedPageIds:
          patch.allowedPageIds === null
            ? null
            : Array.isArray(patch.allowedPageIds)
              ? Array.from(
                  new Set(
                    patch.allowedPageIds
                      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                      .map((id) => id.trim())
                  )
                )
              : (current.allowedPageIds ?? null),
        peerViewEnabled:
          typeof patch.peerViewEnabled === 'boolean'
            ? patch.peerViewEnabled
            : Boolean(current.peerViewEnabled),
        peerViewAllowNotes:
          typeof patch.peerViewAllowNotes === 'boolean'
            ? patch.peerViewAllowNotes
            : Boolean(current.peerViewAllowNotes),
        peerGradingEnabled:
          typeof patch.peerGradingEnabled === 'boolean'
            ? patch.peerGradingEnabled
            : Boolean(current.peerGradingEnabled),
        peerGradingAnonymous:
          typeof patch.peerGradingAnonymous === 'boolean'
            ? patch.peerGradingAnonymous
            : Boolean(current.peerGradingAnonymous),
        peerGradingAssignments:
          patch.peerGradingAssignments &&
          typeof patch.peerGradingAssignments === 'object' &&
          !Array.isArray(patch.peerGradingAssignments)
            ? Object.fromEntries(
                Object.entries(
                  patch.peerGradingAssignments as Record<string, unknown>
                ).filter(
                  ([rev, tgt]) =>
                    typeof rev === 'string' &&
                    typeof tgt === 'string' &&
                    rev.trim().length > 0 &&
                    tgt.trim().length > 0 &&
                    rev.trim() !== tgt.trim()
                ) as Array<[string, string]>
              )
            : (current.peerGradingAssignments ?? {}),
        allowedTools:
          patch.allowedTools === null
            ? null
            : Array.isArray(patch.allowedTools)
              ? Array.from(
                  new Set(
                    patch.allowedTools
                      .filter(
                        (t): t is string =>
                          typeof t === 'string' && t.trim().length > 0
                      )
                      .map((t) => t.trim())
                  )
                )
              : (current.allowedTools ?? null),
        allowedToolsByStudent:
          patch.allowedToolsByStudent &&
          typeof patch.allowedToolsByStudent === 'object' &&
          !Array.isArray(patch.allowedToolsByStudent)
            ? Object.fromEntries(
                Object.entries(
                  patch.allowedToolsByStudent as Record<string, unknown>
                )
                  .map(([sid, tools]) => {
                    const cleanSid = sid.trim();
                    const cleanTools = Array.isArray(tools)
                      ? Array.from(
                          new Set(
                            tools
                              .filter(
                                (t): t is string =>
                                  typeof t === 'string' && t.trim().length > 0
                              )
                              .map((t) => t.trim())
                          )
                        )
                      : [];
                    return [cleanSid, cleanTools] as const;
                  })
                  .filter(
                    ([cleanSid, cleanTools]) =>
                      cleanSid.length > 0 && cleanTools.length > 0
                  )
              )
            : (current.allowedToolsByStudent ?? {}),
        allowHistoryOnRestrictedTools:
          typeof patch.allowHistoryOnRestrictedTools === 'boolean'
            ? patch.allowHistoryOnRestrictedTools
            : Boolean(current.allowHistoryOnRestrictedTools),
        allowClearOnRestrictedTools:
          typeof patch.allowClearOnRestrictedTools === 'boolean'
            ? patch.allowClearOnRestrictedTools
            : Boolean(current.allowClearOnRestrictedTools),
        timer:
          patch.timer &&
          typeof patch.timer === 'object' &&
          !Array.isArray(patch.timer)
            ? (() => {
                const raw = patch.timer as Partial<ClassroomTimerState>;
                const base = current.timer ?? DEFAULT_TIMER_STATE;
                const running =
                  typeof raw.running === 'boolean' ? raw.running : base.running;
                return {
                  visible:
                    typeof raw.visible === 'boolean' ? raw.visible : base.visible,
                  mode:
                    raw.mode === 'countup' || raw.mode === 'countdown'
                      ? raw.mode
                      : base.mode,
                  running,
                  durationMs:
                    typeof raw.durationMs === 'number' &&
                    Number.isFinite(raw.durationMs)
                      ? Math.max(
                          1000,
                          Math.min(12 * 3600 * 1000, Math.round(raw.durationMs))
                        )
                      : base.durationMs,
                  accumulatedMs:
                    typeof raw.accumulatedMs === 'number' &&
                    Number.isFinite(raw.accumulatedMs)
                      ? Math.max(0, Math.round(raw.accumulatedMs))
                      : base.accumulatedMs,
                  startedAt: running
                    ? typeof raw.startedAt === 'number' &&
                      Number.isFinite(raw.startedAt)
                      ? raw.startedAt
                      : Date.now()
                    : null,
                  autoLockOnExpire:
                    typeof raw.autoLockOnExpire === 'boolean'
                      ? raw.autoLockOnExpire
                      : base.autoLockOnExpire,
                  runId:
                    typeof raw.runId === 'number' && Number.isFinite(raw.runId)
                      ? Math.max(0, Math.round(raw.runId))
                      : base.runId,
                };
              })()
            : (current.timer ?? DEFAULT_TIMER_STATE),
        audioBookmarks: Array.isArray(patch.audioBookmarks)
          ? (() => {
              const seenIds = new Set<string>();
              const cleaned: AudioBookmark[] = [];
              for (const item of patch.audioBookmarks) {
                if (!item || typeof item !== 'object' || Array.isArray(item)) {
                  continue;
                }
                const obj = item as Partial<AudioBookmark>;
                const id =
                  typeof obj.id === 'string' && obj.id.trim().length > 0
                    ? obj.id.trim().slice(0, 64)
                    : '';
                if (!id || seenIds.has(id)) continue;
                if (
                  typeof obj.timeSec !== 'number' ||
                  !Number.isFinite(obj.timeSec) ||
                  obj.timeSec < 0
                ) {
                  continue;
                }
                const timeSec = Math.round(obj.timeSec * 10) / 10;
                const rawLabel =
                  typeof obj.label === 'string' ? obj.label.trim() : '';
                const label = (rawLabel || `Mốc ${Math.floor(timeSec)}s`).slice(
                  0,
                  40
                );
                seenIds.add(id);
                cleaned.push({ id, timeSec, label });
                if (cleaned.length >= 40) break;
              }
              return cleaned.sort((a, b) => a.timeSec - b.timeSec);
            })()
          : (current.audioBookmarks ?? []),
      };

      this.sql.exec(
        'UPDATE room_meta SET controls_json = ? WHERE id = 1',
        JSON.stringify(next)
      );

      const spotlightPages =
        next.spotlightBoardKey &&
        next.spotlightBoardKey !== current.spotlightBoardKey
          ? this.getBoardsMap([next.spotlightBoardKey])[next.spotlightBoardKey] ?? {}
          : undefined;

      const allowedPagesChanged =
        JSON.stringify(next.allowedPageIds ?? null) !==
        JSON.stringify(current.allowedPageIds ?? null);
      const studentAllowedPages = allowedPagesChanged
        ? this.listAllowedPagesForRole(meta, 'student', next)
        : undefined;
      const serverTime = Date.now();
      const teacherControlsPayload = JSON.stringify({
        type: 'controls_updated',
        controls: next,
        serverTime,
        ...(spotlightPages !== undefined ? { spotlightPages } : {}),
      });
      const studentControlsPayload = JSON.stringify({
        type: 'controls_updated',
        controls: next,
        serverTime,
        ...(studentAllowedPages !== undefined
          ? { allowedPages: studentAllowedPages }
          : {}),
        ...(spotlightPages !== undefined ? { spotlightPages } : {}),
      });

      for (const ws of this.ctx.getWebSockets()) {
        const att = ws.deserializeAttachment() as SocketAttachment | null;
        try {
          ws.send(
            att?.role === 'teacher'
              ? teacherControlsPayload
              : studentControlsPayload
          );
        } catch {
          // Ignore stale socket
        }
      }

      if (spotlightPages !== undefined && next.spotlightBoardKey) {
        this.broadcastAll({
          type: 'spotlight_boards',
          boardKey: next.spotlightBoardKey,
          pages: spotlightPages,
        });
      }

      const peerAccessChanged =
        (next.peerViewEnabled && !current.peerViewEnabled) ||
        (next.peerGradingEnabled &&
          (!current.peerGradingEnabled ||
            JSON.stringify(next.peerGradingAssignments ?? {}) !==
              JSON.stringify(current.peerGradingAssignments ?? {})));

      if (peerAccessChanged) {
        const allStudentBoards = this.getBoardsMap(this.getAllStudentBoardKeys());
        for (const peer of this.ctx.getWebSockets()) {
          const peerAtt = peer.deserializeAttachment() as SocketAttachment | null;
          if (!peerAtt || peerAtt.role !== 'student') continue;

          const studentBoardsPayload: Record<string, Record<string, unknown>> = {};
          if (next.peerViewEnabled) {
            Object.assign(studentBoardsPayload, allStudentBoards);
          } else if (next.peerGradingEnabled) {
            const targetKey = next.peerGradingAssignments?.[peerAtt.participantId];
            if (targetKey) {
              studentBoardsPayload[targetKey] = allStudentBoards[targetKey] ?? {};
            }
          }

          try {
            peer.send(
              JSON.stringify({
                type: 'peer_boards',
                boards: studentBoardsPayload,
              })
            );
          } catch {
            // Ignore closed socket
          }
        }
      }
      return;
    }

    if (msgType === 'audio_sync') {
      if (attachment.role !== 'teacher') return;
      const prevPlayback = this.getAudioPlayback(meta);
      const now = Date.now();
      const isPlaying = Boolean(msg.isPlaying);
      const currentTime =
        typeof msg.currentTime === 'number' && Number.isFinite(msg.currentTime)
          ? Math.max(0, msg.currentTime)
          : 0;
      const playbackRate =
        typeof msg.playbackRate === 'number' && Number.isFinite(msg.playbackRate)
          ? Math.round(Math.max(0.5, Math.min(2.0, msg.playbackRate)) * 100) / 100
          : (prevPlayback.playbackRate ?? 1);
      let loopStartSec: number | null = prevPlayback.loopStartSec ?? null;
      let loopEndSec: number | null = prevPlayback.loopEndSec ?? null;
      if (msg.loopStartSec === null || msg.loopEndSec === null) {
        loopStartSec = null;
        loopEndSec = null;
      } else if (
        typeof msg.loopStartSec === 'number' &&
        typeof msg.loopEndSec === 'number' &&
        Number.isFinite(msg.loopStartSec) &&
        Number.isFinite(msg.loopEndSec)
      ) {
        const s = Math.max(0, Math.round(msg.loopStartSec * 10) / 10);
        const e = Math.round(msg.loopEndSec * 10) / 10;
        if (e - s >= 0.5) {
          loopStartSec = s;
          loopEndSec = e;
        }
      }
      const playback: AudioPlaybackState = {
        isPlaying,
        currentTime,
        updatedAt: Math.max(now, prevPlayback.updatedAt + 1),
        playbackRate,
        loopStartSec,
        loopEndSec,
      };
      this.sql.exec(
        'UPDATE room_meta SET audio_playback_json = ? WHERE id = 1',
        JSON.stringify(playback)
      );
      this.broadcastAll(
        { type: 'audio_sync', audioPlayback: playback, serverTime: now },
        ws
      );
      return;
    }

    if (msgType === 'laser_pointer') {
      if (attachment.role !== 'teacher') return;
      this.broadcastAll(
        {
          type: 'laser_pointer',
          active: Boolean(msg.active),
          pageId: typeof msg.pageId === 'string' ? msg.pageId : null,
          x: typeof msg.x === 'number' ? msg.x : 0,
          y: typeof msg.y === 'number' ? msg.y : 0,
        },
        ws
      );
      return;
    }

    if (msgType === 'view_state') {
      const controls = this.getControls(meta);
      const rawBoardKey =
        typeof msg.boardKey === 'string'
          ? msg.boardKey.trim().slice(0, 80)
          : '';
      let effectiveBoardKey = rawBoardKey;

      if (attachment.role === 'student') {
        if (controls.collaborationMode === 'shared') {
          effectiveBoardKey = 'shared';
        } else if (controls.spotlightBoardKey) {
          effectiveBoardKey = controls.spotlightBoardKey;
        } else if (
          !controls.peerViewEnabled &&
          !controls.peerGradingEnabled
        ) {
          effectiveBoardKey = attachment.participantId;
        } else if (!effectiveBoardKey || effectiveBoardKey === 'teacher') {
          effectiveBoardKey = attachment.participantId;
        }
      } else if (!effectiveBoardKey) {
        effectiveBoardKey =
          controls.collaborationMode === 'shared' ? 'shared' : 'teacher';
      }

      const nextPageIndex =
        typeof msg.pageIndex === 'number' && Number.isFinite(msg.pageIndex)
          ? Math.max(0, Math.floor(msg.pageIndex))
          : 0;
      const nextSecondaryPageIndex =
        typeof msg.secondaryPageIndex === 'number' &&
        Number.isFinite(msg.secondaryPageIndex)
          ? Math.max(0, Math.floor(msg.secondaryPageIndex))
          : null;

      if (
        attachment.viewBoardKey === effectiveBoardKey &&
        (attachment.viewPageIndex ?? 0) === nextPageIndex &&
        (attachment.viewSecondaryPageIndex ?? null) === nextSecondaryPageIndex
      ) {
        return;
      }

      const updatedAttachment: SocketAttachment = {
        ...attachment,
        viewBoardKey: effectiveBoardKey,
        viewPageIndex: nextPageIndex,
        viewSecondaryPageIndex: nextSecondaryPageIndex,
        viewUpdatedAt: Date.now(),
      };
      ws.serializeAttachment(updatedAttachment);
      this.broadcastViewPresence();
      return;
    }

    if (msgType === 'cursor_move') {
      const now = Date.now();
      const active = Boolean(msg.active);
      if (active) {
        const lastAt =
          this.lastCursorAtByParticipant.get(attachment.participantId) ?? 0;
        if (now - lastAt < 40) {
          return;
        }
        this.lastCursorAtByParticipant.set(attachment.participantId, now);
      }

      const boardKey =
        attachment.viewBoardKey ??
        (attachment.role === 'teacher' ? 'teacher' : attachment.participantId);
      const pageId =
        typeof msg.pageId === 'string' ? msg.pageId.slice(0, 120) : null;
      const x =
        typeof msg.x === 'number' && Number.isFinite(msg.x) ? msg.x : 0;
      const y =
        typeof msg.y === 'number' && Number.isFinite(msg.y) ? msg.y : 0;

      // Targeted forwarding: only send to peers currently viewing this exact boardKey
      let payloadText: string | null = null;
      for (const peer of this.ctx.getWebSockets()) {
        if (peer === ws) continue;
        if (
          typeof peer.readyState === 'number' &&
          peer.readyState !== WebSocket.OPEN
        ) {
          continue;
        }
        const peerAtt = peer.deserializeAttachment() as SocketAttachment | null;
        if (!peerAtt || peerAtt.viewBoardKey !== boardKey) continue;

        if (payloadText === null) {
          payloadText = JSON.stringify({
            type: 'cursor_move',
            participantId: attachment.participantId,
            name: attachment.name,
            role: attachment.role,
            boardKey,
            pageId,
            x,
            y,
            active,
            updatedAt: now,
          });
        }
        try {
          peer.send(payloadText);
        } catch {
          // Ignore stale socket
        }
      }
      return;
    }

    if (msgType === 'student_status') {
      if (attachment.role !== 'student') return;
      const now = Date.now();
      if (typeof msg.currentPageIndex === 'number') {
        this.sql.exec(
          'UPDATE participants SET current_page_index = ?, updated_at = ? WHERE id = ?',
          Math.max(0, Math.floor(msg.currentPageIndex)),
          now,
          attachment.participantId
        );
      }
      if (typeof msg.submitted === 'boolean') {
        this.sql.exec(
          'UPDATE participants SET submitted_at = ?, updated_at = ? WHERE id = ?',
          msg.submitted ? now : null,
          now,
          attachment.participantId
        );
      }
      if (typeof msg.handRaised === 'boolean') {
        this.sql.exec(
          msg.handRaised
            ? 'UPDATE participants SET hand_raised_at = COALESCE(hand_raised_at, ?), updated_at = ? WHERE id = ?'
            : 'UPDATE participants SET hand_raised_at = NULL, updated_at = ? WHERE id = ?',
          ...(msg.handRaised
            ? [now, now, attachment.participantId]
            : [now, attachment.participantId])
        );
      }
      if (typeof msg.audioBlocked === 'boolean') {
        attachment.audioBlocked = msg.audioBlocked;
        ws.serializeAttachment(attachment);
      }
      this.broadcastPresence();
    }

    if (msgType === 'lower_hands') {
      if (attachment.role !== 'teacher') return;
      const rawIds = Array.isArray(msg.studentIds)
        ? msg.studentIds.filter((id): id is string => typeof id === 'string')
        : [];
      const targetIds = Array.from(
        new Set(rawIds.map((id) => id.trim()).filter((id) => id && id !== 'teacher'))
      );
      if (targetIds.length === 0) return;

      const now = Date.now();
      for (const sid of targetIds) {
        this.sql.exec(
          "UPDATE participants SET hand_raised_at = NULL, updated_at = ? WHERE id = ? AND role = 'student'",
          now,
          sid
        );
      }
      this.broadcastPresence();
      return;
    }

    if (msgType === 'award_trophy') {
      if (attachment.role !== 'teacher') return;
      const rawIds = Array.isArray(msg.studentIds)
        ? msg.studentIds.filter((id): id is string => typeof id === 'string')
        : [];
      const targetIds = Array.from(
        new Set(rawIds.map((id) => id.trim()).filter((id) => id && id !== 'teacher'))
      );
      if (targetIds.length === 0) return;

      const rawDelta =
        typeof msg.delta === 'number' && Number.isFinite(msg.delta)
          ? Math.trunc(msg.delta)
          : 1;
      const delta = Math.max(-10, Math.min(10, rawDelta));
      if (delta === 0) return;

      const now = Date.now();
      const awardedStudents: Array<{
        id: string;
        name: string;
        trophiesCount: number;
      }> = [];

      for (const sid of targetIds) {
        const row = this.sql
          .exec<{ id: string; name: string; trophies_count: number }>(
            "SELECT id, name, trophies_count FROM participants WHERE id = ? AND role = 'student' LIMIT 1",
            sid
          )
          .toArray()[0];
        if (!row) continue;

        const nextCount = Math.max(0, (row.trophies_count ?? 0) + delta);
        this.sql.exec(
          "UPDATE participants SET trophies_count = ?, updated_at = ? WHERE id = ? AND role = 'student'",
          nextCount,
          now,
          sid
        );
        awardedStudents.push({
          id: row.id,
          name: row.name,
          trophiesCount: nextCount,
        });
      }

      if (awardedStudents.length === 0) return;

      this.broadcastPresence();
      this.broadcastAll({
        type: 'trophy_awarded',
        teacherName: attachment.name || 'Giáo viên',
        delta,
        students: awardedStudents,
      });
      return;
    }

    if (msgType === 'gamification_event') {
      if (attachment.role !== 'teacher') return;
      const rawEvent = msg.event as Record<string, unknown> | undefined;
      if (!rawEvent || typeof rawEvent !== 'object') return;
      const kind = rawEvent.kind;
      const now = Date.now();
      const eventId =
        typeof rawEvent.eventId === 'string' && rawEvent.eventId.trim().length > 0
          ? rawEvent.eventId.trim().slice(0, 64)
          : `gm-${now}-${Math.random().toString(36).slice(2, 7)}`;
      const triggeredBy = (attachment.name || 'Giáo viên').slice(0, 60);

      if (kind === 'dice_roll') {
        const rawVal =
          typeof rawEvent.value === 'number' && Number.isFinite(rawEvent.value)
            ? Math.trunc(rawEvent.value)
            : 1;
        const value = Math.max(1, Math.min(6, rawVal));
        this.broadcastAll({
          type: 'gamification_event',
          event: { kind: 'dice_roll', eventId, value, triggeredBy, createdAt: now },
        });
        return;
      }

      if (kind === 'wheel_spin') {
        const rawCandidates = Array.isArray(rawEvent.candidates)
          ? rawEvent.candidates
          : [];
        const candidates: Array<{ id: string; name: string }> = [];
        for (const item of rawCandidates) {
          if (!item || typeof item !== 'object') continue;
          const obj = item as Record<string, unknown>;
          const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
          const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
          if (!id || !name) continue;
          candidates.push({ id, name });
          if (candidates.length >= 40) break;
        }
        if (candidates.length === 0) return;
        const requestedWinnerId =
          typeof rawEvent.winnerId === 'string' ? rawEvent.winnerId.trim() : '';
        const winner =
          candidates.find((c) => c.id === requestedWinnerId) ?? candidates[0];
        this.broadcastAll({
          type: 'gamification_event',
          event: {
            kind: 'wheel_spin',
            eventId,
            candidates,
            winnerId: winner.id,
            winnerName: winner.name,
            triggeredBy,
            createdAt: now,
          },
        });
        return;
      }

      if (kind === 'show_podium') {
        this.broadcastAll({
          type: 'gamification_event',
          event: { kind: 'show_podium', eventId, triggeredBy, createdAt: now },
        });
        return;
      }

      if (kind === 'close_game') {
        this.broadcastAll({
          type: 'gamification_event',
          event: { kind: 'close_game', eventId, createdAt: now },
        });
        return;
      }
      return;
    }

    if (msgType === 'request_sync') {
      const controls = this.getControls(meta);
      const visibleBoardKeys =
        attachment.role === 'teacher'
          ? undefined
          : this.getStudentVisibleBoardKeys(attachment.participantId, controls);
      ws.send(
        JSON.stringify({
          type: 'sync_state',
          selfParticipantId: attachment.participantId,
          selfRole: attachment.role,
          serverTime: Date.now(),
          room: this.buildRoomSummaryForRole(meta, attachment.role),
          participants: this.listParticipants(),
          viewers: this.listViewPresence(),
          boards: this.getBoardsMap(visibleBoardKeys),
        })
      );
      return;
    }

    if (msgType === 'remove_student' || msgType === 'remove_students') {
      if (attachment.role !== 'teacher') return;
      const rawIds =
        msgType === 'remove_student'
          ? [typeof msg.studentId === 'string' ? msg.studentId : '']
          : Array.isArray(msg.studentIds)
            ? msg.studentIds.filter((id): id is string => typeof id === 'string')
            : [];
      this.removeStudentsByIds(meta, rawIds);
      return;
    }
  }

  private removeStudentsByIds(meta: RoomMetaRow, rawIds: string[]): void {
    const targetIds = Array.from(
      new Set(
        rawIds
          .map((id) => id.trim())
          .filter((id) => id.length > 0 && id !== 'teacher')
      )
    );
    if (targetIds.length === 0) return;

    const removedIds: string[] = [];
    for (const targetId of targetIds) {
      const existing = this.sql
        .exec<{ id: string }>(
          "SELECT id FROM participants WHERE id = ? AND role = 'student' LIMIT 1",
          targetId
        )
        .toArray()[0];
      if (!existing) continue;

      this.sql.exec(
        "DELETE FROM participants WHERE id = ? AND role = 'student'",
        targetId
      );
      this.sql.exec('DELETE FROM boards WHERE board_key = ?', targetId);
      removedIds.push(targetId);
    }

    if (removedIds.length === 0) return;
    const removedSet = new Set(removedIds);

    // Clean any room controls referencing the removed students
    const currentControls = this.getControls(meta);
    let controlsChanged = false;
    const nextControls: RoomControls = { ...currentControls };

    if (
      nextControls.spotlightBoardKey &&
      removedSet.has(nextControls.spotlightBoardKey)
    ) {
      nextControls.spotlightBoardKey = null;
      controlsChanged = true;
    }
    if (nextControls.allowedToolsByStudent) {
      const nextMap = { ...nextControls.allowedToolsByStudent };
      let mapChanged = false;
      for (const id of removedIds) {
        if (id in nextMap) {
          delete nextMap[id];
          mapChanged = true;
        }
      }
      if (mapChanged) {
        nextControls.allowedToolsByStudent = nextMap;
        controlsChanged = true;
      }
    }
    if (nextControls.drawingLockedByStudent) {
      const nextLockMap = { ...nextControls.drawingLockedByStudent };
      let lockMapChanged = false;
      for (const id of removedIds) {
        if (id in nextLockMap) {
          delete nextLockMap[id];
          lockMapChanged = true;
        }
      }
      if (lockMapChanged) {
        nextControls.drawingLockedByStudent = nextLockMap;
        controlsChanged = true;
      }
    }
    if (nextControls.peerGradingAssignments) {
      const nextAssign: Record<string, string> = {};
      let assignChanged = false;
      for (const [rev, tgt] of Object.entries(
        nextControls.peerGradingAssignments
      )) {
        if (removedSet.has(rev) || removedSet.has(tgt)) {
          assignChanged = true;
        } else {
          nextAssign[rev] = tgt;
        }
      }
      if (assignChanged) {
        nextControls.peerGradingAssignments = nextAssign;
        controlsChanged = true;
      }
    }

    if (controlsChanged) {
      this.sql.exec(
        'UPDATE room_meta SET controls_json = ? WHERE id = 1',
        JSON.stringify(nextControls)
      );
      this.broadcastAll({
        type: 'controls_updated',
        controls: nextControls,
        serverTime: Date.now(),
      });
    }

    // Disconnect any active WebSocket belonging to the removed students
    for (const peer of this.ctx.getWebSockets()) {
      const peerAtt = peer.deserializeAttachment() as SocketAttachment | null;
      if (!peerAtt || !removedSet.has(peerAtt.participantId)) continue;
      try {
        peer.send(
          JSON.stringify({
            type: 'removed_from_room',
            reason: 'Giáo viên đã xóa bạn khỏi lớp học.',
          })
        );
      } catch {
        // Ignore send failure
      }
      try {
        peer.close(1000, 'Removed by teacher');
      } catch {
        // Already closed
      }
    }

    for (const id of removedIds) {
      this.lastCursorAtByParticipant.delete(id);
    }
    this.broadcastPresence();
    this.broadcastViewPresence();
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (att?.participantId) {
      this.lastCursorAtByParticipant.delete(att.participantId);
    }
    try {
      ws.close();
    } catch {
      // Already closed
    }
    this.broadcastPresence(ws);
    this.broadcastViewPresence(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (att?.participantId) {
      this.lastCursorAtByParticipant.delete(att.participantId);
    }
    try {
      ws.close(1011, 'Socket error');
    } catch {
      // Ignore
    }
    this.broadcastPresence(ws);
    this.broadcastViewPresence(ws);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return withCors(new Response(null, { status: 204 }));
    }

    const workerEnv = env as WorkerEnv;
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return jsonResponse({ ok: true, service: 'klaswell-live' });
    }

    // Teacher Account Auth Routes
    if (request.method === 'POST' && url.pathname === '/api/auth/register') {
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        displayName?: string;
        password?: string;
        inviteCode?: string;
      };
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const res = await registry.registryRegisterUser({
        username: body.username ?? '',
        displayName: body.displayName,
        password: body.password ?? '',
        inviteCode: body.inviteCode,
        envAuthSecret: workerEnv.AUTH_SECRET,
      });
      if (!res.ok) {
        return errorResponse(res.error, res.statusCode ?? 400);
      }
      return jsonResponse({ user: res.user, token: res.token }, 201);
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/login') {
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        password?: string;
      };
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const res = await registry.registryLoginUser({
        username: body.username ?? '',
        password: body.password ?? '',
        envAuthSecret: workerEnv.AUTH_SECRET,
      });
      if (!res.ok) {
        return errorResponse(res.error, res.statusCode ?? 401);
      }
      return jsonResponse({ user: res.user, token: res.token });
    }

    if (request.method === 'GET' && url.pathname === '/api/auth/me') {
      const token = extractBearerToken(request);
      if (!token) {
        return errorResponse('Chưa đăng nhập tài khoản giáo viên.', 401);
      }
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const user = await registry.registryVerifyUserToken(
        token,
        workerEnv.AUTH_SECRET
      );
      if (!user) {
        return errorResponse('Phiên đăng nhập đã hết hạn hoặc không hợp lệ.', 401);
      }
      return jsonResponse({ user });
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/activate') {
      const token = extractBearerToken(request);
      if (!token) {
        return errorResponse('Vui lòng đăng nhập tài khoản trước.', 401);
      }
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const user = await registry.registryVerifyUserToken(
        token,
        workerEnv.AUTH_SECRET
      );
      if (!user) {
        return errorResponse('Phiên đăng nhập đã hết hạn.', 401);
      }
      const body = (await request.json().catch(() => ({}))) as {
        inviteCode?: string;
      };
      const res = await registry.registryRedeemInviteCode({
        userId: user.id,
        inviteCode: body.inviteCode ?? '',
      });
      if (!res.ok) {
        return errorResponse(res.error, res.statusCode ?? 400);
      }
      return jsonResponse({ user: res.user });
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/profile') {
      const token = extractBearerToken(request);
      if (!token) {
        return errorResponse('Vui lòng đăng nhập tài khoản trước.', 401);
      }
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const user = await registry.registryVerifyUserToken(
        token,
        workerEnv.AUTH_SECRET
      );
      if (!user) {
        return errorResponse('Phiên đăng nhập đã hết hạn.', 401);
      }
      const body = (await request.json().catch(() => ({}))) as {
        displayName?: string;
        currentPassword?: string;
        newPassword?: string;
      };
      const res = await registry.registryUpdateOwnProfile({
        userId: user.id,
        displayName: body.displayName,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
        envAuthSecret: workerEnv.AUTH_SECRET,
      });
      if (!res.ok) {
        return errorResponse(res.error, res.statusCode ?? 400);
      }
      return jsonResponse({
        user: res.user,
        ...(res.token ? { token: res.token } : {}),
      });
    }

    // Teacher's rooms dashboard lookup ("Lớp của tôi": owned via signed-in account + local tokens)
    if (request.method === 'POST' && url.pathname === '/api/dashboard/my-rooms') {
      const body = (await request.json().catch(() => ({}))) as {
        rooms?: Array<{ code?: string; teacherToken?: string }>;
      };
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);

      const bearerToken = extractBearerToken(request);
      const authUser = bearerToken
        ? await registry.registryVerifyUserToken(
            bearerToken,
            workerEnv.AUTH_SECRET
          )
        : null;

      const rawEntries = Array.isArray(body.rooms) ? body.rooms.slice(0, 60) : [];
      const tokenByCode = new Map<string, string>();
      for (const entry of rawEntries) {
        const code = normalizeCode(entry?.code ?? '');
        const teacherToken = (entry?.teacherToken ?? '').trim();
        if (code.length < 4 || code.length > 12 || !teacherToken || tokenByCode.has(code)) {
          continue;
        }
        tokenByCode.set(code, teacherToken);
      }

      const ownerCodes =
        authUser && authUser.status === 'active'
          ? await registry.registryListRoomsByOwner(authUser.id)
          : [];

      const allCodes = Array.from(
        new Set<string>([...ownerCodes, ...tokenByCode.keys()])
      ).slice(0, 80);

      const checked = await mapWithConcurrency(allCodes, 10, async (code) => {
        const stub = env.CLASSROOM_ROOM.getByName(code);
        const item = await stub.getDashboardItem({
          teacherToken: tokenByCode.get(code) ?? null,
          ownerUserId: authUser?.id ?? null,
        });
        return { code, item };
      });

      const rooms: DashboardRoomItem[] = [];
      const expiredCodes: string[] = [];
      const staleOwnedCodes: string[] = [];
      for (const res of checked) {
        if (res.item) {
          rooms.push(res.item);
        } else {
          if (tokenByCode.has(res.code)) {
            expiredCodes.push(res.code);
          }
          if (ownerCodes.includes(res.code)) {
            staleOwnedCodes.push(res.code);
          }
        }
      }

      if (staleOwnedCodes.length > 0) {
        await Promise.allSettled(
          staleOwnedCodes.map((code) => registry.registryUnregisterRoom(code))
        );
      }

      rooms.sort((a, b) => {
        const aActive = a.onlineStudents > 0 || a.teacherOnline ? 1 : 0;
        const bActive = b.onlineStudents > 0 || b.teacherOnline ? 1 : 0;
        if (bActive !== aActive) return bActive - aActive;
        return b.createdAt - a.createdAt;
      });

      if (rooms.length > 0) {
        await Promise.allSettled(
          rooms.map((r) =>
            registry.registryRegisterRoom(r.code, r.createdAt, r.ownerUserId)
          )
        );
      }

      return jsonResponse({
        rooms,
        expiredCodes,
        serverTime: Date.now(),
      });
    }

    // Admin Dashboard status & authentication routes
    if (request.method === 'GET' && url.pathname === '/api/admin/status') {
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const status = await registry.registryGetAdminStatus(
        workerEnv.ADMIN_PASSWORD
      );
      return jsonResponse({ configured: status.configured });
    }

    if (request.method === 'POST' && url.pathname === '/api/admin/verify') {
      const body = (await request.json().catch(() => ({}))) as {
        password?: string;
      };
      const candidate =
        request.headers.get('X-Admin-Password') ?? body.password ?? null;
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const valid = await registry.registryVerifyAdminPassword(
        candidate,
        workerEnv.ADMIN_PASSWORD
      );
      if (!valid) {
        return errorResponse('Mật khẩu Admin không chính xác.', 401);
      }
      return jsonResponse({ ok: true });
    }

    if (request.method === 'POST' && url.pathname === '/api/admin/password') {
      const body = (await request.json().catch(() => ({}))) as {
        currentPassword?: string;
        newPassword?: string;
      };
      const currentPassword =
        request.headers.get('X-Admin-Password') ?? body.currentPassword ?? null;
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const res = await registry.registrySetAdminPassword({
        currentPassword,
        newPassword: body.newPassword ?? '',
        envAdminPassword: workerEnv.ADMIN_PASSWORD,
      });
      if (!res.ok) {
        return errorResponse(res.error || 'Không thể cập nhật mật khẩu Admin.', 403);
      }
      return jsonResponse({ ok: true });
    }

    if (request.method === 'GET' && url.pathname === '/api/admin/rooms') {
      const adminPassword = request.headers.get('X-Admin-Password');
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const valid = await registry.registryVerifyAdminPassword(
        adminPassword,
        workerEnv.ADMIN_PASSWORD
      );
      if (!valid) {
        return errorResponse('Mật khẩu Admin không hợp lệ.', 401);
      }

      const codes = await registry.registryListRoomCodes();
      const checked = await mapWithConcurrency(codes, 10, async (code) => {
        const stub = env.CLASSROOM_ROOM.getByName(code);
        const item = await stub.getDashboardItem({ isAdmin: true });
        return { code, item };
      });

      const rooms: DashboardRoomItem[] = [];
      const staleCodes: string[] = [];
      for (const res of checked) {
        if (res.item) {
          rooms.push(res.item);
        } else {
          staleCodes.push(res.code);
        }
      }

      if (staleCodes.length > 0) {
        await Promise.allSettled(
          staleCodes.map((code) => registry.registryUnregisterRoom(code))
        );
      }

      rooms.sort((a, b) => {
        const aActive = a.onlineStudents > 0 || a.teacherOnline ? 1 : 0;
        const bActive = b.onlineStudents > 0 || b.teacherOnline ? 1 : 0;
        if (bActive !== aActive) return bActive - aActive;
        return b.createdAt - a.createdAt;
      });

      return jsonResponse({
        rooms,
        serverTime: Date.now(),
      });
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/admin/rooms/bulk-delete'
    ) {
      const adminPassword = request.headers.get('X-Admin-Password');
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const valid = await registry.registryVerifyAdminPassword(
        adminPassword,
        workerEnv.ADMIN_PASSWORD
      );
      if (!valid) {
        return errorResponse('Mật khẩu Admin không hợp lệ.', 401);
      }

      const body = (await request.json().catch(() => ({}))) as {
        codes?: string[];
      };
      const codes = Array.isArray(body.codes)
        ? body.codes
            .map((c) => normalizeCode(c ?? ''))
            .filter((c) => c.length >= 4 && c.length <= 12)
            .slice(0, 100)
        : [];

      const results = await mapWithConcurrency(codes, 10, async (code) => {
        const stub = env.CLASSROOM_ROOM.getByName(code);
        const closed = await stub.forceCloseByAdmin();
        await registry.registryUnregisterRoom(code);
        return closed;
      });

      return jsonResponse({
        ok: true,
        deletedCount: results.filter(Boolean).length,
      });
    }

    const adminRoomMatch = url.pathname.match(
      /^\/api\/admin\/rooms\/([A-Za-z0-9]+)(?:\/(access))?$/
    );
    if (adminRoomMatch) {
      const adminPassword = request.headers.get('X-Admin-Password');
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const valid = await registry.registryVerifyAdminPassword(
        adminPassword,
        workerEnv.ADMIN_PASSWORD
      );
      if (!valid) {
        return errorResponse('Mật khẩu Admin không hợp lệ.', 401);
      }

      const code = normalizeCode(adminRoomMatch[1]);
      const action = adminRoomMatch[2] ?? '';
      if (code.length < 4 || code.length > 12) {
        return errorResponse('Mã phòng học không hợp lệ.', 400);
      }

      const stub = env.CLASSROOM_ROOM.getByName(code);

      if (request.method === 'POST' && action === 'access') {
        const issued = await stub.issueAdminTeacherToken();
        if (!issued) {
          await registry.registryUnregisterRoom(code);
          return errorResponse('Phòng học không còn tồn tại.', 404);
        }
        return jsonResponse({
          ok: true,
          code,
          teacherToken: issued.teacherToken,
        });
      }

      if (request.method === 'DELETE' && !action) {
        await stub.forceCloseByAdmin();
        await registry.registryUnregisterRoom(code);
        return jsonResponse({ ok: true, deletedCode: code });
      }
    }

    // Admin Teacher Account & Invite Code Management Routes
    if (request.method === 'GET' && url.pathname === '/api/admin/users') {
      const adminPassword = request.headers.get('X-Admin-Password');
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const valid = await registry.registryVerifyAdminPassword(
        adminPassword,
        workerEnv.ADMIN_PASSWORD
      );
      if (!valid) {
        return errorResponse('Mật khẩu Admin không hợp lệ.', 401);
      }
      const data = await registry.registryAdminListUsersAndInvite();
      return jsonResponse(data);
    }

    if (request.method === 'POST' && url.pathname === '/api/admin/users') {
      const adminPassword = request.headers.get('X-Admin-Password');
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const valid = await registry.registryVerifyAdminPassword(
        adminPassword,
        workerEnv.ADMIN_PASSWORD
      );
      if (!valid) {
        return errorResponse('Mật khẩu Admin không hợp lệ.', 401);
      }
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        displayName?: string;
        password?: string;
        status?: AccountStatus;
      };
      const res = await registry.registryAdminCreateUser({
        username: body.username ?? '',
        displayName: body.displayName,
        password: body.password ?? '',
        status: body.status ?? 'active',
      });
      if (!res.ok) {
        return errorResponse(res.error, res.statusCode ?? 400);
      }
      return jsonResponse({ user: res.user }, 201);
    }

    const adminUserMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (adminUserMatch) {
      const adminPassword = request.headers.get('X-Admin-Password');
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const valid = await registry.registryVerifyAdminPassword(
        adminPassword,
        workerEnv.ADMIN_PASSWORD
      );
      if (!valid) {
        return errorResponse('Mật khẩu Admin không hợp lệ.', 401);
      }
      const userId = decodeURIComponent(adminUserMatch[1]);

      if (request.method === 'PATCH') {
        const body = (await request.json().catch(() => ({}))) as {
          status?: AccountStatus;
          displayName?: string;
          newPassword?: string;
        };
        const res = await registry.registryAdminUpdateUser({
          userId,
          status: body.status,
          displayName: body.displayName,
          newPassword: body.newPassword,
        });
        if (!res.ok) {
          return errorResponse(res.error, res.statusCode ?? 400);
        }
        return jsonResponse({ user: res.user });
      }

      if (request.method === 'DELETE') {
        const deleted = await registry.registryAdminDeleteUser(userId);
        if (!deleted) {
          return errorResponse('Không tìm thấy tài khoản.', 404);
        }
        return jsonResponse({ ok: true, deletedId: userId });
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/admin/invite-code') {
      const adminPassword = request.headers.get('X-Admin-Password');
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const valid = await registry.registryVerifyAdminPassword(
        adminPassword,
        workerEnv.ADMIN_PASSWORD
      );
      if (!valid) {
        return errorResponse('Mật khẩu Admin không hợp lệ.', 401);
      }
      const body = (await request.json().catch(() => ({}))) as {
        inviteCode?: string | null;
      };
      const res = await registry.registryAdminSetInviteCode(
        body.inviteCode ?? null
      );
      return jsonResponse({ ok: true, inviteCode: res.inviteCode });
    }

    if (request.method === 'POST' && url.pathname === '/api/rooms') {
      const token = extractBearerToken(request);
      if (!token) {
        return errorResponse(
          'Vui lòng đăng nhập tài khoản Giáo viên để tạo phòng học Live.',
          401
        );
      }
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const authUser = await registry.registryVerifyUserToken(
        token,
        workerEnv.AUTH_SECRET
      );
      if (!authUser) {
        return errorResponse(
          'Phiên đăng nhập Giáo viên đã hết hạn. Vui lòng đăng nhập lại.',
          401
        );
      }
      if (authUser.status === 'pending') {
        return errorResponse(
          'Tài khoản của bạn đang chờ Admin duyệt (hoặc nhập Mã mời) để mở quyền tạo lớp Live.',
          403
        );
      }
      if (authUser.status === 'disabled') {
        return errorResponse(
          'Tài khoản của bạn hiện đang bị Admin tạm khóa quyền tạo lớp Live.',
          403
        );
      }

      const body = (await request.json().catch(() => ({}))) as {
        title?: string;
        teacherName?: string;
        collaborationMode?: CollaborationMode;
      };
      const title = (body.title ?? '').trim().slice(0, 100) || 'Phòng học Klaswell';
      const teacherName =
        (body.teacherName ?? '').trim().slice(0, 60) ||
        authUser.displayName ||
        authUser.username;
      const collaborationMode: CollaborationMode =
        body.collaborationMode === 'shared' ? 'shared' : 'individual';

      let code = '';
      let stub: DurableObjectStub<ClassroomRoom> | null = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = generateRoomCode();
        const candidateStub = env.CLASSROOM_ROOM.getByName(candidate);
        if (!(await candidateStub.exists())) {
          code = candidate;
          stub = candidateStub;
          break;
        }
      }

      if (!stub || !code) {
        return errorResponse('Không thể tạo mã phòng lúc này, vui lòng thử lại.', 503);
      }

      const teacherToken = generateSecureToken();
      const room = await stub.createRoom({
        code,
        title,
        teacherName,
        teacherToken,
        ownerUserId: authUser.id,
        collaborationMode,
      });

      try {
        await registry.registryRegisterRoom(code, room.createdAt, authUser.id);
      } catch {
        // Ignore registry indexing failure
      }

      return jsonResponse({ code, teacherToken, room }, 201);
    }

    const ownerAccessMatch = url.pathname.match(
      /^\/api\/rooms\/([A-Za-z0-9]+)\/owner-access$/
    );
    if (request.method === 'POST' && ownerAccessMatch) {
      const token = extractBearerToken(request);
      if (!token) {
        return errorResponse('Vui lòng đăng nhập tài khoản Giáo viên.', 401);
      }
      const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
      const authUser = await registry.registryVerifyUserToken(
        token,
        workerEnv.AUTH_SECRET
      );
      if (!authUser || authUser.status !== 'active') {
        return errorResponse(
          'Tài khoản không hợp lệ hoặc chưa được duyệt.',
          403
        );
      }

      const code = normalizeCode(ownerAccessMatch[1]);
      if (code.length < 4 || code.length > 12) {
        return errorResponse('Mã phòng học không hợp lệ.', 400);
      }
      const stub = env.CLASSROOM_ROOM.getByName(code);
      const issued = await stub.issueOwnerTeacherToken(authUser.id);
      if (!issued) {
        return errorResponse(
          'Phòng học không tồn tại hoặc không thuộc tài khoản của bạn.',
          403
        );
      }
      return jsonResponse({
        ok: true,
        code,
        teacherToken: issued.teacherToken,
        teacherName: issued.teacherName,
      });
    }

    const roomMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)(\/.*)?$/);
    if (roomMatch) {
      const code = normalizeCode(roomMatch[1]);
      if (code.length < 4 || code.length > 12) {
        return errorResponse('Mã phòng học không hợp lệ.', 400);
      }
      const subPath = roomMatch[2] ?? '';
      const stub = env.CLASSROOM_ROOM.getByName(code);

      if (
        request.method === 'DELETE' &&
        !subPath &&
        !request.headers.get('X-Teacher-Token')
      ) {
        const token = extractBearerToken(request);
        if (token) {
          const registry = env.CLASSROOM_ROOM.getByName(REGISTRY_DO_NAME);
          const authUser = await registry.registryVerifyUserToken(
            token,
            workerEnv.AUTH_SECRET
          );
          if (authUser && authUser.status === 'active') {
            const deleted = await stub.deleteRoomByOwner(authUser.id);
            if (deleted) {
              await registry.registryUnregisterRoom(code);
              return jsonResponse({ ok: true });
            }
          }
        }
      }

      return stub.fetch(request);
    }

    return errorResponse('Not found', 404);
  },
};
