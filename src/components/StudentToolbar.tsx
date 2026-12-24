import React, { useEffect, useRef, useState } from 'react';
import {
  CaseUpper,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Eraser,
  FileDown,
  Hand,
  Highlighter,
  Layers,
  Maximize2,
  Minimize2,
  Paintbrush,
  Pin,
  Redo2,
  RotateCcw,
  Slash,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BRUSH_SIZE_PRESETS,
  COLOUR_PALETTE,
  ENGINE_PRESETS,
  LINE_WIDTH_PRESETS,
  STAMP_SIZE_PRESETS,
  TEXT_SIZE_PRESETS,
} from '../constants';
import type { ColourOption, EnginePresetId, ToolType } from '../types';
import { isCustomColourOption } from '../utils/colorUtils';
import { ColourMixerPopover } from './ColourMixerPopover';

interface StudentToolbarProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  enginePreset: EnginePresetId;
  showAllToolsOverride: boolean;
  onToggleAllToolsOverride: () => void;
  selectedColour: ColourOption;
  onSelectColour: (colour: ColourOption) => void;
  recentCustomColours: ColourOption[];
  onCommitCustomColour: (colour: ColourOption) => void;
  logicalBrushSize: number;
  onChangeBrushSize: (size: number) => void;
  logicalLineWidth: number;
  onChangeLineWidth: (width: number) => void;
  logicalStampSize: number;
  onChangeStampSize: (size: number) => void;
  logicalTextSize: number;
  onChangeTextSize: (size: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  hasWork: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRequestClearAll: () => void;
  zoomPercent: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitScreen: () => void;
  totalPages: number;
  onDownloadPng: () => void;
  onDownloadPdf: () => void;
  isExporting: boolean;
  singleLineRibbon: boolean;
  verticalPalette: boolean;
  compactPalette: boolean;
  collapsiblePalette: boolean;
  onToggleCollapsiblePalette: () => void;
  isStudentFullscreen: boolean;
  onExitStudentFullscreen: () => void;
  allowedToolsOverride?: ToolType[] | null;
  hideHistoryActions?: boolean;
  hideClearAll?: boolean;
}

const TOOL_BUTTON_META: Record<
  ToolType,
  { label: string; testId: string; title: string }
> = {
  colour: {
    label: 'Colour',
    testId: 'tool-colour',
    title: 'Colour picture with semi-transparent marker',
  },
  line: {
    label: 'Line',
    testId: 'tool-line',
    title: 'Draw straight line to match names or cross out words',
  },
  text: {
    label: 'Text',
    testId: 'tool-text',
    title: 'Write words or sentences on the worksheet',
  },
  letter: {
    label: 'Letter',
    testId: 'tool-letter',
    title: 'Write an uppercase letter (A–Z) inside a small box',
  },
  tick: {
    label: 'Tick',
    testId: 'tool-tick',
    title: 'Place a tick (✓) mark inside a box',
  },
  circle: {
    label: 'Circle',
    testId: 'tool-circle',
    title: 'Circle an answer letter (A, B, C) or drag around a word',
  },
  cross: {
    label: 'Cross',
    testId: 'tool-cross',
    title: 'Place a cross (✗) mark inside a box',
  },
  highlighter: {
    label: 'Highlight',
    testId: 'tool-highlighter',
    title: 'Highlight key words in reading passages',
  },
  note: {
    label: 'Ghim Note',
    testId: 'tool-note',
    title: 'Thả ghim ghi chú (từ vựng / dẫn chứng Q1–Q5) lên file PDF hoặc Ảnh',
  },
  eraser: {
    label: 'Eraser',
    testId: 'tool-eraser',
    title: 'Erase colour or highlighter strokes',
  },
  pan: {
    label: 'Move',
    testId: 'tool-pan',
    title: 'Move around worksheet when zoomed in (or hold Space)',
  },
};

function renderToolIcon(tool: ToolType, size: number) {
  switch (tool) {
    case 'colour':
      return <Paintbrush size={size} />;
    case 'line':
      return <Slash size={size} />;
    case 'text':
      return <Type size={size} />;
    case 'letter':
      return <CaseUpper size={size} />;
    case 'tick':
      return <Check size={size} strokeWidth={3} />;
    case 'circle':
      return <Circle size={size} strokeWidth={2.5} />;
    case 'cross':
      return <X size={size} strokeWidth={3} />;
    case 'highlighter':
      return <Highlighter size={size} />;
    case 'note':
      return <Pin size={size} />;
    case 'eraser':
      return <Eraser size={size} />;
    case 'pan':
      return <Hand size={size} />;
  }
}

