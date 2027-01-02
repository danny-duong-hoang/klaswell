import React from 'react';
import {
  Bell,
  Columns2,
  Eye,
  Hand,
  Minimize2,
  Mouse,
  MoveHorizontal,
  MousePointer2,
  Palette,
  PanelTop,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { DEFAULT_APP_SETTINGS } from '../constants';
import type { AppSettings } from '../types';
import { TOAST_DURATION_OPTIONS } from '../utils/toastStore';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onUpdateSettings,
  onClose,
}) => {
  if (!isOpen) return null;

  const toggle = (key: keyof AppSettings) => {
    onUpdateSettings((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      data-testid="settings-modal"
      onClick={onClose}
    >
      <div
        className="settings-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="settings-title-group">
            <div className="settings-title-icon">
              <SlidersHorizontal size={20} />
            </div>
            <div>
              <h2 id="settings-modal-title">Cài đặt hiển thị &amp; Thao tác</h2>
              <p>Tùy chỉnh bố cục thanh công cụ và phím tắt trên vùng làm bài</p>
            </div>
          </div>
          <button
            type="button"
            className="settings-close-btn"
            data-testid="settings-close-btn"
            onClick={onClose}
            aria-label="Đóng cài đặt"
          >
            <X size={20} />
          </button>
        </div>

        <div className="settings-section">
          <h3 className="settings-section-title">Giao diện &amp; Không gian đề bài</h3>

          <label className="setting-row" htmlFor="toggle-vertical-palette">
            <div className="setting-icon-box blue">
              <Columns2 size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Thanh bảng màu &amp; cỡ nét dạng hàng dọc
              </span>
              <span className="setting-desc">
                Chuyển bảng màu và thanh chọn độ dày sang cột dọc bên trái để bức hình đề bài hiển thị lớn hơn.
              </span>
            </div>
            <input
              id="toggle-vertical-palette"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-vertical-palette"
              checked={settings.verticalPalette}
              onChange={() => toggle('verticalPalette')}
            />
          </label>

          <label className="setting-row" htmlFor="toggle-single-line-ribbon">
            <div className="setting-icon-box indigo">
              <PanelTop size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Thu gọn thanh công cụ chính thành 1 dòng (Single line)
              </span>
              <span className="setting-desc">
                Giữ các nút <code>Colour</code>, <code>Text</code>, <code>Eraser</code>, <code>Move</code>, <code>Undo/Redo</code>, <code>Zoom</code> và <code>Download</code> nằm gọn trên cùng một hàng ngang.
              </span>
            </div>
            <input
              id="toggle-single-line-ribbon"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-single-line-ribbon"
              checked={settings.singleLineRibbon}
              onChange={() => toggle('singleLineRibbon')}
            />
          </label>

          <label className="setting-row" htmlFor="toggle-compact-palette">
            <div className="setting-icon-box amber">
              <Palette size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Thanh bảng màu nhỏ gọn 1 đường (Compact)
              </span>
              <span className="setting-desc">
                Hiển thị các chấm màu và cỡ nét gọn nhẹ trên đúng 1 hàng ngang để tiết kiệm tối đa chiều cao cho đề bài.
              </span>
            </div>
            <input
              id="toggle-compact-palette"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-compact-palette"
              checked={settings.compactPalette}
              onChange={() => toggle('compactPalette')}
            />
          </label>

          <label className="setting-row" htmlFor="toggle-collapsible-palette">
            <div className="setting-icon-box emerald">
              <Minimize2 size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Thu gọn bảng màu, bung ra khi rê chuột (Hover)
              </span>
              <span className="setting-desc">
                Ẩn hẳn thanh bảng màu thành nút tròn nhỏ gọn; khi rê chuột vào (hoặc chạm) bảng màu sẽ bung nổi lên để chọn nhanh.
              </span>
            </div>
            <input
              id="toggle-collapsible-palette"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-collapsible-palette"
              checked={settings.collapsiblePalette}
              onChange={() => toggle('collapsiblePalette')}
            />
          </label>
        </div>

        <div className="settings-section">
          <h3 className="settings-section-title">Phím tắt &amp; Chuột trên Canvas</h3>

          <label className="setting-row" htmlFor="toggle-ctrl-wheel-zoom">
            <div className="setting-icon-box emerald">
              <Mouse size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Phóng to / Thu nhỏ bằng <kbd>Ctrl</kbd> + Cuộn chuột
              </span>
              <span className="setting-desc">
                Khi đặt con trỏ trên vùng đề bài: dùng <kbd>Ctrl</kbd> + <strong>Scroll Up</strong> để <code>Zoom in</code> và <kbd>Ctrl</kbd> + <strong>Scroll Down</strong> để <code>Zoom out</code>.
              </span>
            </div>
            <input
              id="toggle-ctrl-wheel-zoom"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-ctrl-wheel-zoom"
              checked={settings.ctrlWheelZoom}
              onChange={() => toggle('ctrlWheelZoom')}
            />
          </label>

          <label className="setting-row" htmlFor="toggle-spacebar-pan">
            <div className="setting-icon-box amber">
              <Hand size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Nhấn giữ phím <kbd>Space</kbd> để kích hoạt nhanh <code>Move</code>
              </span>
              <span className="setting-desc">
                Khi nhấn và giữ phím <kbd>Space</kbd> trên vùng làm bài, công cụ <code>Move</code> tự động bật để kéo di chuyển đề nhanh chóng và trả lại công cụ cũ khi thả phím.
              </span>
            </div>
            <input
              id="toggle-spacebar-pan"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-spacebar-pan"
              checked={settings.spacebarPan}
              onChange={() => toggle('spacebarPan')}
            />
          </label>

          <label className="setting-row" htmlFor="toggle-shift-axis-lock">
            <div className="setting-icon-box blue">
              <MoveHorizontal size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Nhấn giữ phím <kbd>Shift</kbd> để khóa nét thẳng Ngang / Dọc
              </span>
              <span className="setting-desc">
                Áp dụng cho <code>Line</code>, <code>Highlight</code> và <code>Colour</code>: khi đè phím <kbd>Shift</kbd>, nét vẽ chỉ đi cố định theo phương ngang hoặc phương dọc, không bị lệch.
              </span>
            </div>
            <input
              id="toggle-shift-axis-lock"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-shift-axis-lock"
              checked={settings.shiftAxisLock}
              onChange={() => toggle('shiftAxisLock')}
            />
          </label>
        </div>

        <div className="settings-section">
          <h3 className="settings-section-title">Lớp học Live &amp; Chấm bài học sinh</h3>

          <label className="setting-row" htmlFor="toggle-silent-student-inspection">
            <div className="setting-icon-box indigo">
              <Eye size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Xem &amp; chấm bài học sinh tự do (không kéo trang học sinh)
              </span>
              <span className="setting-desc">
                Khi giáo viên bấm vào tab của từng học sinh để lật trang chấm bài hoặc ghi chú, màn hình học sinh không bị nhảy trang theo (vẫn đồng bộ đầy đủ nét vẽ, Tick, Text, Ghim Note). Chỉ đồng bộ trang khi giáo viên ở <strong>Bảng giáo viên</strong> hoặc bật <strong>Chiếu lớp</strong>.
              </span>
            </div>
            <input
              id="toggle-silent-student-inspection"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-silent-student-inspection"
              checked={settings.silentStudentInspection}
              onChange={() => toggle('silentStudentInspection')}
            />
          </label>

          <label className="setting-row" htmlFor="toggle-show-live-cursors">
            <div className="setting-icon-box emerald">
              <MousePointer2 size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Hiển thị con trỏ chuột trực tiếp (Live Cursors)
              </span>
              <span className="setting-desc">
                Khi có nhiều người (giáo viên hoặc bạn cùng lớp) đang xem cùng một bảng và cùng một trang, hiện vị trí con trỏ của nhau theo thời gian thực (chỉ truyền khi có người khác đang xem bảng đó để tối ưu hiệu năng).
              </span>
            </div>
            <input
              id="toggle-show-live-cursors"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-show-live-cursors"
              checked={settings.showLiveCursors}
              onChange={() => toggle('showLiveCursors')}
            />
          </label>

          <label className="setting-row" htmlFor="toggle-gamification-effects">
            <div className="setting-icon-box indigo">
              <Sparkles size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Hiệu ứng Gamification 2D / 3D &amp; Linh vật
              </span>
              <span className="setting-desc">
                Bật cúp vàng 3D xoay, pháo hoa giấy, xúc xắc 3D, vòng quay gọi tên và linh vật Cú tiến hóa ở góc màn hình học sinh (tắt nếu thiết bị quá yếu).
              </span>
            </div>
            <input
              id="toggle-gamification-effects"
              type="checkbox"
              className="setting-switch"
              data-testid="setting-gamification-effects"
              checked={settings.gamificationEffects}
              onChange={() => toggle('gamificationEffects')}
            />
          </label>

          <div className="setting-row is-vertical-mobile">
            <div className="setting-icon-box amber">
              <Bell size={20} />
            </div>
            <div className="setting-info">
              <span className="setting-label">
                Thời gian tự ẩn thông báo nổi
              </span>
              <span className="setting-desc">
                Thông báo góc dưới bên phải sẽ tự biến mất sau số giây đã chọn (rê chuột vào thông báo để tạm dừng).
              </span>
              <div
                className="settings-duration-pills"
                role="radiogroup"
                aria-label="Thời gian tự ẩn thông báo"
              >
                {TOAST_DURATION_OPTIONS.map((opt) => {
                  const isActive = settings.toastDurationSec === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      className={`settings-duration-pill ${
                        isActive ? 'is-active' : ''
                      }`}
                      data-testid={`setting-toast-duration-${opt.value}`}
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          toastDurationSec: opt.value,
                        }))
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="settings-modal-footer">
          <button
            type="button"
            className="settings-reset-btn"
            data-testid="settings-reset-btn"
            onClick={() => onUpdateSettings(() => ({ ...DEFAULT_APP_SETTINGS }))}
          >
            <RotateCcw size={15} />
            <span>Khôi phục mặc định</span>
          </button>

          <button
            type="button"
            className="settings-done-btn"
            data-testid="settings-done-btn"
            onClick={onClose}
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
};
