import type {
  AccountStatus,
  AudioAsset,
  CollaborationMode,
  DashboardRoomItem,
  LiveRole,
  ParticipantInfo,
  ReadingTextDocument,
  RemotePageMeta,
  RoomSummary,
  TeacherAccount,
  WorksheetPage,
} from '../types';
import {
  TEXT_PAGE_CONTENT_TYPE,
  createTextWorksheetPage,
} from './readingTextLogic';

const AUDIO_CHUNK_SIZE = 3_500_000; // 3.5 MB per chunk (< 8 MB SQLite row limit)
const STORAGE_TEACHER_TOKENS_KEY = 'klaswell.live.teacherTokens.v1';
const STORAGE_STUDENT_IDENTITY_KEY = 'klaswell.live.studentIdentity.v1';
const STORAGE_API_OVERRIDE_KEY = 'klaswell.liveApiUrl';
const SESSION_ADMIN_PASSWORD_KEY = 'klaswell.live.adminPassword.v1';
const STORAGE_AUTH_TOKEN_KEY = 'klaswell.auth.token.v1';

export function getLiveApiBaseUrl(): string {
  try {
    const override = window.localStorage.getItem(STORAGE_API_OVERRIDE_KEY);
    if (override && override.trim()) {
      return override.trim().replace(/\/+$/, '');
    }
  } catch {
    // Ignore storage errors
  }

  const envUrl = import.meta.env.VITE_LIVE_API_URL as string | undefined;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '[::1]')
  ) {
    return 'http://127.0.0.1:8787';
  }

  return '';
}

export function isLiveBackendConfigured(): boolean {
  return getLiveApiBaseUrl().length > 0;
}

export function saveAuthToken(token: string): void {
  try {
    window.localStorage.setItem(STORAGE_AUTH_TOKEN_KEY, token);
  } catch {
    // Ignore storage errors
  }
}

