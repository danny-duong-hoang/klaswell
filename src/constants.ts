import type {
  AppSettings,
  ColourOption,
  EnginePresetDefinition,
  EnginePresetId,
} from './types';

export const SETTINGS_STORAGE_KEY = 'klaswell_app_settings_v1';
export const LEGACY_SETTINGS_STORAGE_KEY = 'lcw_app_settings_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  verticalPalette: false,
  singleLineRibbon: false,
  compactPalette: true,
  collapsiblePalette: false,
  ctrlWheelZoom: true,
  spacebarPan: true,
  shiftAxisLock: true,
  silentStudentInspection: true,
  showLiveCursors: true,
  toastDurationSec: 3,
  gamificationEffects: true,
};

export const WORKSHEET_FONT_FAMILY = "'Segoe UI', 'Trebuchet MS', Arial, sans-serif";
export const WORKSHEET_FONT_WEIGHT = 700;
export const WORKSHEET_LINE_HEIGHT = 1.25;

/**
 * Task Engine Presets mapped to Cambridge YLE / Primary Worksheet archetypes.
 * Teachers can assign a preset per page so students only see the relevant tools,
 * while still allowing "All tools" expansion anytime.
 */
export const ENGINE_PRESETS: Record<EnginePresetId, EnginePresetDefinition> = {
  all: {
    id: 'all',
    teacherLabel: 'Đầy đủ bộ công cụ (Tất cả dạng bài)',
    badgeLabel: 'All Tools',
    examHint: 'Mở toàn bộ công cụ nối dây, tích chọn, điền từ và tô màu',
    tools: [
      'colour',
      'line',
      'text',
      'letter',
      'tick',
      'cross',
      'circle',
      'highlighter',
      'note',
      'eraser',
      'pan',
    ],
    defaultTool: 'colour',
  },
  'draw-lines': {
    id: 'draw-lines',
    teacherLabel: 'Engine 1: Nối tên / Nối hình (Draw Lines)',
    badgeLabel: 'Draw Lines',
    examHint: 'Listening Part 1 — Kéo đường thẳng nối tên với nhân vật/đồ vật',
    tools: ['line', 'pan'],
    defaultTool: 'line',
  },
  'write-fill': {
    id: 'write-fill',
    teacherLabel: 'Engine 2: Nghe / Đọc & Điền từ (Write & Fill)',
    badgeLabel: 'Write & Fill',
    examHint: 'Listening Part 2–3, Reading & Writing Part 1, 3, 4, 5, 6 — Điền từ, điền chữ A–H, tô dạ quang & gạch từ đã dùng',
    tools: ['text', 'letter', 'highlighter', 'note', 'line', 'eraser', 'pan'],
    defaultTool: 'text',
  },
  'tick-circle': {
    id: 'tick-circle',
    teacherLabel: 'Engine 3: Đánh dấu Tick / Khoanh đáp án (Tick & Circle)',
    badgeLabel: 'Tick & Circle',
    examHint: 'Listening Part 4, Reading & Writing Part 2, 3 — Đánh dấu ✓, ✗ vào ô vuông hoặc khoanh tròn ◯ đáp án A/B/C',
    tools: ['tick', 'circle', 'cross', 'highlighter', 'note', 'eraser', 'pan'],
    defaultTool: 'tick',
  },
  'colour-write': {
    id: 'colour-write',
    teacherLabel: 'Engine 4: Nghe, Tô màu & Viết (Colour & Write)',
    badgeLabel: 'Colour & Write',
    examHint: 'Listening Part 5 — Tô màu bán trong suốt giữ nét gốc và viết chữ lên biển hiệu',
    tools: ['colour', 'text', 'eraser', 'pan'],
    defaultTool: 'colour',
  },
};

export const ENGINE_PRESET_LIST: EnginePresetDefinition[] = [
  ENGINE_PRESETS.all,
  ENGINE_PRESETS['draw-lines'],
  ENGINE_PRESETS['write-fill'],
  ENGINE_PRESETS['tick-circle'],
  ENGINE_PRESETS['colour-write'],
];

