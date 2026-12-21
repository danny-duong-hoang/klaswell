import React, { useEffect, useState } from 'react';
import { Columns2, Eye, Pin, X } from 'lucide-react';

interface PeerViewModalProps {
  isOpen: boolean;
  peerViewEnabled: boolean;
  peerViewAllowNotes: boolean;
  studentsCount: number;
  onSavePeerView: (params: {
    peerViewEnabled: boolean;
    peerViewAllowNotes: boolean;
  }) => void;
  onClose: () => void;
}

export const PeerViewModal: React.FC<PeerViewModalProps> = ({
  isOpen,
  peerViewEnabled,
  peerViewAllowNotes,
  studentsCount,
  onSavePeerView,
  onClose,
}) => {
  const [enabled, setEnabled] = useState(peerViewEnabled);
  const [allowNotes, setAllowNotes] = useState(peerViewAllowNotes);

  useEffect(() => {
    if (!isOpen) return;
    setEnabled(peerViewEnabled);
    setAllowNotes(peerViewAllowNotes);
  }, [isOpen, peerViewEnabled, peerViewAllowNotes]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePeerView({
      peerViewEnabled: enabled,
      peerViewAllowNotes: enabled ? allowNotes : false,
    });
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      data-testid="peer-view-modal-backdrop"
      onClick={onClose}
    >
      <div
        className="settings-modal-card peer-config-card"
        data-testid="peer-view-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-header">
          <div className="settings-header-title">
            <div className="settings-icon-badge">
              <Eye size={18} />
            </div>
            <div>
              <h2>Xem & So sánh bài bạn (Peer View)</h2>
              <p className="settings-sub">
                Cho phép học sinh xem bài của các bạn khác để tham khảo và đối chiếu
                trực tiếp.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="settings-close-btn"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        <form className="peer-modal-form" onSubmit={handleSubmit}>
          <label className="peer-toggle-option">
            <input
              type="checkbox"
              data-testid="checkbox-peer-view-enabled"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <div className="peer-toggle-text">
              <strong>Bật chế độ Cho phép học sinh xem bài nhau</strong>
              <span>
                Học sinh ({studentsCount} bạn trong lớp) có thể chọn xem bài của
                bạn khác hoặc bật chế độ{' '}
                <em>
                  <Columns2 size={12} style={{ verticalAlign: 'middle' }} /> So sánh 2 cột (Bài mình | Bài bạn)
                </em>
                .
              </span>
            </div>
          </label>

          <label
            className={`peer-toggle-option ${!enabled ? 'is-disabled' : ''}`}
          >
            <input
              type="checkbox"
              data-testid="checkbox-peer-view-allow-notes"
              checked={allowNotes}
              disabled={!enabled}
              onChange={(e) => setAllowNotes(e.target.checked)}
            />
            <div className="peer-toggle-text">
              <strong>
                <Pin size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Cho phép ghim Note góp ý lên bài bạn (an toàn)
              </strong>
              <span>
                Học sinh chỉ có thể gắn hoặc sửa thẻ Ghim Note nhận xét — toàn bộ
                nét tô, chữ viết và đáp án gốc của chủ bài được bảo vệ tuyệt đối.
              </span>
            </div>
          </label>

          <div className="peer-modal-footer">
            <button
              type="button"
              className="live-chip-btn"
              onClick={onClose}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="live-chip-btn is-primary"
              data-testid="btn-peer-view-save"
            >
              Lưu cài đặt
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