export function getAuthToken(): string | null {
  try {
    const val = window.localStorage.getItem(STORAGE_AUTH_TOKEN_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function clearAuthToken(): void {
  try {
    window.localStorage.removeItem(STORAGE_AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function saveTeacherTokenForRoom(code: string, token: string): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_TEACHER_TOKENS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[code.toUpperCase()] = token;
    window.localStorage.setItem(STORAGE_TEACHER_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function getTeacherTokenForRoom(code: string): string | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_TEACHER_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[code.toUpperCase()] ?? null;
  } catch {
    return null;
  }
}

export function removeTeacherTokenForRoom(code: string): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_TEACHER_TOKENS_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, string>;
    delete map[code.toUpperCase()];
    window.localStorage.setItem(STORAGE_TEACHER_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function getAllSavedTeacherTokens(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_TEACHER_TOKENS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) {
        clean[k.toUpperCase()] = v.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getSavedAdminPassword(): string | null {
  try {
    const val = window.sessionStorage.getItem(SESSION_ADMIN_PASSWORD_KEY);
    return val && val.trim() ? val : null;
  } catch {
    return null;
  }
}

export function saveAdminPassword(password: string): void {
  try {
    window.sessionStorage.setItem(SESSION_ADMIN_PASSWORD_KEY, password);
  } catch {
    // Ignore storage errors
  }
}

export function clearSavedAdminPassword(): void {
  try {
    window.sessionStorage.removeItem(SESSION_ADMIN_PASSWORD_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function saveStudentIdentity(
  code: string,
  participantId: string,
  name: string
): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_STUDENT_IDENTITY_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<string, { participantId: string; name: string }>)
      : {};
    map[code.toUpperCase()] = { participantId, name };
    window.localStorage.setItem(STORAGE_STUDENT_IDENTITY_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function getSavedStudentIdentity(
  code: string
): { participantId: string; name: string } | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_STUDENT_IDENTITY_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<
      string,
      { participantId: string; name: string }
    >;
    return map[code.toUpperCase()] ?? null;
  } catch {
    return null;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(
      data.error || `Lỗi kết nối máy chủ phòng học (HTTP ${res.status}).`
    );
  }
  return data;
}

function requireBaseUrl(): string {
  const base = getLiveApiBaseUrl();
  if (!base) {
    throw new Error(
      'Chưa cấu hình máy chủ Phòng học Live (VITE_LIVE_API_URL). Vui lòng deploy Cloudflare Worker và gắn biến môi trường.'
    );
  }
  return base;
}

export async function deleteLiveRoom(
  code: string,
  teacherToken?: string | null
): Promise<void> {
  const base = requireBaseUrl();
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const headers: Record<string, string> = {};
  if (teacherToken) {
    headers['X-Teacher-Token'] = teacherToken;
  }
  const authToken = getAuthToken();
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const res = await fetch(`${base}/api/rooms/${cleanCode}`, {
    method: 'DELETE',
    headers,
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor;
        cursor += 1;
        await worker(items[idx], idx);
      }
    })
  );
}

export async function createLiveRoom(params: {
  title: string;
  teacherName: string;
  collaborationMode: CollaborationMode;
}): Promise<{ code: string; teacherToken: string; room: RoomSummary }> {
  const base = requireBaseUrl();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const authToken = getAuthToken();
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const res = await fetch(`${base}/api/rooms`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function registerTeacherAccount(params: {
  username: string;
  displayName?: string;
  password: string;
  inviteCode?: string;
}): Promise<{ user: TeacherAccount; token: string }> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{ user: TeacherAccount; token: string }>(
    res
  );
  saveAuthToken(data.token);
  return data;
}

export async function loginTeacherAccount(params: {
  username: string;
  password: string;
}): Promise<{ user: TeacherAccount; token: string }> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{ user: TeacherAccount; token: string }>(
    res
  );
  saveAuthToken(data.token);
  return data;
}

export async function fetchCurrentAccount(): Promise<TeacherAccount | null> {
  const token = getAuthToken();
  if (!token) return null;
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    clearAuthToken();
    return null;
  }
  const data = await parseJsonOrThrow<{ user: TeacherAccount }>(res);
  return data.user;
}

export async function activatePendingAccount(
  inviteCode: string
): Promise<TeacherAccount> {
  const token = getAuthToken();
  if (!token) {
    throw new Error('Vui lòng đăng nhập tài khoản trước.');
  }
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/auth/activate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ inviteCode }),
  });
  const data = await parseJsonOrThrow<{ user: TeacherAccount }>(res);
  return data.user;
}

export async function updateOwnAccountProfile(params: {
  displayName?: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<TeacherAccount> {
  const token = getAuthToken();
  if (!token) {
    throw new Error('Vui lòng đăng nhập tài khoản trước.');
  }
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/auth/profile`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{
    user: TeacherAccount;
    token?: string;
  }>(res);
  if (data.token) {
    saveAuthToken(data.token);
  }
  return data.user;
}

export async function requestOwnerRoomTeacherAccess(
  code: string
): Promise<{ code: string; teacherToken: string; teacherName: string }> {
  const token = getAuthToken();
  if (!token) {
    throw new Error('Vui lòng đăng nhập tài khoản Giáo viên.');
  }
  const base = requireBaseUrl();
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const res = await fetch(`${base}/api/rooms/${cleanCode}/owner-access`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await parseJsonOrThrow<{
    ok: boolean;
    code: string;
    teacherToken: string;
    teacherName: string;
  }>(res);
  saveTeacherTokenForRoom(data.code, data.teacherToken);
  return {
    code: data.code,
    teacherToken: data.teacherToken,
    teacherName: data.teacherName,
  };
}

export async function fetchLiveRoom(
  code: string,
  teacherToken?: string | null
): Promise<{ room: RoomSummary; participants: ParticipantInfo[] }> {
  const base = requireBaseUrl();
  const headers: Record<string, string> = {};
  if (teacherToken) {
    headers['X-Teacher-Token'] = teacherToken;
  }
  const res = await fetch(
    `${base}/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}`,
    { headers }
  );
  return parseJsonOrThrow(res);
}

export async function joinLiveRoom(params: {
  code: string;
  name: string;
  participantId?: string;
}): Promise<{ participantId: string; name: string; room: RoomSummary }> {
  const base = requireBaseUrl();
  const res = await fetch(
    `${base}/api/rooms/${encodeURIComponent(params.code.trim().toUpperCase())}/join`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: params.name,
        participantId: params.participantId,
      }),
    }
  );
  return parseJsonOrThrow(res);
}

export async function serializePageToImageBlob(
  page: WorksheetPage
): Promise<{ blob: Blob; contentType: string }> {
  if (page.pageKind === 'text' && page.textDoc) {
    const jsonBytes = JSON.stringify(page.textDoc);
    return {
      blob: new Blob([jsonBytes], { type: TEXT_PAGE_CONTENT_TYPE }),
      contentType: TEXT_PAGE_CONTENT_TYPE,
    };
  }

  const canvas = document.createElement('canvas');
  canvas.width = page.naturalWidth;
  canvas.height = page.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể nén trang đề để tải lên phòng học.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(page.imageElement, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) =>
        b ? resolve(b) : reject(new Error('Không thể chuyển đổi ảnh trang đề.')),
      'image/jpeg',
      0.86
    );
  });

  return { blob, contentType: 'image/jpeg' };
}

export async function uploadRoomPages(
  code: string,
  teacherToken: string,
  pages: WorksheetPage[],
  onProgress?: (text: string) => void
): Promise<RoomSummary> {
  const base = requireBaseUrl();
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());

  let uploadedCount = 0;
  onProgress?.(`Đang đồng bộ ${pages.length} trang đề...`);

  await runWithConcurrency(pages, 4, async (page, i) => {
    const { blob, contentType } = await serializePageToImageBlob(page);

    const qs = new URLSearchParams({
      name: page.name,
      width: String(page.naturalWidth),
      height: String(page.naturalHeight),
      sourcePageNumber: String(page.sourcePageNumber),
      enginePreset: page.enginePreset,
      sortOrder: String(i),
    });

    const res = await fetch(
      `${base}/api/rooms/${cleanCode}/pages/${encodeURIComponent(page.id)}?${qs.toString()}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
          'X-Teacher-Token': teacherToken,
        },
        body: blob,
      }
    );
    await parseJsonOrThrow(res);
    uploadedCount += 1;
    onProgress?.(`Đang đồng bộ trang đề (${uploadedCount}/${pages.length})...`);
  });

  const enginePresets: Record<string, string> = {};
  for (const p of pages) {
    enginePresets[p.id] = p.enginePreset;
  }

  const commitRes = await fetch(`${base}/api/rooms/${cleanCode}/pages-commit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Teacher-Token': teacherToken,
    },
    body: JSON.stringify({
      pageIds: pages.map((p) => p.id),
      enginePresets,
    }),
  });
  const data = await parseJsonOrThrow<{ ok: boolean; room: RoomSummary }>(
    commitRes
  );
  return data.room;
}

export async function uploadRoomAudio(
  code: string,
  teacherToken: string,
  audio: AudioAsset,
  onProgress?: (text: string) => void
): Promise<void> {
  const base = requireBaseUrl();
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  let blob: Blob | undefined = audio.blob;
  if (!blob) {
    const audioRes = await fetch(audio.url);
    blob = await audioRes.blob();
  }

  const totalChunks = Math.max(1, Math.ceil(blob.size / AUDIO_CHUNK_SIZE));
  const contentType = blob.type || 'audio/mpeg';
  let uploadedChunks = 0;

  const uploadChunk = async (idx: number) => {
    const slice = blob.slice(
      idx * AUDIO_CHUNK_SIZE,
      Math.min(blob.size, (idx + 1) * AUDIO_CHUNK_SIZE)
    );
    const qs = new URLSearchParams({
      index: String(idx),
      total: String(totalChunks),
      totalBytes: String(blob.size),
      name: audio.name,
    });
    const res = await fetch(`${base}/api/rooms/${cleanCode}/audio-chunk?${qs.toString()}`, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'X-Teacher-Token': teacherToken,
      },
      body: slice,
    });
    await parseJsonOrThrow(res);
    uploadedChunks += 1;
    onProgress?.(
      totalChunks > 1
        ? `Đang tải file audio (${uploadedChunks}/${totalChunks})...`
        : 'Đang tải file audio lên phòng học...'
    );
  };

  onProgress?.(
    totalChunks > 1
      ? `Đang tải file audio (0/${totalChunks})...`
      : 'Đang tải file audio lên phòng học...'
  );

  // Upload chunk 0 first so the Worker clears any prior chunks cleanly before concurrent middle chunks,
  // and upload the final chunk last so audio_meta + assets_updated commit after all chunks exist.
  await uploadChunk(0);
  if (totalChunks > 2) {
    const middleIndices = Array.from(
      { length: totalChunks - 2 },
      (_, offset) => offset + 1
    );
    await runWithConcurrency(middleIndices, 3, async (chunkIdx) => {
      await uploadChunk(chunkIdx);
    });
  }
  if (totalChunks > 1) {
    await uploadChunk(totalChunks - 1);
  }
}

export async function deleteRoomAudio(
  code: string,
  teacherToken: string
): Promise<RoomSummary> {
  const base = requireBaseUrl();
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const res = await fetch(`${base}/api/rooms/${cleanCode}/audio`, {
    method: 'DELETE',
    headers: {
      'X-Teacher-Token': teacherToken,
    },
  });
  const data = await parseJsonOrThrow<{ ok: boolean; room: RoomSummary }>(res);
  return data.room;
}

export function buildPageImageUrl(
  code: string,
  pageId: string,
  assetsVersion: number,
  teacherToken?: string | null
): string {
  const base = requireBaseUrl();
  const baseUrl = `${base}/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/pages/${encodeURIComponent(pageId)}/image?v=${assetsVersion}`;
  if (teacherToken) {
    return `${baseUrl}&token=${encodeURIComponent(teacherToken)}`;
  }
  return baseUrl;
}

export function buildRoomAudioUrl(code: string, assetsVersion: number): string {
  const base = requireBaseUrl();
  return `${base}/api/rooms/${encodeURIComponent(code.toUpperCase())}/audio?v=${assetsVersion}`;
}

export function buildRoomWebSocketUrl(params: {
  code: string;
  role: LiveRole;
  participantId?: string;
  name: string;
  teacherToken?: string | null;
}): string {
  const base = requireBaseUrl();
  const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
  const qs = new URLSearchParams({
    role: params.role,
    name: params.name,
  });
  if (params.participantId) qs.set('participantId', params.participantId);
  if (params.teacherToken) qs.set('token', params.teacherToken);
  return `${wsBase}/api/rooms/${encodeURIComponent(params.code.toUpperCase())}/ws?${qs.toString()}`;
}

export async function loadRemoteRoomPages(
  code: string,
  remotePages: RemotePageMeta[],
  assetsVersion: number,
  options?: {
    teacherToken?: string | null;
    existingPages?: WorksheetPage[];
  }
): Promise<WorksheetPage[]> {
  const sorted = [...remotePages].sort((a, b) => a.sortOrder - b.sortOrder);
  const existingById = new Map(
    (options?.existingPages ?? []).map((p) => [p.id, p])
  );
  const loaded = await Promise.all(
    sorted.map(async (meta) => {
      const url = buildPageImageUrl(
        code,
        meta.id,
        assetsVersion,
        options?.teacherToken
      );
      const existing = existingById.get(meta.id);
      if (existing && existing.url === url) {
        return {
          ...existing,
          name: meta.name,
          enginePreset: meta.enginePreset || 'all',
          remoteSortOrder: meta.sortOrder,
        } satisfies WorksheetPage;
      }

      if (meta.contentType && meta.contentType.includes('json')) {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(
            `Không tải được trang văn bản "${meta.name}" từ phòng học.`
          );
        }
        const textDoc = (await res.json()) as ReadingTextDocument;
        const page = createTextWorksheetPage({
          id: meta.id,
          sourcePageNumber: meta.sourcePageNumber,
          textDoc,
        });
        return {
          ...page,
          enginePreset: meta.enginePreset || 'all',
          remoteSortOrder: meta.sortOrder,
        } satisfies WorksheetPage;
      }

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = () =>
          reject(new Error(`Không tải được trang đề "${meta.name}" từ phòng học.`));
        image.src = url;
      });
      return {
        id: meta.id,
        name: meta.name,
        url,
        naturalWidth: img.naturalWidth || meta.naturalWidth,
        naturalHeight: img.naturalHeight || meta.naturalHeight,
        imageElement: img,
        sourcePageNumber: meta.sourcePageNumber,
        remoteSortOrder: meta.sortOrder,
        enginePreset: meta.enginePreset || 'all',
        pageKind: 'image',
      } satisfies WorksheetPage;
    })
  );
  return loaded;
}

export async function fetchMyDashboardRooms(): Promise<{
  rooms: DashboardRoomItem[];
  expiredCodes: string[];
  serverTime: number;
}> {
  const tokenMap = getAllSavedTeacherTokens();
  const entries = Object.entries(tokenMap).map(([code, teacherToken]) => ({
    code,
    teacherToken,
  }));
  const authToken = getAuthToken();
  if (entries.length === 0 && !authToken) {
    return { rooms: [], expiredCodes: [], serverTime: Date.now() };
  }

  const base = requireBaseUrl();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const res = await fetch(`${base}/api/dashboard/my-rooms`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ rooms: entries }),
  });
  const data = await parseJsonOrThrow<{
    rooms: DashboardRoomItem[];
    expiredCodes: string[];
    serverTime: number;
  }>(res);

  for (const expired of data.expiredCodes ?? []) {
    removeTeacherTokenForRoom(expired);
  }
  return data;
}

export async function fetchAdminStatus(): Promise<{ configured: boolean }> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/admin/status`);
  return parseJsonOrThrow<{ configured: boolean }>(res);
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/admin/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Password': password,
    },
    body: JSON.stringify({ password }),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
  return true;
}

