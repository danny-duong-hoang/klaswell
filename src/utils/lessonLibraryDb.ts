const DB_NAME = 'klaswell-lesson-library-db';
const DB_VERSION = 1;
const STORE_NAME = 'lessons';

export interface SavedLessonRecord {
  id: string;
  title: string;
  savedAt: number;
  pagesCount: number;
  hasAudio: boolean;
  bookmarksCount: number;
  sizeBytes: number;
  packageBlob: Blob;
}

export type SavedLessonSummary = Omit<SavedLessonRecord, 'packageBlob'>;

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('Trình duyệt không hỗ trợ lưu trữ IndexedDB cục bộ.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Không thể mở thư viện giáo án cục bộ.'));
  });
}

export async function listSavedLessons(): Promise<SavedLessonSummary[]> {
  const db = await openLibraryDb();
  try {
    return await new Promise<SavedLessonSummary[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = ((req.result as SavedLessonRecord[]) ?? []).map((r) => ({
          id: r.id,
          title: r.title,
          savedAt: r.savedAt,
          pagesCount: r.pagesCount,
          hasAudio: r.hasAudio,
          bookmarksCount: r.bookmarksCount,
          sizeBytes: r.sizeBytes,
        }));
        items.sort((a, b) => b.savedAt - a.savedAt);
        resolve(items);
      };
      req.onerror = () =>
        reject(req.error ?? new Error('Không thể đọc danh sách giáo án.'));
    });
  } finally {
    db.close();
  }
}

export async function saveLessonToLibrary(params: {
  id?: string;
  title: string;
  pagesCount: number;
  hasAudio: boolean;
  bookmarksCount: number;
  packageBlob: Blob;
}): Promise<SavedLessonSummary> {
  const db = await openLibraryDb();
  const record: SavedLessonRecord = {
    id:
      params.id?.trim() ||
      `lesson-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: params.title.trim() || 'Bài giảng Klaswell',
    savedAt: Date.now(),
    pagesCount: params.pagesCount,
    hasAudio: params.hasAudio,
    bookmarksCount: params.bookmarksCount,
    sizeBytes: params.packageBlob.size,
    packageBlob: params.packageBlob,
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Không thể lưu bài giảng vào thư viện.'));
    });

    return {
      id: record.id,
      title: record.title,
      savedAt: record.savedAt,
      pagesCount: record.pagesCount,
      hasAudio: record.hasAudio,
      bookmarksCount: record.bookmarksCount,
      sizeBytes: record.sizeBytes,
    };
  } finally {
    db.close();
  }
}

export async function getSavedLessonBlob(id: string): Promise<SavedLessonRecord | null> {
  const db = await openLibraryDb();
  try {
    return await new Promise<SavedLessonRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () =>
        resolve((req.result as SavedLessonRecord | undefined) ?? null);
      req.onerror = () =>
        reject(req.error ?? new Error('Không thể mở giáo án từ thư viện.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteSavedLesson(id: string): Promise<void> {
  const db = await openLibraryDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Không thể xóa giáo án khỏi thư viện.'));
    });
  } finally {
    db.close();
  }
}

export function formatPackageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
