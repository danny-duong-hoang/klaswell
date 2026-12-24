import type {
  AudioAsset,
  AudioBookmark,
  EnginePresetId,
  ReadingTextDocument,
  WorkSnapshot,
  WorksheetPage,
} from '../types';
import { sanitizeAudioBookmarks } from './audioBookmarkLogic';
import { createTextWorksheetPage } from './readingTextLogic';

const PACKAGE_MAGIC = [0x4b, 0x4c, 0x57, 0x31] as const; // "KLW1"

export interface KlaswellPackagePageMeta {
  id: string;
  name: string;
  naturalWidth: number;
  naturalHeight: number;
  sourcePageNumber: number;
  enginePreset: EnginePresetId;
  pageKind: 'image' | 'text';
  textDoc?: ReadingTextDocument;
  binaryOffset?: number;
  binaryLength?: number;
  mimeType?: string;
}

export interface KlaswellPackageManifest {
  version: 1;
  title: string;
  savedAt: number;
  pages: KlaswellPackagePageMeta[];
  audio?: {
    name: string;
    mimeType: string;
    binaryOffset: number;
    binaryLength: number;
  } | null;
  audioBookmarks?: AudioBookmark[];
  teacherBoardByPageId?: Record<string, WorkSnapshot>;
}

export interface DecodedKlaswellPackage {
  manifest: KlaswellPackageManifest;
  pageBuffers: Record<string, { buffer: Uint8Array; mimeType: string }>;
  audioBuffer: { buffer: Uint8Array; name: string; mimeType: string } | null;
}

export interface HydratedKlaswellPackage {
  title: string;
  pages: WorksheetPage[];
  pageObjectUrls: string[];
  audio: AudioAsset | null;
  audioBookmarks: AudioBookmark[];
  teacherBoardByPageId: Record<string, WorkSnapshot>;
}

/**
 * Pure binary encoder: [KLW1 magic (4B)][headerLen uint32 BE (4B)][UTF-8 JSON manifest][binary chunks]
 */
export function buildBinaryPackageBytes(
  manifest: KlaswellPackageManifest,
  chunks: Uint8Array[]
): Uint8Array {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(manifest));
  let totalBinaryBytes = 0;
  for (const chunk of chunks) {
    totalBinaryBytes += chunk.byteLength;
  }

  const totalBytes = 8 + jsonBytes.byteLength + totalBinaryBytes;
  const output = new Uint8Array(totalBytes);
  output[0] = PACKAGE_MAGIC[0];
  output[1] = PACKAGE_MAGIC[1];
  output[2] = PACKAGE_MAGIC[2];
  output[3] = PACKAGE_MAGIC[3];

  const view = new DataView(output.buffer);
  view.setUint32(4, jsonBytes.byteLength, false);
  output.set(jsonBytes, 8);

  let cursor = 8 + jsonBytes.byteLength;
  for (const chunk of chunks) {
    output.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return output;
}

/**
 * Decodes a `.klaswell` binary buffer into its manifest + sliced page/audio byte arrays.
 */