export async function setAdminPassword(params: {
  currentPassword?: string | null;
  newPassword: string;
}): Promise<void> {
  const base = requireBaseUrl();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.currentPassword) {
    headers['X-Admin-Password'] = params.currentPassword;
  }
  const res = await fetch(`${base}/api/admin/password`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function fetchAdminDashboardRooms(
  adminPassword: string
): Promise<{ rooms: DashboardRoomItem[]; serverTime: number }> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/admin/rooms`, {
    headers: {
      'X-Admin-Password': adminPassword,
    },
  });
  return parseJsonOrThrow<{ rooms: DashboardRoomItem[]; serverTime: number }>(
    res
  );
}

export async function deleteAdminRoom(
  code: string,
  adminPassword: string
): Promise<void> {
  const base = requireBaseUrl();
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const res = await fetch(`${base}/api/admin/rooms/${cleanCode}`, {
    method: 'DELETE',
    headers: {
      'X-Admin-Password': adminPassword,
    },
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function bulkDeleteAdminRooms(
  codes: string[],
  adminPassword: string
): Promise<{ deletedCount: number }> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/admin/rooms/bulk-delete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Password': adminPassword,
    },
    body: JSON.stringify({ codes }),
  });
  return parseJsonOrThrow<{ ok: boolean; deletedCount: number }>(res);
}

export async function requestAdminRoomTeacherAccess(
  code: string,
  adminPassword: string
): Promise<{ code: string; teacherToken: string }> {
  const base = requireBaseUrl();
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const res = await fetch(`${base}/api/admin/rooms/${cleanCode}/access`, {
    method: 'POST',
    headers: {
      'X-Admin-Password': adminPassword,
    },
  });
  const data = await parseJsonOrThrow<{
    ok: boolean;
    code: string;
    teacherToken: string;
  }>(res);
  saveTeacherTokenForRoom(data.code, data.teacherToken);
  return { code: data.code, teacherToken: data.teacherToken };
}

export async function fetchAdminUsers(adminPassword: string): Promise<{
  users: TeacherAccount[];
  inviteCode: string | null;
}> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/admin/users`, {
    headers: {
      'X-Admin-Password': adminPassword,
    },
  });
  return parseJsonOrThrow<{
    users: TeacherAccount[];
    inviteCode: string | null;
  }>(res);
}