export const StudentToolbar: React.FC<StudentToolbarProps> = ({
  activeTool,
  onSelectTool,
  enginePreset,
  showAllToolsOverride,
  onToggleAllToolsOverride,
  selectedColour,
  onSelectColour,
  recentCustomColours,
  onCommitCustomColour,
  logicalBrushSize,
  onChangeBrushSize,
  logicalLineWidth,
  onChangeLineWidth,
  logicalStampSize,
  onChangeStampSize,
  logicalTextSize,
  onChangeTextSize,
  canUndo,
  canRedo,
  hasWork,
  onUndo,
  onRedo,
  onRequestClearAll,
  zoomPercent,
  canZoomIn,
  canZoomOut,
  onZoomIn,
  onZoomOut,
  onFitScreen,
  totalPages,
  onDownloadPng,
  onDownloadPdf,
  isExporting,
  singleLineRibbon,
  verticalPalette,
  compactPalette,
  collapsiblePalette,
  onToggleCollapsiblePalette,
  isStudentFullscreen,
  onExitStudentFullscreen,
  allowedToolsOverride = null,
  hideHistoryActions = false,
  hideClearAll = false,
}) => {
  const [isHoverOpen, setIsHoverOpen] = useState(false);
  const [isMixerOpen, setIsMixerOpen] = useState(false);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const mixerTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!collapsiblePalette) {
      setIsHoverOpen(false);
    }
  }, [collapsiblePalette]);

  const usesPalette = activeTool !== 'eraser' && activeTool !== 'pan';

  useEffect(() => {
    if (!usesPalette || verticalPalette) {
      setIsMixerOpen(false);
    }
  }, [usesPalette, verticalPalette]);

  const openHoverPopover = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setIsHoverOpen(true);
  };

  const scheduleCloseHoverPopover = () => {
    if (isMixerOpen) return;
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setIsHoverOpen(false);
      hoverCloseTimerRef.current = null;
    }, 160);
  };

  const iconSize = singleLineRibbon ? 16 : 19;
  const presetDef = ENGINE_PRESETS[enginePreset] ?? ENGINE_PRESETS.all;
  const visibleTools = allowedToolsOverride
    ? allowedToolsOverride
    : enginePreset === 'all' || showAllToolsOverride
      ? ENGINE_PRESETS.all.tools
      : presetDef.tools;

  const usesSolidSwatch =
    activeTool !== 'colour' && activeTool !== 'highlighter';
  const isCustomSelected = isCustomColourOption(selectedColour);
  const customDisplayColor = usesSolidSwatch
    ? selectedColour.textHex
    : selectedColour.swatchHex;

  return (
    <div
      className={`student-toolbar-shell ${
        singleLineRibbon ? 'is-single-line' : ''
      }`}
      data-testid="student-toolbar"
    >
      {/* Main Row: Kid-Friendly Action Buttons in Simple English */}
      <div
        className={`toolbar-primary-row ${
          singleLineRibbon ? 'is-single-line' : ''
        }`}
        data-testid="toolbar-primary-row"
      >
        {/* Dynamic Task Engine Tools */}
        <div className="tool-group" role="toolbar" aria-label="Worksheet tools">
          {visibleTools.map((tool) => {
            const meta = TOOL_BUTTON_META[tool];
            return (
              <button
                key={tool}
                type="button"
                className={`kid-tool-btn ${
                  activeTool === tool ? 'is-active' : ''
                }`}
                data-testid={meta.testId}
                title={meta.title}
                onClick={() => onSelectTool(tool)}
              >
                {renderToolIcon(tool, iconSize)}
                <span>{meta.label}</span>
              </button>
            );
          })}

          {!allowedToolsOverride && enginePreset !== 'all' && !isStudentFullscreen && (
            <button
              type="button"
              className={`engine-more-tools-btn ${
                showAllToolsOverride ? 'is-expanded' : ''
              }`}
              data-testid="btn-toggle-all-tools"
              onClick={onToggleAllToolsOverride}
              title={
                showAllToolsOverride
                  ? `Return to ${presetDef.badgeLabel} tools`
                  : 'Show all available tools'
              }
            >
              <Layers size={15} />
              <span>
                {showAllToolsOverride ? presetDef.badgeLabel : 'All tools'}
              </span>
            </button>
          )}
        </div>

        {/* Hover-expandable Palette Trigger (shown when horizontal palette is collapsed) */}
        {!verticalPalette && collapsiblePalette && (
          <div
            className="palette-hover-trigger-wrap"
            onMouseEnter={openHoverPopover}
            onMouseLeave={scheduleCloseHoverPopover}
          >
            <button
              type="button"
              className={`palette-collapse-trigger ${
                isHoverOpen ? 'is-open' : ''
              }`}
              data-testid="palette-collapse-trigger"
              onClick={() => setIsHoverOpen((prev) => !prev)}
              title="Rê chuột hoặc bấm để mở bảng màu & cỡ nét"
              aria-expanded={isHoverOpen}
            >
              {usesPalette && (
                <span
                  className="palette-trigger-dot"
                  style={{
                    backgroundColor: usesSolidSwatch
                      ? selectedColour.textHex
                      : selectedColour.swatchHex,
                  }}
                />
              )}
              <span>{usesPalette ? selectedColour.label : 'Size'}</span>
              <ChevronDown size={14} />
            </button>
          </div>
        )}

        {/* Undo / Redo / Clear all */}
        {(!hideHistoryActions || !hideClearAll) && (
          <div className="tool-group" role="toolbar" aria-label="History controls">
            {!hideHistoryActions && (
              <>
                <button
                  type="button"
                  className="kid-tool-btn is-icon-btn"
                  data-testid="btn-undo"
                  disabled={!canUndo}
                  onClick={onUndo}
                  title="Undo"
                  aria-label="Undo"
                >
                  <Undo2 size={iconSize} />
                </button>

                <button
                  type="button"
                  className="kid-tool-btn is-icon-btn"
                  data-testid="btn-redo"
                  disabled={!canRedo}
                  onClick={onRedo}
                  title="Redo"
                  aria-label="Redo"
                >
                  <Redo2 size={iconSize} />
                </button>
              </>
            )}

            {!hideClearAll && (
              <button
                type="button"
                className="kid-tool-btn danger-outline compact"
                data-testid="btn-clear-all"
                disabled={!hasWork}
                onClick={onRequestClearAll}
                title="Clear all marks on this page"
              >
                <RotateCcw size={iconSize - 1} />
                <span>Clear</span>
              </button>
            )}
          </div>
        )}

        {/* Zoom Controls */}
        <div className="tool-group" role="toolbar" aria-label="Zoom controls">
          <button
            type="button"
            className="kid-tool-btn is-icon-btn"
            data-testid="btn-zoom-out"
            disabled={!canZoomOut}
            onClick={onZoomOut}
            title="Zoom out (Ctrl + Scroll Down)"
            aria-label="Zoom out"
          >
            <ZoomOut size={iconSize} />
          </button>

          <span className="zoom-readout" data-testid="zoom-readout">
            {zoomPercent}%
          </span>

          <button
            type="button"
            className="kid-tool-btn is-icon-btn"
            data-testid="btn-zoom-in"
            disabled={!canZoomIn}
            onClick={onZoomIn}
            title="Zoom in (Ctrl + Scroll Up)"
            aria-label="Zoom in"
          >
            <ZoomIn size={iconSize} />
          </button>

          <button
            type="button"
            className="kid-tool-btn compact"
            data-testid="btn-fit"
            onClick={onFitScreen}
            title="Fit worksheet to screen"
          >
            <Maximize2 size={iconSize - 1} />
            <span>Fit</span>
          </button>
        </div>

        {/* Download PNG / Multi-Page PDF */}
        <div className="tool-group export-group">
          {totalPages > 1 ? (
            <>
              <button
                type="button"
                className="kid-download-btn"
                data-testid="btn-download-pdf"
                disabled={isExporting}
                onClick={onDownloadPdf}
                title="Export all pages as one PDF file"
              >
                <FileDown size={iconSize} />
                <span>{isExporting ? 'Saving...' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                className="kid-tool-btn compact"
                data-testid="btn-download"
                disabled={isExporting}
                onClick={onDownloadPng}
                title="Download current page as PNG image"
              >
                <Download size={iconSize - 1} />
                <span>PNG</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              className="kid-download-btn"
              data-testid="btn-download"
              disabled={isExporting}
              onClick={onDownloadPng}
            >
              <Download size={iconSize} />
              <span>{isExporting ? 'Saving...' : 'Download'}</span>
            </button>
          )}

          {isStudentFullscreen && (
            <button
              type="button"
              className="kid-tool-btn compact exit-fs-btn"
              data-testid="btn-exit-fullscreen"
              onClick={onExitStudentFullscreen}
              title="Exit fullscreen mode (Esc)"
            >
              <Minimize2 size={iconSize - 1} />
              <span>Exit</span>
            </button>
          )}
        </div>
      </div>

      {/* Contextual Secondary Row (rendered horizontally or as hover-popover when collapsed) */}
      {!verticalPalette && (!collapsiblePalette || isHoverOpen || isMixerOpen) && (
        <div
          className={`toolbar-secondary-row ${
            compactPalette || collapsiblePalette ? 'is-compact' : ''
          } ${collapsiblePalette ? 'is-hover-popover' : ''}`}
          data-testid={
            collapsiblePalette ? 'palette-hover-popover' : 'toolbar-secondary-row'
          }
          onMouseEnter={collapsiblePalette ? openHoverPopover : undefined}
          onMouseLeave={collapsiblePalette ? scheduleCloseHoverPopover : undefined}
        >
          {usesPalette && (
            <div
              className={`palette-strip ${
                compactPalette || collapsiblePalette ? 'is-compact' : ''
              }`}
              role="radiogroup"
              aria-label="Colour palette"
            >
              {COLOUR_PALETTE.map((col) => {
                const isSelected = selectedColour.id === col.id;
                const displayColor = usesSolidSwatch
                  ? col.textHex
                  : col.swatchHex;
                const isCompactMode = compactPalette || collapsiblePalette;
                return (
                  <button
                    key={col.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`colour-${col.id}`}
                    className={`colour-swatch-btn ${
                      isCompactMode ? 'is-compact' : ''
                    } ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => onSelectColour(col)}
                    title={col.label}
                    aria-label={col.label}
                  >
                    <span
                      className="colour-circle"
                      style={{ backgroundColor: displayColor }}
                    />
                    {!isCompactMode && (
                      <span className="colour-name">{col.label}</span>
                    )}
                  </button>
                );
              })}

              <button
                ref={mixerTriggerRef}
                type="button"
                data-testid="colour-custom-mixer"
                className={`colour-swatch-btn colour-mixer-trigger-btn ${
                  compactPalette || collapsiblePalette ? 'is-compact' : ''
                } ${isCustomSelected || isMixerOpen ? 'is-selected' : ''}`}
                onClick={() => setIsMixerOpen((prev) => !prev)}
                title={
                  isCustomSelected
                    ? `Màu đang mix: ${selectedColour.label} — Bấm để chỉnh`
                    : 'Mix màu tự do (chọn mọi màu sắc & độ đậm)'
                }
                aria-label="Mix màu tự do"
                aria-expanded={isMixerOpen}
              >
                <span className="colour-circle is-rainbow">
                  {isCustomSelected && (
                    <span
                      className="colour-custom-active-dot"
                      style={{ backgroundColor: customDisplayColor }}
                    />
                  )}
                </span>
                {!(compactPalette || collapsiblePalette) && (
                  <span className="colour-name">Mix màu</span>
                )}
              </button>
            </div>
          )}

          <div className="toolbar-secondary-right">
            {(activeTool === 'colour' ||
              activeTool === 'highlighter' ||
              activeTool === 'eraser') && (
              <div className="size-control-strip">
                <span className="size-label">
                  {activeTool === 'eraser' ? 'Eraser:' : 'Size:'}
                </span>
                <div className="size-presets">
                  {BRUSH_SIZE_PRESETS.map((preset) => {
                    const isActive = Math.abs(logicalBrushSize - preset.value) <= 3;
                    const dotPx = Math.max(7, Math.round(preset.value * 0.42));
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className={`size-dot-btn ${isActive ? 'is-active' : ''}`}
                        data-testid={`brush-preset-${preset.label}`}
                        title={preset.title}
                        onClick={() => onChangeBrushSize(preset.value)}
                      >
                        <span
                          className="size-dot"
                          style={{
                            width: `${dotPx}px`,
                            height: `${dotPx}px`,
                            backgroundColor:
                              activeTool === 'eraser'
                                ? '#64748b'
                                : selectedColour.swatchHex,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
                <input
                  type="range"
                  min={6}
                  max={64}
                  step={1}
                  value={logicalBrushSize}
                  onChange={(e) => onChangeBrushSize(Number(e.target.value))}
                  className="brush-size-slider"
                  data-testid="brush-size-slider"
                  aria-label="Brush thickness"
                />
                {!compactPalette &&
                  !collapsiblePalette &&
                  (activeTool === 'colour' || activeTool === 'highlighter') && (
                    <span className="tool-tip-badge">
                      Hold Shift for straight line
                    </span>
                  )}
              </div>
            )}

            {activeTool === 'line' && (
              <div className="text-options-strip">
                <div className="size-presets">
                  <span className="size-label">Line:</span>
                  {LINE_WIDTH_PRESETS.map((preset) => {
                    const isActive =
                      Math.abs(logicalLineWidth - preset.value) <= 1;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className={`text-size-btn ${isActive ? 'is-active' : ''}`}
                        data-testid={`line-preset-${preset.label}`}
                        title={preset.title}
                        onClick={() => onChangeLineWidth(preset.value)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                {!compactPalette && !collapsiblePalette && (
                  <span className="tool-tip-badge">
                    Drag to draw • Hold Shift for horizontal / vertical
                  </span>
                )}
              </div>
            )}

            {(activeTool === 'tick' ||
              activeTool === 'cross' ||
              activeTool === 'circle') && (
              <div className="text-options-strip">
                <div className="size-presets">
                  <span className="size-label">Mark:</span>
                  {STAMP_SIZE_PRESETS.map((preset) => {
                    const isActive =
                      Math.abs(logicalStampSize - preset.value) <= 2;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className={`text-size-btn ${isActive ? 'is-active' : ''}`}
                        data-testid={`stamp-preset-${preset.label}`}
                        title={preset.title}
                        onClick={() => onChangeStampSize(preset.value)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                {!compactPalette && !collapsiblePalette && (
                  <span className="tool-tip-badge">
                    {activeTool === 'circle'
                      ? 'Click to circle A/B/C • Drag to circle a whole word'
                      : 'Click inside a box to place mark • Drag to adjust'}
                  </span>
                )}
              </div>
            )}

            {(activeTool === 'text' || activeTool === 'letter') && (
              <div className="text-options-strip">
                <div className="size-presets">
                  <span className="size-label">Text:</span>
                  {TEXT_SIZE_PRESETS.map((preset) => {
                    const isActive = Math.abs(logicalTextSize - preset.value) <= 3;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className={`text-size-btn ${isActive ? 'is-active' : ''}`}
                        data-testid={`text-preset-${preset.label}`}
                        title={preset.title}
                        onClick={() => onChangeTextSize(preset.value)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                {!compactPalette && !collapsiblePalette && (
                  <span className="tool-tip-badge">
                    {activeTool === 'letter'
                      ? 'Click inside a box [ ] to type an uppercase letter A–Z'
                      : 'Click picture to write • Drag words to move'}
                  </span>
                )}
              </div>
            )}

            {activeTool === 'pan' && !compactPalette && !collapsiblePalette && (
              <div className="text-options-strip">
                <span className="tool-tip-badge">
                  Drag the picture or use scrollbars to look around when zoomed in.
                </span>
              </div>
            )}

            <button
              type="button"
              className="palette-pin-toggle-btn"
              data-testid={
                collapsiblePalette ? 'btn-pin-palette' : 'btn-collapse-palette'
              }
              onClick={onToggleCollapsiblePalette}
              title={
                collapsiblePalette
                  ? 'Ghim cố định thanh bảng màu'
                  : 'Thu gọn thanh bảng màu (bung ra khi rê chuột)'
              }
            >
              {collapsiblePalette ? (
                <>
                  <Pin size={13} />
                  <span>Ghim</span>
                </>
              ) : (
                <>
                  <ChevronUp size={14} />
                  <span>Thu gọn</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      <ColourMixerPopover
        isOpen={isMixerOpen && usesPalette && !verticalPalette}
        anchorEl={mixerTriggerRef.current}
        placement="bottom"
        activeTool={activeTool}
        selectedColour={selectedColour}
        recentCustomColours={recentCustomColours}
        onSelectColour={onSelectColour}
        onCommitCustomColour={onCommitCustomColour}
        onClose={() => {
          setIsMixerOpen(false);
          if (collapsiblePalette) {
            setIsHoverOpen(false);
          }
        }}
        onPopoverMouseEnter={collapsiblePalette ? openHoverPopover : undefined}
        onPopoverMouseLeave={
          collapsiblePalette ? scheduleCloseHoverPopover : undefined
        }
      />
    </div>
  );
};