/**
 * Standard 10 colours for primary listening & reading exercises.
 * Opacities are tuned so colours look vibrant on white areas while keeping
 * original black line-art details clearly visible.
 */
export const COLOUR_PALETTE: ColourOption[] = [
  {
    id: 'red',
    label: 'Red',
    strokeHex: '#ef4444',
    opacity: 0.48,
    swatchHex: '#ef4444',
    textHex: '#dc2626',
  },
  {
    id: 'blue',
    label: 'Blue',
    strokeHex: '#2563eb',
    opacity: 0.46,
    swatchHex: '#2563eb',
    textHex: '#1d4ed8',
  },
  {
    id: 'green',
    label: 'Green',
    strokeHex: '#16a34a',
    opacity: 0.48,
    swatchHex: '#16a34a',
    textHex: '#15803d',
  },
  {
    id: 'yellow',
    label: 'Yellow',
    strokeHex: '#facc15',
    opacity: 0.56,
    swatchHex: '#facc15',
    textHex: '#b45309',
  },
  {
    id: 'orange',
    label: 'Orange',
    strokeHex: '#f97316',
    opacity: 0.50,
    swatchHex: '#f97316',
    textHex: '#ea580c',
  },
  {
    id: 'purple',
    label: 'Purple',
    strokeHex: '#9333ea',
    opacity: 0.46,
    swatchHex: '#9333ea',
    textHex: '#7e22ce',
  },
  {
    id: 'pink',
    label: 'Pink',
    strokeHex: '#ec4899',
    opacity: 0.48,
    swatchHex: '#f472b6',
    textHex: '#db2777',
  },
  {
    id: 'brown',
    label: 'Brown',
    strokeHex: '#92400e',
    opacity: 0.50,
    swatchHex: '#92400e',
    textHex: '#78350f',
  },
  {
    id: 'black',
    label: 'Black',
    strokeHex: '#0f172a',
    opacity: 0.56,
    swatchHex: '#1e293b',
    textHex: '#0f172a',
  },
  {
    id: 'grey',
    label: 'Grey',
    strokeHex: '#94a3b8',
    opacity: 0.44,
    swatchHex: '#94a3b8',
    textHex: '#475569',
  },
];

export const HIGHLIGHTER_OPACITY = 0.28;

export const BRUSH_SIZE_PRESETS = [
  { label: 'S', value: 10, title: 'Small size' },
  { label: 'M', value: 22, title: 'Medium size' },
  { label: 'L', value: 36, title: 'Large size' },
  { label: 'XL', value: 54, title: 'Extra large size' },
];

export const LINE_WIDTH_PRESETS = [
  { label: 'Thin', value: 3, title: 'Thin line' },
  { label: 'Medium', value: 5, title: 'Medium line' },
  { label: 'Thick', value: 8, title: 'Thick line' },
];

export const STAMP_SIZE_PRESETS = [
  { label: 'S', value: 14, title: 'Small mark' },
  { label: 'M', value: 20, title: 'Medium mark' },
  { label: 'L', value: 28, title: 'Large mark' },
];

export const TEXT_SIZE_PRESETS = [
  { label: 'S', value: 18, title: 'Small text' },
  { label: 'M', value: 24, title: 'Medium text' },
  { label: 'L', value: 34, title: 'Large text' },
];

export const MIN_ZOOM = 0.4;
export const MAX_ZOOM = 3.5;
export const ZOOM_STEP = 0.25;

/**
 * Scales logical brush/font/stamp/line sizes proportionally to the worksheet's natural resolution
 * so tools feel consistent across both low-res (700px) and high-res (2400px) pages.
 */
export function toNaturalSize(
  logicalSize: number,
  naturalWidth: number,
  naturalHeight: number
): number {
  const referenceDimension = Math.min(naturalWidth, naturalHeight);
  const ratio = Math.max(0.4, referenceDimension / 900);
  return Math.max(1.5, Math.round(logicalSize * ratio * 10) / 10);
}
