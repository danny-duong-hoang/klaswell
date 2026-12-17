import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { AudioAsset, WorksheetPage } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const VALID_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg']);
const VALID_IMAGE_EXT = /\.(png|jpe?g)$/i;
const VALID_PDF_EXT = /\.pdf$/i;
const VALID_AUDIO_EXT = /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i;

/** Cap rendered PDF page longest side to ~1650px for crisp readability at 200% zoom and fast loading */
const TARGET_PDF_MAX_DIMENSION = 1650;

function makePageId(prefix: string, index: number): string {
  return `${prefix}-${index}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function loadImageFromUrl(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error('Không thể đọc dữ liệu ảnh của trang đề bài.'));
    image.src = objectUrl;
  });
}

export async function loadSingleImagePage(
  file: File,
  sourcePageNumber: number
): Promise<WorksheetPage> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageFromUrl(objectUrl);
    if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      throw new Error('Ảnh đề không có kích thước hợp lệ.');
    }

    return {
      id: makePageId('img-page', sourcePageNumber),
      name: file.name,
      url: objectUrl,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      imageElement: img,
      sourcePageNumber,
      enginePreset: 'all',
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function loadPdfPages(
  file: File,
  onProgress?: (loadedPages: number, totalPages: number) => void
): Promise<WorksheetPage[]> {
  const arrayBuffer = await file.arrayBuffer();
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    await loadingTask?.destroy();
    const msg = err instanceof Error ? err.message : '';
    if (
      msg.includes('dynamically imported module') ||
      msg.includes('fake worker') ||
      msg.includes('Failed to fetch')
    ) {
      throw new Error(
        'Không thể nạp bộ đọc PDF từ máy chủ hiện tại (nếu bạn đang mở tab localhost sau khi tắt server, hãy tải lại trang hoặc dùng https://klaswell.vercel.app).'
      );
    }
    throw err;
  }
  const numPages = pdfDoc.numPages;

  if (numPages <= 0) {
    throw new Error('File PDF không có trang nào.');
  }

  const baseName = file.name.replace(/\.pdf$/i, '') || 'de-bai';
  const loadedPages: WorksheetPage[] = [];

  try {
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      onProgress?.(pageNum, numPages);
      const pdfPage = await pdfDoc.getPage(pageNum);
      const baseViewport = pdfPage.getViewport({ scale: 1 });
      const longestSide = Math.max(baseViewport.width, baseViewport.height, 1);
      const renderScale = Math.max(
        1.5,
        Math.min(2.5, TARGET_PDF_MAX_DIMENSION / longestSide)
      );
      const viewport = pdfPage.getViewport({ scale: renderScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Không thể khởi tạo bộ vẽ trang PDF.');
      }

      // Fill clean white paper background before rendering PDF page
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await pdfPage.render({
        canvasContext: ctx,
        canvas,
        viewport,
      }).promise;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Lỗi tạo ảnh trang PDF.'))),
          'image/png'
        );
      });

      const objectUrl = URL.createObjectURL(blob);
      const img = await loadImageFromUrl(objectUrl);

      loadedPages.push({
        id: makePageId('pdf-page', pageNum),
        name: `${baseName} - Trang ${pageNum}`,
        url: objectUrl,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        imageElement: img,
        sourcePageNumber: pageNum,
        enginePreset: 'all',
      });
    }

    return loadedPages;
  } catch (err) {
    // Cleanup already allocated blob URLs on failure
    for (const p of loadedPages) {
      URL.revokeObjectURL(p.url);
    }
    throw err;
  } finally {
    await loadingTask?.destroy();
  }
}

/**
 * Loads one or multiple uploaded files (PDF booklet or PNG/JPEG images) strictly client-side.
 */
export async function loadWorksheetFiles(
  files: FileList | File[],
  onProgress?: (statusText: string) => void
): Promise<WorksheetPage[]> {
  const fileArray = Array.from(files);
  if (fileArray.length === 0) {
    throw new Error('Vui lòng chọn ít nhất một file PDF, PNG hoặc JPEG.');
  }

  const allPages: WorksheetPage[] = [];
  let runningPageNum = 1;

  try {
    for (const file of fileArray) {
      const lowerType = file.type.toLowerCase();
      const isPdf = lowerType === 'application/pdf' || VALID_PDF_EXT.test(file.name);
      const isImage =
        VALID_IMAGE_TYPES.has(lowerType) || VALID_IMAGE_EXT.test(file.name);

      if (!isPdf && !isImage) {
        throw new Error(
          `Định dạng "${file.name}" không được hỗ trợ. Vui lòng chọn PDF, PNG hoặc JPEG.`
        );
      }

      if (isPdf) {
        const pdfPages = await loadPdfPages(file, (curr, total) => {
          onProgress?.(`Đang đọc PDF "${file.name}": trang ${curr} / ${total}...`);
        });
        for (const p of pdfPages) {
          allPages.push({
            ...p,
            sourcePageNumber: runningPageNum++,
          });
        }
      } else {
        onProgress?.(`Đang tải ảnh "${file.name}"...`);
        const imgPage = await loadSingleImagePage(file, runningPageNum++);
        allPages.push(imgPage);
      }
    }

    return allPages;
  } catch (err) {
    for (const p of allPages) {
      URL.revokeObjectURL(p.url);
    }
    throw err;
  }
}

export async function loadAudioFile(file: File): Promise<AudioAsset> {
  const isAudioType =
    file.type.toLowerCase().startsWith('audio/') || VALID_AUDIO_EXT.test(file.name);

  if (!isAudioType) {
    throw new Error('Vui lòng chọn file âm thanh hợp lệ (ưu tiên MP3, WAV, OGG, M4A).');
  }

  // Materialize audio bytes in memory so blob playback never breaks if the backing file handle drops.
  let memoryFile: File = file;
  if (typeof file.arrayBuffer === 'function' && file.size <= 64 * 1024 * 1024) {
    try {
      const buffer = await file.arrayBuffer();
      memoryFile = new File([buffer], file.name, {
        type: file.type || 'audio/mpeg',
      });
    } catch {
      memoryFile = file;
    }
  }

  const objectUrl = URL.createObjectURL(memoryFile);

  try {
    await new Promise<void>((resolve, reject) => {
      const probe = document.createElement('audio');
      probe.preload = 'metadata';
      const cleanup = () => {
        probe.onloadedmetadata = null;
        probe.onerror = null;
      };
      probe.onloadedmetadata = () => {
        cleanup();
        resolve();
      };
      probe.onerror = () => {
        cleanup();
        reject(
          new Error('Trình duyệt không thể phát file audio này. Vui lòng thử file MP3 hợp lệ.')
        );
      };
      probe.src = objectUrl;
    });

    return {
      name: file.name,
      url: objectUrl,
      blob: memoryFile,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}