export async function createAdminUser(
  adminPassword: string,
  params: {
    username: string;
    displayName?: string;
    password: string;
    status?: AccountStatus;
  }
): Promise<TeacherAccount> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/admin/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Password': adminPassword,
    },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{ user: TeacherAccount }>(res);
  return data.user;
}

export async function updateAdminUser(
  adminPassword: string,
  userId: string,
  patch: {
    status?: AccountStatus;
    displayName?: string;
    newPassword?: string;
  }
): Promise<TeacherAccount> {
  const base = requireBaseUrl();
  const res = await fetch(
    `${base}/api/admin/users/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Password': adminPassword,
      },
      body: JSON.stringify(patch),
    }
  );
  const data = await parseJsonOrThrow<{ user: TeacherAccount }>(res);
  return data.user;
}

export async function deleteAdminUser(
  adminPassword: string,
  userId: string
): Promise<void> {
  const base = requireBaseUrl();
  const res = await fetch(
    `${base}/api/admin/users/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
      headers: {
        'X-Admin-Password': adminPassword,
      },
    }
  );
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function setAdminInviteCode(
  adminPassword: string,
  inviteCode: string | null
): Promise<{ inviteCode: string | null }> {
  const base = requireBaseUrl();
  const res = await fetch(`${base}/api/admin/invite-code`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Password': adminPassword,
    },
    body: JSON.stringify({ inviteCode }),
  });
  return parseJsonOrThrow<{ ok: boolean; inviteCode: string | null }>(res);
}
