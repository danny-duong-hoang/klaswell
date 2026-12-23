import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pin } from 'lucide-react';
import {
  BRUSH_SIZE_PRESETS,
  COLOUR_PALETTE,
  LINE_WIDTH_PRESETS,
  STAMP_SIZE_PRESETS,
  TEXT_SIZE_PRESETS,
} from '../constants';
import type { ColourOption, ToolType } from '../types';
import { isCustomColourOption } from '../utils/colorUtils';
import { ColourMixerPopover } from './ColourMixerPopover';

interface VerticalToolSidebarProps {
  activeTool: ToolType;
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
  compactPalette: boolean;
  collapsiblePalette: boolean;
  onToggleCollapsiblePalette: () => void;
}

export const VerticalToolSidebar: React.FC<VerticalToolSidebarProps> = ({
  activeTool,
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
  compactPalette,
  collapsiblePalette,
  onToggleCollapsiblePalette,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isMixerOpen, setIsMixerOpen] = useState(false);
  const mixerTriggerRef = useRef<HTMLButtonElement | null>(null);
  const usesPalette = activeTool !== 'eraser' && activeTool !== 'pan';
  const usesSolidSwatch =
    activeTool !== 'colour' && activeTool !== 'highlighter';
  const isCustomSelected = isCustomColourOption(selectedColour);
  const customDisplayColor = usesSolidSwatch
    ? selectedColour.textHex
    : selectedColour.swatchHex;

  useEffect(() => {
    if (!usesPalette) {
      setIsMixerOpen(false);
    }
  }, [usesPalette]);

  const isExpanded = isHovered || isMixerOpen;
  const isCollapsedRail = collapsiblePalette && !isExpanded;

  return (
    <div
      className={`vertical-sidebar-slot ${
        collapsiblePalette ? 'is-collapsible' : ''
      }`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <aside
        className={`vertical-tool-sidebar ${
          compactPalette ? 'is-compact' : ''
        } ${collapsiblePalette ? 'is-collapsible' : ''} ${
          isExpanded ? 'is-hover-expanded' : ''
        }`}
        data-testid="vertical-tool-sidebar"
        aria-label="Colour and size options"
      >
        <button
          type="button"
          className="vertical-collapse-btn"
          data-testid="btn-toggle-vertical-collapse"
          onClick={onToggleCollapsiblePalette}
          title={
            collapsiblePalette
              ? 'Ghim thanh màu dọc'
              : 'Thu gọn thanh màu dọc (bung khi rê chuột)'
          }
        >
          {collapsiblePalette ? (
            isCollapsedRail ? (
              <ChevronRight size={15} />
            ) : (
              <>
                <Pin size={13} />
                <span>Ghim</span>
              </>
            )
          ) : (
            <>
              <ChevronLeft size={14} />
              <span>Thu gọn</span>
            </>
          )}
        </button>

        {usesPalette && (
          <div className="sidebar-group">
            {!isCollapsedRail && (
              <span className="sidebar-group-label">Colours</span>
            )}
            <div
              className={`sidebar-palette-grid ${
                isCollapsedRail ? 'is-rail' : ''
              }`}
              role="radiogroup"
              aria-label="Colour palette"
            >
              {COLOUR_PALETTE.map((col) => {
                const isSelected = selectedColour.id === col.id;
                const displayColor = usesSolidSwatch
                  ? col.textHex
                  : col.swatchHex;
                return (
                  <button
                    key={col.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`colour-${col.id}`}
                    className={`colour-swatch-btn vertical ${
                      compactPalette || isCollapsedRail ? 'is-compact' : ''
                    } ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => onSelectColour(col)}
                    title={col.label}
                    aria-label={col.label}
                  >
                    <span
                      className="colour-circle"
                      style={{ backgroundColor: displayColor }}
                    />
                    {!compactPalette && !isCollapsedRail && (
                      <span className="colour-name">{col.label}</span>
                    )}
                  </button>
                );
              })}

              <button
                ref={mixerTriggerRef}
                type="button"
                data-testid="colour-custom-mixer"
                className={`colour-swatch-btn vertical colour-mixer-trigger-btn ${
                  compactPalette || isCollapsedRail ? 'is-compact' : ''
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
                {!compactPalette && !isCollapsedRail && (
                  <span className="colour-name">Mix màu</span>
                )}
              </button>
            </div>
          </div>
        )}

      {!isCollapsedRail && (activeTool === 'colour' ||
        activeTool === 'highlighter' ||
        activeTool === 'eraser') && (
        <div className="sidebar-group">
          <span className="sidebar-group-label">
            {activeTool === 'eraser' ? 'Eraser size' : 'Size'}
          </span>
          <div className="sidebar-size-grid">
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
            className="sidebar-size-slider"
            data-testid="brush-size-slider"
            aria-label="Brush thickness"
          />
        </div>
      )}

      {!isCollapsedRail && activeTool === 'line' && (
        <div className="sidebar-group">
          <span className="sidebar-group-label">Line width</span>
          <div className="sidebar-text-sizes">
            {LINE_WIDTH_PRESETS.map((preset) => {
              const isActive = Math.abs(logicalLineWidth - preset.value) <= 1;
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`text-size-btn ${isActive ? 'is-active' : ''}`}
                  data-testid={`line-preset-${preset.label}`}
                  title={preset.title}
                  onClick={() => onChangeLineWidth(preset.value)}
                >
                  {preset.label[0]}
                </button>
              );
            })}
          </div>
          <p className="sidebar-tip">
            Drag to connect names. Click a line to edit or delete.
          </p>
        </div>
      )}

      {!isCollapsedRail && (activeTool === 'tick' ||
        activeTool === 'cross' ||
        activeTool === 'circle') && (
        <div className="sidebar-group">
          <span className="sidebar-group-label">Mark size</span>
          <div className="sidebar-text-sizes">
            {STAMP_SIZE_PRESETS.map((preset) => {
              const isActive = Math.abs(logicalStampSize - preset.value) <= 2;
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
          <p className="sidebar-tip">
            {activeTool === 'circle'
              ? 'Click to circle A/B/C or drag around a word.'
              : 'Click inside a box to place mark.'}
          </p>
        </div>
      )}

      {!isCollapsedRail && (activeTool === 'text' || activeTool === 'letter') && (
        <div className="sidebar-group">
          <span className="sidebar-group-label">Text size</span>
          <div className="sidebar-text-sizes">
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
          <p className="sidebar-tip">
            {activeTool === 'letter'
              ? 'Click inside [ ] to type A–Z.'
              : 'Click picture to write. Drag words to move.'}
          </p>
        </div>
      )}

      {!isCollapsedRail && activeTool === 'pan' && (
        <div className="sidebar-group">
          <span className="sidebar-group-label">Move</span>
          <p className="sidebar-tip">
            Drag the picture to move around when zoomed in.
          </p>
        </div>
      )}
      </aside>

      <ColourMixerPopover
        isOpen={isMixerOpen && usesPalette}
        anchorEl={mixerTriggerRef.current}
        placement="right"
        activeTool={activeTool}
        selectedColour={selectedColour}
        recentCustomColours={recentCustomColours}
        onSelectColour={onSelectColour}
        onCommitCustomColour={onCommitCustomColour}
        onClose={() => setIsMixerOpen(false)}
        onPopoverMouseEnter={() => setIsHovered(true)}
        onPopoverMouseLeave={() => setIsHovered(false)}
      />
    </div>
  );
};