export function decodeKlaswellPackage(
  arrayBuffer: ArrayBuffer
): DecodedKlaswellPackage {
  const bytes = new Uint8Array(arrayBuffer);
  if (bytes.byteLength < 8) {
    throw new Error('File .klaswell không hợp lệ hoặc bị hỏng.');
  }
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== PACKAGE_MAGIC[i]) {
      throw new Error(
        'Định dạng file không đúng chuẩn gói bài giảng Klaswell (.klaswell).'
      );
    }
  }

  const view = new DataView(arrayBuffer);
  const headerLength = view.getUint32(4, false);
  const payloadStart = 8 + headerLength;
  if (headerLength === 0 || payloadStart > bytes.byteLength) {
    throw new Error('Phần tiêu đề gói bài giảng .klaswell bị hỏng.');
  }

  let manifest: KlaswellPackageManifest;
  try {
    const headerJson = new TextDecoder().decode(bytes.subarray(8, payloadStart));
    manifest = JSON.parse(headerJson) as KlaswellPackageManifest;
  } catch {
    throw new Error('Không thể đọc dữ liệu cấu trúc trong file .klaswell.');
  }

  if (
    !manifest ||
    manifest.version !== 1 ||
    !Array.isArray(manifest.pages)
  ) {
    throw new Error('Phiên bản gói bài giảng .klaswell không được hỗ trợ.');
  }

  const payload = bytes.subarray(payloadStart);
  const pageBuffers: Record<string, { buffer: Uint8Array; mimeType: string }> =
    {};

  for (const page of manifest.pages) {
    if (page.pageKind === 'text') continue;
    const offset = page.binaryOffset ?? 0;
    const length = page.binaryLength ?? 0;
    if (
      offset < 0 ||
      length <= 0 ||
      offset + length > payload.byteLength
    ) {
      throw new Error(`Dữ liệu hình ảnh trang "${page.name}" bị thiếu hoặc hỏng.`);
    }
    pageBuffers[page.id] = {
      buffer: payload.slice(offset, offset + length),
      mimeType: page.mimeType || 'image/jpeg',
    };
  }

  let audioBuffer: DecodedKlaswellPackage['audioBuffer'] = null;
  if (manifest.audio) {
    const { binaryOffset, binaryLength, name, mimeType } = manifest.audio;
    if (
      binaryOffset < 0 ||
      binaryLength <= 0 ||
      binaryOffset + binaryLength > payload.byteLength
    ) {
      throw new Error('Dữ liệu file nghe trong gói bài giảng bị hỏng.');
    }
    audioBuffer = {
      buffer: payload.slice(binaryOffset, binaryOffset + binaryLength),
      name: name || 'listening-audio.mp3',
      mimeType: mimeType || 'audio/mpeg',
    };
  }

  return {
    manifest,
    pageBuffers,
    audioBuffer,
  };
}

async function extractImagePageBytes(
  page: WorksheetPage
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  try {
    const resp = await fetch(page.url);
    if (resp.ok) {
      const buf = new Uint8Array(await resp.arrayBuffer());
      const contentType = resp.headers.get('Content-Type') || 'image/jpeg';
      if (buf.byteLength > 0) {
        return { bytes: buf, mimeType: contentType };
      }
    }
  } catch {
    // Fallback to drawing the loaded HTMLImageElement below
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, page.naturalWidth);
  canvas.height = Math.max(1, page.naturalHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error(`Không thể đóng gói hình ảnh trang "${page.name}".`);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(page.imageElement, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode image.'))),
      'image/jpeg',
      0.92
    );
  });
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mimeType: 'image/jpeg',
  };
}

/**
 * Packages the current pages, engines, audio, audio bookmarks, and optional
 * teacher board annotations into a portable `.klaswell` binary Blob.
 */
export async function encodeKlaswellPackageBlob(params: {
  title: string;
  pages: WorksheetPage[];
  audio: AudioAsset | null;
  audioBookmarks: AudioBookmark[];
  teacherBoardByPageId?: Record<string, WorkSnapshot>;
}): Promise<Blob> {
  const { title, pages, audio, audioBookmarks, teacherBoardByPageId } = params;
  const chunks: Uint8Array[] = [];
  let offsetCursor = 0;

  const pageMetas: KlaswellPackagePageMeta[] = [];
  for (const page of pages) {
    if (page.pageKind === 'text' && page.textDoc) {
      pageMetas.push({
        id: page.id,
        name: page.name,
        naturalWidth: page.naturalWidth,
        naturalHeight: page.naturalHeight,
        sourcePageNumber: page.sourcePageNumber,
        enginePreset: page.enginePreset,
        pageKind: 'text',
        textDoc: page.textDoc,
      });
      continue;
    }

    const { bytes, mimeType } = await extractImagePageBytes(page);
    pageMetas.push({
      id: page.id,
      name: page.name,
      naturalWidth: page.naturalWidth,
      naturalHeight: page.naturalHeight,
      sourcePageNumber: page.sourcePageNumber,
      enginePreset: page.enginePreset,
      pageKind: 'image',
      binaryOffset: offsetCursor,
      binaryLength: bytes.byteLength,
      mimeType,
    });
    chunks.push(bytes);
    offsetCursor += bytes.byteLength;
  }

  let audioMeta: KlaswellPackageManifest['audio'] = null;
  if (audio) {
    let audioBytes: Uint8Array | null = null;
    let mimeType = audio.blob?.type || 'audio/mpeg';
    if (audio.blob) {
      audioBytes = new Uint8Array(await audio.blob.arrayBuffer());
    } else if (audio.url) {
      const resp = await fetch(audio.url);
      if (resp.ok) {
        mimeType = resp.headers.get('Content-Type') || mimeType;
        audioBytes = new Uint8Array(await resp.arrayBuffer());
      }
    }
    if (audioBytes && audioBytes.byteLength > 0) {
      audioMeta = {
        name: audio.name,
        mimeType,
        binaryOffset: offsetCursor,
        binaryLength: audioBytes.byteLength,
      };
      chunks.push(audioBytes);
      offsetCursor += audioBytes.byteLength;
    }
  }

  const manifest: KlaswellPackageManifest = {
    version: 1,
    title: title.trim() || 'Bài giảng Klaswell',
    savedAt: Date.now(),
    pages: pageMetas,
    audio: audioMeta,
    audioBookmarks: sanitizeAudioBookmarks(audioBookmarks),
    teacherBoardByPageId:
      teacherBoardByPageId && Object.keys(teacherBoardByPageId).length > 0
        ? teacherBoardByPageId
        : undefined,
  };

  const binary = buildBinaryPackageBytes(manifest, chunks);
  const copy = new Uint8Array(binary.byteLength);
  copy.set(binary);
  return new Blob([copy.buffer], { type: 'application/octet-stream' });
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Không thể giải mã hình ảnh trong gói bài giảng.'));
    img.src = url;
  });
}

