import { describe, expect, it } from 'vitest';
import {
  buildBinaryPackageBytes,
  decodeKlaswellPackage,
  type KlaswellPackageManifest,
} from '../utils/lessonPackage';

describe('Klaswell lesson package (.klaswell) binary codec', () => {
  it('encodes and decodes pages, engine presets, reading text, audio, bookmarks, and teacher notes accurately', () => {
    const imgBytes = new Uint8Array([10, 20, 30, 40, 50]);
    const audioBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);

    const manifest: KlaswellPackageManifest = {
      version: 1,
      title: 'Movers Test 1',
      savedAt: 1700000000000,
      pages: [
        {
          id: 'p1',
          name: 'Page 1',
          naturalWidth: 800,
          naturalHeight: 1100,
          sourcePageNumber: 1,
          enginePreset: 'colour-write',
          pageKind: 'image',
          binaryOffset: 0,
          binaryLength: imgBytes.byteLength,
          mimeType: 'image/jpeg',
        },
        {
          id: 'p2',
          name: 'Reading Passage',
          naturalWidth: 960,
          naturalHeight: 1200,
          sourcePageNumber: 2,
          enginePreset: 'all',
          pageKind: 'text',
          textDoc: {
            kind: 'passage',
            title: 'Rainforest',
            body: 'Hello world.',
          },
        },
      ],
      audio: {
        name: 'listening.mp3',
        mimeType: 'audio/mpeg',
        binaryOffset: imgBytes.byteLength,
        binaryLength: audioBytes.byteLength,
      },
      audioBookmarks: [{ id: 'bm1', timeSec: 15.5, label: 'Part 1' }],
      teacherBoardByPageId: {
        p1: {
          strokes: [],
          lines: [],
          stamps: [],
          texts: [],
        },
      },
    };

    const packed = buildBinaryPackageBytes(manifest, [imgBytes, audioBytes]);
    const copy = new Uint8Array(packed.byteLength);
    copy.set(packed);

    const decoded = decodeKlaswellPackage(copy.buffer);
    expect(decoded.manifest.title).toBe('Movers Test 1');
    expect(decoded.manifest.pages).toHaveLength(2);
    expect(decoded.manifest.pages[0].enginePreset).toBe('colour-write');
    expect(decoded.manifest.pages[1].textDoc?.title).toBe('Rainforest');
    expect(decoded.manifest.audioBookmarks).toEqual([
      { id: 'bm1', timeSec: 15.5, label: 'Part 1' },
    ]);
    expect(Array.from(decoded.pageBuffers['p1'].buffer)).toEqual([
      10, 20, 30, 40, 50,
    ]);
    expect(decoded.audioBuffer?.name).toBe('listening.mp3');
    expect(Array.from(decoded.audioBuffer?.buffer ?? [])).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
  });

  it('rejects malformed or non-.klaswell binary payloads cleanly', () => {
    const badMagic = new Uint8Array([1, 2, 3, 4, 0, 0, 0, 2]).buffer;
    expect(() => decodeKlaswellPackage(badMagic)).toThrow(/không đúng chuẩn/i);
  });
});
