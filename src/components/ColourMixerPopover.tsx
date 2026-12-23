import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X } from 'lucide-react';
import type { ColourOption, ToolType } from '../types';
import {
  DEFAULT_CUSTOM_COLOUR_OPACITY,
  EXTENDED_COLOUR_SUGGESTIONS,
  MAX_CUSTOM_COLOUR_OPACITY,
  MIN_CUSTOM_COLOUR_OPACITY,
  buildCustomColourOption,
  hexToRgb,
  hsvToHex,
  isCustomColourOption,
  normalizeHex,
  rgbToHsv,
  type HsvColor,
} from '../utils/colorUtils';

interface ColourMixerPopoverProps {
  isOpen: boolean;
  anchorEl: HTMLElement | null;
  placement: 'bottom' | 'right';
  activeTool: ToolType;
  selectedColour: ColourOption;
  recentCustomColours: ColourOption[];
  onSelectColour: (colour: ColourOption) => void;
  onCommitCustomColour: (colour: ColourOption) => void;
  onClose: () => void;
  onPopoverMouseEnter?: () => void;
  onPopoverMouseLeave?: () => void;
}

const POPOVER_WIDTH = 276;

function colourToHsv(hex: string): HsvColor {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export const ColourMixerPopover: React.FC<ColourMixerPopoverProps> = ({
  isOpen,
  anchorEl,
  placement,
  activeTool,
  selectedColour,
  recentCustomColours,
  onSelectColour,
  onCommitCustomColour,
  onClose,
  onPopoverMouseEnter,
  onPopoverMouseLeave,
}) => {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const spectrumRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 80,
    left: 16,
  });

  const [hsv, setHsv] = useState<HsvColor>(() =>
    colourToHsv(selectedColour.swatchHex)
  );
  const [opacity, setOpacity] = useState<number>(() =>
    isCustomColourOption(selectedColour)
      ? selectedColour.opacity
      : DEFAULT_CUSTOM_COLOUR_OPACITY
  );
  const [hexInput, setHexInput] = useState<string>(() =>
    selectedColour.swatchHex.toUpperCase()
  );

  const latestCustomColourRef = useRef<ColourOption | null>(null);
  const isDraggingSpectrumRef = useRef<boolean>(false);

  // Sync local mixer controls when opening or when an external swatch is clicked
  useEffect(() => {
    if (!isOpen) return;
    const nextHsv = colourToHsv(selectedColour.swatchHex);
    const nextOpacity = isCustomColourOption(selectedColour)
      ? selectedColour.opacity
      : selectedColour.opacity || DEFAULT_CUSTOM_COLOUR_OPACITY;
    setHsv((prev) => {
      // Preserve hue when saturation or brightness hits 0 during active spectrum drag
      if (isDraggingSpectrumRef.current) return prev;
      return {
        h: nextHsv.s === 0 ? prev.h : nextHsv.h,
        s: nextHsv.s,
        v: nextHsv.v,
      };
    });
    setOpacity(nextOpacity);
    setHexInput(selectedColour.swatchHex.toUpperCase());
  }, [isOpen, selectedColour]);

  const updatePopoverPosition = useCallback(() => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const estimatedHeight = popoverRef.current?.offsetHeight ?? 390;
    const margin = 10;

    let top = rect.bottom + 8;
    let left = rect.left;

    if (placement === 'right') {
      left = rect.right + 10;
      top = rect.top - 12;
      if (left + POPOVER_WIDTH > window.innerWidth - margin) {
        left = Math.max(margin, rect.left - POPOVER_WIDTH - 10);
      }
    } else {
      if (left + POPOVER_WIDTH > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - POPOVER_WIDTH - margin);
      }
      if (top + estimatedHeight > window.innerHeight - margin) {
        const aboveTop = rect.top - estimatedHeight - 8;
        if (aboveTop >= margin) {
          top = aboveTop;
        }
      }
    }

    top = Math.max(
      margin,
      Math.min(top, Math.max(margin, window.innerHeight - estimatedHeight - margin))
    );
    left = Math.max(margin, left);

    setCoords({ top, left });
  }, [anchorEl, placement]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
  }, [isOpen, updatePopoverPosition, recentCustomColours.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleReposition = () => updatePopoverPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePopoverPosition]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      if (latestCustomColourRef.current) {
        onCommitCustomColour(latestCustomColourRef.current);
        latestCustomColourRef.current = null;
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (latestCustomColourRef.current) {
          onCommitCustomColour(latestCustomColourRef.current);
          latestCustomColourRef.current = null;
        }
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, anchorEl, onClose, onCommitCustomColour]);

  const applyCustomHsv = useCallback(
    (nextHsv: HsvColor, nextOpacity: number, label?: string, commitNow = false) => {
      const hex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
      const customOpt = buildCustomColourOption(hex, nextOpacity, label);
      setHsv(nextHsv);
      setOpacity(customOpt.opacity);
      setHexInput(customOpt.swatchHex.toUpperCase());
      latestCustomColourRef.current = customOpt;
      onSelectColour(customOpt);
      if (commitNow) {
        onCommitCustomColour(customOpt);
        latestCustomColourRef.current = null;
      }
    },
    [onSelectColour, onCommitCustomColour]
  );

  const handleSpectrumPointer = useCallback(
    (clientX: number, clientY: number) => {
      const box = spectrumRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const s = Math.round(
        Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * 100
      );
      const v = Math.round(
        (1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))) * 100
      );
      applyCustomHsv({ h: hsv.h, s, v }, opacity);
    },
    [hsv.h, opacity, applyCustomHsv]
  );

  const handleHexInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setHexInput(val);
    const normalized = normalizeHex(val);
    if (normalized) {
      const nextHsv = colourToHsv(normalized);
      const customOpt = buildCustomColourOption(normalized, opacity);
      setHsv(nextHsv);
      latestCustomColourRef.current = customOpt;
      onSelectColour(customOpt);
    }
  };

  const handleHexInputBlur = () => {
    const normalized = normalizeHex(hexInput);
    if (normalized) {
      const customOpt = buildCustomColourOption(normalized, opacity);
      setHexInput(customOpt.swatchHex.toUpperCase());
      onCommitCustomColour(customOpt);
      latestCustomColourRef.current = null;
    } else {
      setHexInput(selectedColour.swatchHex.toUpperCase());
    }
  };

  const handleCloseClick = () => {
    if (latestCustomColourRef.current) {
      onCommitCustomColour(latestCustomColourRef.current);
      latestCustomColourRef.current = null;
    }
    onClose();
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const previewHex = hsvToHex(hsv.h, hsv.s, hsv.v);
  const pureHueHex = hsvToHex(hsv.h, 100, 100);
  const opacityPercent = Math.round(opacity * 100);
  const isColourBrush = activeTool === 'colour';

  return createPortal(
    <div
      ref={popoverRef}
      className="colour-mixer-popover"
      data-testid="colour-mixer-popover"
      role="dialog"
      aria-label="Mix màu tự do"
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${POPOVER_WIDTH}px`,
      }}
      onMouseEnter={onPopoverMouseEnter}
      onMouseLeave={onPopoverMouseLeave}
    >
      {/* Header: Preview + Hex Input + Close */}
      <div className="colour-mixer-header">
        <div className="colour-mixer-preview-wrap">
          <span
            className="colour-mixer-preview-swatch"
            style={{
              backgroundColor: previewHex,
              opacity: isColourBrush ? opacity : 1,
            }}
            title="Xem trước màu"
          />
          <div className="colour-mixer-title-col">
            <span className="colour-mixer-title">Mix màu tự do</span>
            <input
              type="text"
              className="colour-mixer-hex-input"
              data-testid="colour-mixer-hex-input"
              value={hexInput}
              onChange={handleHexInputChange}
              onBlur={handleHexInputBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleHexInputBlur();
                }
              }}
              maxLength={7}
              aria-label="Mã màu Hex"
              spellCheck={false}
            />
          </div>
        </div>

        <button
          type="button"
          className="colour-mixer-close-btn"
          data-testid="btn-close-colour-mixer"
          onClick={handleCloseClick}
          title="Đóng bảng mix màu"
          aria-label="Đóng bảng mix màu"
        >
          <X size={15} />
        </button>
      </div>

      {/* 2D Saturation & Brightness Spectrum */}
      <div
        ref={spectrumRef}
        className="colour-mixer-spectrum"
        data-testid="colour-mixer-spectrum"
        style={{ backgroundColor: pureHueHex }}
        onPointerDown={(e) => {
          e.preventDefault();
          isDraggingSpectrumRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          handleSpectrumPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!isDraggingSpectrumRef.current) return;
          handleSpectrumPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (!isDraggingSpectrumRef.current) return;
          isDraggingSpectrumRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          if (latestCustomColourRef.current) {
            onCommitCustomColour(latestCustomColourRef.current);
            latestCustomColourRef.current = null;
          }
        }}
        onPointerCancel={() => {
          isDraggingSpectrumRef.current = false;
        }}
      >
        <div className="colour-mixer-spectrum-white" />
        <div className="colour-mixer-spectrum-black" />
        <span
          className="colour-mixer-spectrum-thumb"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: previewHex,
          }}
        />
      </div>

      {/* Hue Rainbow Slider */}
      <div className="colour-mixer-slider-row">
        <span className="colour-mixer-section-label">Tông màu</span>
        <input
          type="range"
          min={0}
          max={359}
          step={1}
          value={hsv.h}
          onChange={(e) => {
            applyCustomHsv({ ...hsv, h: Number(e.target.value) }, opacity);
          }}
          onPointerUp={() => {
            if (latestCustomColourRef.current) {
              onCommitCustomColour(latestCustomColourRef.current);
              latestCustomColourRef.current = null;
            }
          }}
          className="colour-mixer-hue-slider"
          data-testid="colour-mixer-hue-slider"
          aria-label="Chọn tông màu"
        />
      </div>

      {/* Opacity Slider (active for Colour brush to preserve black outlines) */}
      <div className="colour-mixer-slider-row">
        <div className="colour-mixer-opacity-head">
          <span className="colour-mixer-section-label">
            Độ đậm nét tô ({opacityPercent}%)
          </span>
          {isColourBrush &&
            Math.abs(opacity - DEFAULT_CUSTOM_COLOUR_OPACITY) > 0.02 && (
              <button
                type="button"
                className="colour-mixer-reset-opacity"
                onClick={() =>
                  applyCustomHsv(hsv, DEFAULT_CUSTOM_COLOUR_OPACITY, undefined, true)
                }
                title="Đặt lại độ đậm chuẩn giữ nét tranh (48%)"
              >
                <RotateCcw size={11} />
                <span>48%</span>
              </button>
            )}
        </div>
        {isColourBrush ? (
          <input
            type="range"
            min={Math.round(MIN_CUSTOM_COLOUR_OPACITY * 100)}
            max={Math.round(MAX_CUSTOM_COLOUR_OPACITY * 100)}
            step={1}
            value={opacityPercent}
            onChange={(e) => {
              const nextOp = Number(e.target.value) / 100;
              applyCustomHsv(hsv, nextOp);
            }}
            onPointerUp={() => {
              if (latestCustomColourRef.current) {
                onCommitCustomColour(latestCustomColourRef.current);
                latestCustomColourRef.current = null;
              }
            }}
            className="colour-mixer-opacity-slider"
            data-testid="colour-mixer-opacity-slider"
            aria-label="Độ đậm nét tô"
          />
        ) : (
          <span className="colour-mixer-opacity-note">
            Chữ & nét kẻ tự giữ màu đậm rõ nét
          </span>
        )}
      </div>

      {/* Suggested Extended Shades */}
      <div className="colour-mixer-group">
        <span className="colour-mixer-section-label">Màu mở rộng gợi ý</span>
        <div className="colour-mixer-swatch-grid">
          {EXTENDED_COLOUR_SUGGESTIONS.map((item) => {
            const isActive =
              selectedColour.swatchHex.toLowerCase() === item.hex.toLowerCase();
            return (
              <button
                key={item.hex}
                type="button"
                className={`colour-mixer-mini-swatch ${
                  isActive ? 'is-active' : ''
                }`}
                data-testid={`suggested-colour-${item.hex.slice(1)}`}
                title={item.label}
                aria-label={item.label}
                style={{ backgroundColor: item.hex }}
                onClick={() => {
                  const nextHsv = colourToHsv(item.hex);
                  const opt = buildCustomColourOption(
                    item.hex,
                    opacity,
                    item.label
                  );
                  setHsv(nextHsv);
                  setHexInput(opt.swatchHex.toUpperCase());
                  latestCustomColourRef.current = null;
                  onSelectColour(opt);
                  onCommitCustomColour(opt);
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Recently Mixed Colours */}
      {recentCustomColours.length > 0 && (
        <div className="colour-mixer-group">
          <span className="colour-mixer-section-label">Màu vừa mix</span>
          <div className="colour-mixer-recent-row">
            {recentCustomColours.map((col) => {
              const isActive =
                selectedColour.swatchHex.toLowerCase() ===
                col.swatchHex.toLowerCase();
              return (
                <button
                  key={col.id}
                  type="button"
                  className={`colour-mixer-mini-swatch ${
                    isActive ? 'is-active' : ''
                  }`}
                  data-testid={`recent-colour-${col.swatchHex.slice(1)}`}
                  title={col.label}
                  aria-label={`Chọn lại màu ${col.label}`}
                  style={{ backgroundColor: col.swatchHex }}
                  onClick={() => {
                    const nextHsv = colourToHsv(col.swatchHex);
                    setHsv(nextHsv);
                    setOpacity(col.opacity);
                    setHexInput(col.swatchHex.toUpperCase());
                    latestCustomColourRef.current = null;
                    onSelectColour(col);
                    onCommitCustomColour(col);
                  }}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