/**
 * Hydrates a `.klaswell` Blob into live in-memory `WorksheetPage[]` and `AudioAsset`
 * ready to mount in the workspace.
 */
export async function hydrateKlaswellPackageBlob(
  blob: Blob
): Promise<HydratedKlaswellPackage> {
  const buffer = await blob.arrayBuffer();
  const decoded = decodeKlaswellPackage(buffer);
  const { manifest, pageBuffers, audioBuffer } = decoded;

  const pages: WorksheetPage[] = [];
  const pageObjectUrls: string[] = [];

  try {
    for (const meta of manifest.pages) {
      if (meta.pageKind === 'text' && meta.textDoc) {
        const textPage = createTextWorksheetPage({
          id: meta.id,
          sourcePageNumber: meta.sourcePageNumber,
          textDoc: meta.textDoc,
        });
        pages.push({
          ...textPage,
          name: meta.name,
          enginePreset: meta.enginePreset || 'all',
        });
        continue;
      }

      const bin = pageBuffers[meta.id];
      if (!bin) continue;
      const imgBuf = new Uint8Array(bin.buffer.byteLength);
      imgBuf.set(bin.buffer);
      const imgBlob = new Blob([imgBuf.buffer], { type: bin.mimeType });
      const url = URL.createObjectURL(imgBlob);
      pageObjectUrls.push(url);
      const imageElement = await loadImageElement(url);
      pages.push({
        id: meta.id,
        name: meta.name,
        url,
        naturalWidth: imageElement.naturalWidth || meta.naturalWidth,
        naturalHeight: imageElement.naturalHeight || meta.naturalHeight,
        imageElement,
        sourcePageNumber: meta.sourcePageNumber,
        enginePreset: meta.enginePreset || 'all',
        pageKind: 'image',
      });
    }

    let audio: AudioAsset | null = null;
    if (audioBuffer) {
      const aBuf = new Uint8Array(audioBuffer.buffer.byteLength);
      aBuf.set(audioBuffer.buffer);
      const aBlob = new Blob([aBuf.buffer], { type: audioBuffer.mimeType });
      const audioUrl = URL.createObjectURL(aBlob);
      audio = {
        name: audioBuffer.name,
        url: audioUrl,
        blob: aBlob,
      };
    }

    return {
      title: manifest.title,
      pages,
      pageObjectUrls,
      audio,
      audioBookmarks: sanitizeAudioBookmarks(manifest.audioBookmarks),
      teacherBoardByPageId: manifest.teacherBoardByPageId ?? {},
    };
  } catch (err) {
    for (const u of pageObjectUrls) {
      URL.revokeObjectURL(u);
    }
    throw err;
  }
}
