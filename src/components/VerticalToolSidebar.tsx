import React from 'react';
import {
  BRUSH_SIZE_PRESETS,
  COLOUR_PALETTE,
  LINE_WIDTH_PRESETS,
  STAMP_SIZE_PRESETS,
  TEXT_SIZE_PRESETS,
} from '../constants';
import type { ColourOption, ToolType } from '../types';

interface VerticalToolSidebarProps {
  activeTool: ToolType;
  selectedColour: ColourOption;
  onSelectColour: (colour: ColourOption) => void;
  logicalBrushSize: number;
  onChangeBrushSize: (size: number) => void;
  logicalLineWidth: number;
  onChangeLineWidth: (width: number) => void;
  logicalStampSize: number;
  onChangeStampSize: (size: number) => void;
  logicalTextSize: number;
  onChangeTextSize: (size: number) => void;
}

export const VerticalToolSidebar: React.FC<VerticalToolSidebarProps> = ({
  activeTool,
  selectedColour,
  onSelectColour,
  logicalBrushSize,
  onChangeBrushSize,
  logicalLineWidth,
  onChangeLineWidth,
  logicalStampSize,
  onChangeStampSize,
  logicalTextSize,
  onChangeTextSize,
}) => {
  const usesPalette = activeTool !== 'eraser' && activeTool !== 'pan';
  const usesSolidSwatch =
    activeTool !== 'colour' && activeTool !== 'highlighter';

  return (
    <aside
      className="vertical-tool-sidebar"
      data-testid="vertical-tool-sidebar"
      aria-label="Colour and size options"
    >
      {usesPalette && (
        <div className="sidebar-group">
          <span className="sidebar-group-label">Colours</span>
          <div
            className="sidebar-palette-grid"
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
                    isSelected ? 'is-selected' : ''
                  }`}
                  onClick={() => onSelectColour(col)}
                  title={col.label}
                >
                  <span
                    className="colour-circle"
                    style={{ backgroundColor: displayColor }}
                  />
                  <span className="colour-name">{col.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(activeTool === 'colour' ||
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

      {activeTool === 'line' && (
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

      {(activeTool === 'tick' ||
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

      {(activeTool === 'text' || activeTool === 'letter') && (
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

      {activeTool === 'pan' && (
        <div className="sidebar-group">
          <span className="sidebar-group-label">Move</span>
          <p className="sidebar-tip">
            Drag the picture to move around when zoomed in.
          </p>
        </div>
      )}
    </aside>
  );
};
